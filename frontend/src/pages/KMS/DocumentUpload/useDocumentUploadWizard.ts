import { useCallback, useEffect, useMemo, useState } from 'react';
import { kmsService } from '@/services/kmsService';
import { getApiMessage, getHttpErrorMessage, isApiSuccess, normalizeKey, optionLabel, singular } from '@/utils/kms/kmsHelpers';
import type {
  IdLabelOption,
  KmsCreateDocumentRequest,
  KmsDocumentMetadataEntry,
  KmsGeneralMaster,
  KmsGeneralMasterItem,
  KmsHierarchyDiscipline,
  MetaField,
  WizardStep,
} from '@/types/kms.types';

const STEPS: WizardStep[] = [
  { key: 'classification', label: 'Classification' },
  { key: 'details', label: 'Document Details' },
  { key: 'metadata', label: 'Metadata' },
  { key: 'review', label: 'Review & Submit' },
];

function formatUploadFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function tagValues(field: MetaField): string[] {
  if (!Array.isArray(field.value)) {
    return [];
  }

  return field.value.map((item) => String(item).trim()).filter(Boolean);
}

function hasMetaValue(field: MetaField): boolean {
  if (field.control === 'multiselect' || field.control === 'tags') {
    return Array.isArray(field.value) && field.value.length > 0;
  }

  if (field.control === 'dropdown') {
    return field.value != null && field.value !== '';
  }

  return String(field.value ?? '').trim().length > 0;
}

function findOptionsMaster(
  generalMasters: KmsGeneralMaster[],
  keyName: string,
  displayName: string,
): KmsGeneralMaster | undefined {
  const targets = [keyName, displayName]
    .map((value) => normalizeKey(value))
    .filter((value) => !!value);

  return generalMasters.find((master) => {
    if (master.tableKey === 'metadata_keys') {
      return false;
    }

    const names = [master.masterName, master.tableKey]
      .map((value) => normalizeKey(value ?? ''))
      .filter(Boolean);

    return targets.some((target) =>
      names.some(
        (name) =>
          name === target ||
          name.includes(target) ||
          target.includes(name) ||
          singular(name) === singular(target),
      ),
    );
  });
}

function resolveDropdownOptions(
  generalMasters: KmsGeneralMaster[],
  keyName: string,
  displayName: string,
): IdLabelOption[] {
  const master = findOptionsMaster(generalMasters, keyName, displayName);
  if (!master) {
    return [];
  }

  return (master.data ?? [])
    .filter((item) => item.isActive !== false)
    .map((item) => ({
      label: item.name ?? item.displayName ?? item.keyName ?? '',
      value: item.id,
    }))
    .filter((item) => !!item.label);
}

function toMetaField(item: KmsGeneralMasterItem, generalMasters: KmsGeneralMaster[]): MetaField {
  const keyName = (item.keyName || item.name || item.displayName || '').trim();
  const displayName = (item.displayName || item.keyName || item.name || '').trim();
  const controlType = (item.controlType || 'TEXT').trim().toUpperCase();
  const isMultiselect = !!item.isMultiselect;
  const isDropdown = controlType === 'DROPDOWN' || controlType === 'SELECT';
  const isTags = controlType === 'TAGS' || controlType === 'TAG';

  let control: MetaField['control'] = 'text';
  if (isTags) {
    control = 'tags';
  } else if (isDropdown && isMultiselect) {
    control = 'multiselect';
  } else if (isDropdown) {
    control = 'dropdown';
  }

  const options = isDropdown ? resolveDropdownOptions(generalMasters, keyName, displayName) : [];

  return {
    id: item.id,
    keyName,
    displayName,
    controlType,
    control,
    options,
    value: control === 'multiselect' || control === 'tags' ? [] : control === 'dropdown' ? null : '',
    draft: '',
    required: item.isRequired === true,
  };
}

function buildMetaFields(generalMasters: KmsGeneralMaster[]): MetaField[] {
  const metadataMaster = generalMasters.find(
    (master) =>
      master.tableKey === 'metadata_keys' ||
      master.masterName?.toLowerCase().includes('metadata'),
  );

  return (metadataMaster?.data ?? [])
    .filter(
      (item) =>
        item.isActive !== false &&
        !!(item.keyName || item.displayName || item.name),
    )
    .map((item) => toMetaField(item, generalMasters));
}

function buildMetadataPayload(metaFields: MetaField[]): KmsDocumentMetadataEntry[] {
  return metaFields.map((field) => {
    if (field.control === 'multiselect') {
      const values = Array.isArray(field.value) ? (field.value as number[]) : [];
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: true,
        value: null,
        values,
        displayValues: values
          .map((value) => optionLabel(field.options, value))
          .filter(Boolean),
      };
    }

    if (field.control === 'dropdown') {
      const selectedId = field.value as number | null;
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: false,
        value: selectedId,
        values: selectedId != null ? [selectedId] : [],
        displayValues: selectedId != null ? [optionLabel(field.options, selectedId)] : [],
      };
    }

    if (field.control === 'tags') {
      const tags = tagValues(field);
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: true,
        value: tags.length ? tags.join(', ') : null,
        values: tags,
        displayValues: tags,
      };
    }

    const text = String(field.value ?? '').trim();
    return {
      metadataKeyId: field.id,
      keyName: field.keyName,
      controlType: field.controlType,
      isMultiselect: false,
      value: text || null,
      values: [],
      displayValues: text ? [text] : [],
    };
  });
}

interface UseDocumentUploadWizardOptions {
  onWarn: (detail: string) => void;
  onSuccess: (detail: string) => void;
  onError: (detail: string) => void;
}

export function useDocumentUploadWizard({ onWarn, onSuccess, onError }: UseDocumentUploadWizardOptions) {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [disciplines, setDisciplines] = useState<KmsHierarchyDiscipline[]>([]);
  const [generalMasters, setGeneralMasters] = useState<KmsGeneralMaster[]>([]);

  const [disciplineId, setDisciplineId] = useState<number | null>(null);
  const [subCategoryId, setSubCategoryId] = useState<number | null>(null);
  const [componentTypeId, setComponentTypeId] = useState<number | null>(null);
  const [documentTypeId, setDocumentTypeId] = useState<number | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('');
  const [remarks, setRemarks] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileExtension, setFileExtension] = useState('');
  const [fileSizeLabel, setFileSizeLabel] = useState('');
  const [fileType, setFileType] = useState('');

  const [metaFields, setMetaFields] = useState<MetaField[]>([]);

  const activeStep = STEPS[activeStepIndex];

  const findDiscipline = useCallback(
    () => disciplines.find((item) => item.id === disciplineId),
    [disciplines, disciplineId],
  );

  const findSubCategory = useCallback(
    () => findDiscipline()?.subCategories.find((item) => item.id === subCategoryId),
    [findDiscipline, subCategoryId],
  );

  const findComponentType = useCallback(
    () => findSubCategory()?.componentTypes.find((item) => item.id === componentTypeId),
    [findSubCategory, componentTypeId],
  );

  const disciplineOptions = useMemo<IdLabelOption[]>(
    () => disciplines.map((item) => ({ label: item.name, value: item.id })),
    [disciplines],
  );

  const subCategoryOptions = useMemo<IdLabelOption[]>(
    () =>
      (findDiscipline()?.subCategories ?? []).map((item) => ({
        label: item.name,
        value: item.id,
      })),
    [findDiscipline],
  );

  const componentTypeOptions = useMemo<IdLabelOption[]>(
    () =>
      (findSubCategory()?.componentTypes ?? []).map((item) => ({
        label: item.name,
        value: item.id,
      })),
    [findSubCategory],
  );

  const documentTypeOptions = useMemo<IdLabelOption[]>(
    () =>
      (findComponentType()?.documentTypes ?? []).map((item) => ({
        label: item.name,
        value: item.id,
      })),
    [findComponentType],
  );

  const classificationPath = useMemo(() => {
    const parts = [
      optionLabel(disciplineOptions, disciplineId),
      optionLabel(subCategoryOptions, subCategoryId),
      optionLabel(componentTypeOptions, componentTypeId),
      optionLabel(documentTypeOptions, documentTypeId),
    ].filter(Boolean);

    return parts.length ? parts.join(' > ') : '';
  }, [disciplineOptions, subCategoryOptions, componentTypeOptions, documentTypeOptions, disciplineId, subCategoryId, componentTypeId, documentTypeId]);

  const classificationValid =
    disciplineId != null &&
    subCategoryId != null &&
    componentTypeId != null &&
    documentTypeId != null;

  const detailsValid = !!title.trim() && !!selectedFile && !!fileName;

  const metadataValid = metaFields
    .filter((field) => field.required)
    .every((field) => hasMetaValue(field));

  const loadMasters = useCallback(async () => {
    setLoading(true);

    try {
      const hierarchy = await kmsService.getHierarchyMasters();
      setDisciplines(hierarchy.disciplines ?? []);

      try {
        const general = await kmsService.getGeneralMasters();
        const masters = general.masters ?? [];
        setGeneralMasters(masters);
        setMetaFields(buildMetaFields(masters));
      } catch {
        onWarn('Failed to load general masters.');
      }
    } catch {
      onWarn('Failed to load hierarchy masters.');
    } finally {
      setLoading(false);
    }
  }, [onWarn]);

  useEffect(() => {
    void loadMasters();
  }, [loadMasters]);

  const onDisciplineChange = useCallback((value: number | null) => {
    setDisciplineId(value);
    setSubCategoryId(null);
    setComponentTypeId(null);
    setDocumentTypeId(null);
  }, []);

  const onSubCategoryChange = useCallback((value: number | null) => {
    setSubCategoryId(value);
    setComponentTypeId(null);
    setDocumentTypeId(null);
  }, []);

  const onComponentTypeChange = useCallback((value: number | null) => {
    setComponentTypeId(value);
    setDocumentTypeId(null);
  }, []);

  const applyFile = useCallback((file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      setFileName('');
      setFileExtension('');
      setFileSizeLabel('');
      setFileType('');
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    const parts = file.name.split('.');
    const extension = parts.length > 1 ? parts.pop()!.toLowerCase() : '';
    setFileExtension(extension);
    setFileType(file.type || (extension ? `.${extension}` : 'Unknown'));
    setFileSizeLabel(formatUploadFileSize(file.size));
  }, []);

  const clearFile = useCallback(() => {
    applyFile(null);
  }, [applyFile]);

  const onFileSelected = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      applyFile(event.target.files?.[0] ?? null);
    },
    [applyFile],
  );

  const onFileDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      applyFile(event.dataTransfer?.files?.[0] ?? null);
    },
    [applyFile],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
  }, []);

  const updateMetaField = useCallback((keyName: string, updater: (field: MetaField) => MetaField) => {
    setMetaFields((prev) => prev.map((field) => (field.keyName === keyName ? updater(field) : field)));
  }, []);

  const commitTagDraft = useCallback((field: MetaField) => {
    const parts = String(field.draft ?? '')
      .split(/[,;]+/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (!parts.length) {
      updateMetaField(field.keyName, (current) => ({ ...current, draft: '' }));
      return;
    }

    const existing = tagValues(field);
    const merged = [...existing];

    for (const part of parts) {
      if (!merged.some((tag) => tag.toLowerCase() === part.toLowerCase())) {
        merged.push(part);
      }
    }

    updateMetaField(field.keyName, (current) => ({ ...current, value: merged, draft: '' }));
  }, [updateMetaField]);

  const addTag = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>, field: MetaField) => {
      if (event.key !== 'Enter') {
        return;
      }
      event.preventDefault();
      commitTagDraft(field);
    },
    [commitTagDraft],
  );

  const onTagBlur = useCallback(
    (field: MetaField) => {
      commitTagDraft(field);
    },
    [commitTagDraft],
  );

  const removeTag = useCallback(
    (field: MetaField, tag: string) => {
      updateMetaField(field.keyName, (current) => ({
        ...current,
        value: tagValues(current).filter((item) => item !== tag),
      }));
    },
    [updateMetaField],
  );

  const removeMultiValue = useCallback(
    (field: MetaField, value: number) => {
      if (field.control !== 'multiselect' || !Array.isArray(field.value)) {
        return;
      }

      updateMetaField(field.keyName, (current) => ({
        ...current,
        value: (current.value as number[]).filter((item) => item !== value),
      }));
    },
    [updateMetaField],
  );

  const selectedMultiOptions = useCallback((field: MetaField): IdLabelOption[] => {
    if (field.control !== 'multiselect' || !Array.isArray(field.value)) {
      return [];
    }

    const values = field.value as number[];
    return field.options.filter((option) => values.includes(option.value));
  }, []);

  const metaValueLabel = useCallback((field: MetaField): string => {
    if (field.control === 'multiselect') {
      const values = Array.isArray(field.value) ? field.value : [];
      if (!values.length) {
        return '—';
      }

      return (
        values
          .map((value) => optionLabel(field.options, value as number))
          .filter(Boolean)
          .join(', ') || '—'
      );
    }

    if (field.control === 'dropdown') {
      return optionLabel(field.options, field.value as number | null) || '—';
    }

    if (field.control === 'tags') {
      const tags = tagValues(field);
      return tags.length ? tags.join(', ') : '—';
    }

    const text = String(field.value ?? '').trim();
    return text || '—';
  }, []);

  const isMetaFieldInvalid = useCallback(
    (field: MetaField) => submitted && field.required && !hasMetaValue(field),
    [submitted],
  );

  const resetWizard = useCallback(() => {
    setActiveStepIndex(0);
    setSubmitted(false);
    setDisciplineId(null);
    setSubCategoryId(null);
    setComponentTypeId(null);
    setDocumentTypeId(null);
    setTitle('');
    setDescription('');
    setVersion('');
    setRemarks('');
    applyFile(null);
    setMetaFields(buildMetaFields(generalMasters));
  }, [applyFile, generalMasters]);

  const goNext = useCallback(() => {
    setSubmitted(true);

    if (activeStep.key === 'classification' && !classificationValid) {
      onWarn('Please select all classification fields.');
      return;
    }

    if (activeStep.key === 'details' && !detailsValid) {
      onWarn('Please fill required document details and upload a file.');
      return;
    }

    if (activeStep.key === 'metadata' && !metadataValid) {
      onWarn('Please fill all required metadata fields.');
      return;
    }

    setSubmitted(false);
    if (activeStepIndex < STEPS.length - 1) {
      setActiveStepIndex((prev) => prev + 1);
    }
  }, [activeStep.key, activeStepIndex, classificationValid, detailsValid, metadataValid, onWarn]);

  const goBack = useCallback(() => {
    setSubmitted(false);
    if (activeStepIndex > 0) {
      setActiveStepIndex((prev) => prev - 1);
    }
  }, [activeStepIndex]);

  const goToStep = useCallback(
    (index: number) => {
      if (index < activeStepIndex) {
        setSubmitted(false);
        setActiveStepIndex(index);
      }
    },
    [activeStepIndex],
  );

  const submit = useCallback(async () => {
    setSubmitted(true);

    if (!classificationValid || !detailsValid || !metadataValid) {
      onWarn('Please complete all required steps before submitting.');
      return;
    }

    if (!selectedFile) {
      onWarn('Please upload a document file.');
      return;
    }

    setSubmitting(true);
    const file = selectedFile;
    const payload: KmsCreateDocumentRequest = {
      disciplineId: disciplineId!,
      subCategoryId: subCategoryId!,
      componentTypeId: componentTypeId!,
      documentTypeId: documentTypeId!,
      title: title.trim(),
      description: description.trim(),
      version: version.trim(),
      remarks: remarks.trim(),
      fileName,
      fileExtension,
      fileSize: file.size,
      fileType,
      metadata: buildMetadataPayload(metaFields),
    };

    try {
      const response = await kmsService.createDocument(payload, file);
      setSubmitting(false);

      if (!isApiSuccess(response)) {
        onError(getApiMessage(response, 'Failed to create document.'));
        return;
      }

      onSuccess(getApiMessage(response, 'Document uploaded successfully.'));
      resetWizard();
    } catch (error) {
      setSubmitting(false);
      onError(getHttpErrorMessage(error, 'Failed to create document.'));
    }
  }, [
    classificationValid,
    componentTypeId,
    description,
    disciplineId,
    documentTypeId,
    detailsValid,
    fileExtension,
    fileName,
    fileType,
    metaFields,
    metadataValid,
    onError,
    onSuccess,
    onWarn,
    remarks,
    resetWizard,
    selectedFile,
    subCategoryId,
    title,
    version,
  ]);

  return {
    steps: STEPS,
    activeStep,
    activeStepIndex,
    loading,
    submitting,
    submitted,
    disciplineId,
    subCategoryId,
    componentTypeId,
    documentTypeId,
    title,
    description,
    version,
    remarks,
    selectedFile,
    fileName,
    fileExtension,
    fileSizeLabel,
    fileType,
    metaFields,
    disciplineOptions,
    subCategoryOptions,
    componentTypeOptions,
    documentTypeOptions,
    classificationPath,
    classificationValid,
    detailsValid,
    metadataValid,
    setTitle,
    setDescription,
    setVersion,
    setRemarks,
    onDisciplineChange,
    onSubCategoryChange,
    onComponentTypeChange,
    setDocumentTypeId,
    onFileSelected,
    onFileDrop,
    onDragOver,
    clearFile,
    updateMetaField,
    removeMultiValue,
    addTag,
    onTagBlur,
    removeTag,
    tagValues,
    selectedMultiOptions,
    metaValueLabel,
    isMetaFieldInvalid,
    goNext,
    goBack,
    goToStep,
    submit,
  };
}
