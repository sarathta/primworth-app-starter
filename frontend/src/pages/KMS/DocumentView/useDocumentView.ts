import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import * as XLSX from 'xlsx';
import type { TreeNode } from 'primereact/treenode';
import type { DataTableSortEvent } from 'primereact/datatable';
import { kmsService } from '@/services/kmsService';
import { fetchWithTimeoutAndRetry } from '@/services/api';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import type {
  EditMetaField,
  IdLabelOption,
  KmsGeneralMaster,
  KmsHierarchyDiscipline,
  KmsHierarchyDocument,
  KmsHierarchySelection,
  MetaFilterField,
} from '@/types/kms.types';
import {
  buildDocumentCacheKey,
  buildEditMetaFields,
  buildFilterFields,
  buildMetadataPayload,
  compareUploadedOn,
  filterDocuments,
  filterTagValues,
  findTreeNodeByKey,
  getDownloadFileName,
  getDocumentFieldValue,
  getExportMetadataKeys,
  hasEditMetaValue,
  hasFilterValue,
  hierarchySelectionFromNode,
  isIframePreviewable,
  isImageFile,
  isInlinePreviewableDoc,
  isLikelyErrorBlob,
  mapDocumentImportRow,
  normalizePreviewBlob,
  parseDocumentsResponse,
  resolveEditHierarchy,
  toTreeNode,
  commitTagDraft,
} from '@/utils/kms/documentViewUtils';

export type DrawerPreviewKind = 'iframe' | 'image' | 'unsupported' | null;

interface UseDocumentViewOptions {
  onWarn: (detail: string) => void;
  onSuccess: (detail: string, summary?: string) => void;
  onError: (detail: string, summary?: string) => void;
}

export function useDocumentView({ onWarn, onSuccess, onError }: UseDocumentViewOptions) {
  const [loading, setLoading] = useState(true);
  const [hierarchyLoading, setHierarchyLoading] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);

  const [treeNodes, setTreeNodes] = useState<TreeNode[]>([]);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null);
  const [selectedHierarchy, setSelectedHierarchy] = useState<KmsHierarchySelection | null>(null);

  const [documents, setDocuments] = useState<KmsHierarchyDocument[]>([]);
  const [totalDocumentCount, setTotalDocumentCount] = useState(0);
  const [tableSearch, setTableSearch] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const [generalMasters, setGeneralMasters] = useState<KmsGeneralMaster[]>([]);
  const [filterFields, setFilterFields] = useState<MetaFilterField[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<number | null>(null);
  const [deletingDocumentId, setDeletingDocumentId] = useState<number | null>(null);
  const [documentImporting, setDocumentImporting] = useState(false);

  const [detailsDoc, setDetailsDoc] = useState<KmsHierarchyDocument | null>(null);
  const [drawerPreviewLoading, setDrawerPreviewLoading] = useState(false);
  const [drawerPreviewKind, setDrawerPreviewKind] = useState<DrawerPreviewKind>(null);
  const [drawerPreviewUrl, setDrawerPreviewUrl] = useState<string | null>(null);

  const [editVisible, setEditVisible] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editSubmitted, setEditSubmitted] = useState(false);
  const [editingDocumentId, setEditingDocumentId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editMetaFields, setEditMetaFields] = useState<EditMetaField[]>([]);

  const [editDisciplines, setEditDisciplines] = useState<KmsHierarchyDiscipline[]>([]);
  const [editDisciplineOptions, setEditDisciplineOptions] = useState<IdLabelOption[]>([]);
  const [editSubCategoryOptions, setEditSubCategoryOptions] = useState<IdLabelOption[]>([]);
  const [editComponentTypeOptions, setEditComponentTypeOptions] = useState<IdLabelOption[]>([]);
  const [editDocumentTypeOptions, setEditDocumentTypeOptions] = useState<IdLabelOption[]>([]);
  const [editSelectedDisciplineId, setEditSelectedDisciplineId] = useState<number | null>(null);
  const [editSelectedSubCategoryId, setEditSelectedSubCategoryId] = useState<number | null>(null);
  const [editSelectedComponentTypeId, setEditSelectedComponentTypeId] = useState<number | null>(null);
  const [editSelectedDocumentTypeId, setEditSelectedDocumentTypeId] = useState<number | null>(null);

  const [editReplaceFile, setEditReplaceFile] = useState<File | null>(null);
  const [editReplaceFileName, setEditReplaceFileName] = useState('');

  const drawerObjectUrlRef = useRef<string | null>(null);
  const drawerLoadSeqRef = useRef(0);
  const documentsLoadSeqRef = useRef(0);
  const initialHierarchyLoadedRef = useRef(false);
  const selectedDocumentIdRef = useRef<number | null>(null);

  useEffect(() => {
    selectedDocumentIdRef.current = selectedDocumentId;
  }, [selectedDocumentId]);

  const releaseDrawerPreviewUrl = useCallback(() => {
    if (drawerObjectUrlRef.current) {
      URL.revokeObjectURL(drawerObjectUrlRef.current);
      drawerObjectUrlRef.current = null;
    }
  }, []);

  const closeDocumentDetails = useCallback(() => {
    setSelectedDocumentId(null);
    setDetailsDoc(null);
    setDrawerPreviewLoading(false);
    setDrawerPreviewKind(null);
    setDrawerPreviewUrl(null);
    releaseDrawerPreviewUrl();
    drawerLoadSeqRef.current += 1;
  }, [releaseDrawerPreviewUrl]);

  const loadDocuments = useCallback(
    async (id?: number | null, type?: string | null) => {
      const requestId = ++documentsLoadSeqRef.current;
      setDocumentsLoading(true);
      setDocuments([]);
      setSelectedDocumentId(null);
      closeDocumentDetails();

      try {
        const response = await kmsService.getDocumentsByHierarchy(id, type);
        if (requestId !== documentsLoadSeqRef.current) {
          return;
        }

        const parsed = parseDocumentsResponse(response);
        setDocuments(parsed.documents);
        setTotalDocumentCount(parsed.documentCount);
      } catch {
        if (requestId !== documentsLoadSeqRef.current) {
          return;
        }

        onWarn(
          id != null && type
            ? 'Failed to load documents for the selected classification.'
            : 'Failed to load documents.',
        );
        setDocuments([]);
      } finally {
        if (requestId === documentsLoadSeqRef.current) {
          setDocumentsLoading(false);
        }
      }
    },
    [closeDocumentDetails, onWarn],
  );

  const loadHierarchy = useCallback(
    async (selectFirst = false) => {
      setHierarchyLoading(true);

      try {
        const hierarchy = await kmsService.getHierarchyDocumentsCount();
        const nodes = (hierarchy ?? []).map((item) => toTreeNode(item) as TreeNode);
        setTreeNodes(nodes);
        setHierarchyLoading(false);
        setLoading(false);

        if (selectFirst && nodes[0]?.key) {
          const firstNode = nodes[0];
          setSelectedNodeKey(firstNode.key != null ? String(firstNode.key) : null);
          const selection = hierarchySelectionFromNode(firstNode);
          setSelectedHierarchy(selection);
          void loadDocuments(selection?.id, selection?.type);
        }
      } catch {
        setHierarchyLoading(false);
        setLoading(false);
        onWarn('Failed to load classification hierarchy.');
      }
    },
    [loadDocuments, onWarn],
  );

  const refreshHierarchyCounts = useCallback(async () => {
    const selectedKey = selectedNodeKey;

    try {
      const hierarchy = await kmsService.getHierarchyDocumentsCount();
      const nodes = (hierarchy ?? []).map((item) => toTreeNode(item) as TreeNode);
      setTreeNodes(nodes);

      if (selectedKey) {
        const node = findTreeNodeByKey(nodes, selectedKey);
        if (node) {
          setSelectedNodeKey(node.key != null ? String(node.key) : null);
          const selection = hierarchySelectionFromNode(node);
          if (selection) {
            setSelectedHierarchy(selection);
          }
        }
      }
    } catch {
      /* non-critical */
    }
  }, [selectedNodeKey]);

  useEffect(() => {
    let cancelled = false;

    async function loadPageData() {
      setLoading(true);

      try {
        const general = await kmsService.getGeneralMasters();
        if (cancelled) return;
        const masters = general.masters ?? [];
        setGeneralMasters(masters);
        setFilterFields(buildFilterFields(masters));
      } catch {
        if (!cancelled) {
          onWarn('Failed to load metadata masters.');
        }
      }

      try {
        const response = await kmsService.getHierarchyMasters();
        if (cancelled) return;
        const disciplines = response.disciplines ?? [];
        setEditDisciplines(disciplines);
        setEditDisciplineOptions(disciplines.map((d) => ({ label: d.name, value: d.id })));
      } catch {
        /* non-critical */
      }

      if (!cancelled && !initialHierarchyLoadedRef.current) {
        initialHierarchyLoadedRef.current = true;
        await loadHierarchy(true);
      }
    }

    void loadPageData();

    return () => {
      cancelled = true;
      releaseDrawerPreviewUrl();
    };
  }, [loadHierarchy, onWarn, releaseDrawerPreviewUrl]);

  const loadDrawerPreview = useCallback(
    async (doc: KmsHierarchyDocument, selectedId: number) => {
      const requestId = ++drawerLoadSeqRef.current;

      try {
        const response = await fetchWithTimeoutAndRetry(
          () => kmsService.getDocument(doc.documentId, buildDocumentCacheKey(doc)),
          8000,
          0,
        );
        if (requestId !== drawerLoadSeqRef.current || selectedDocumentIdRef.current !== selectedId) {
          return;
        }

        const blob = response.blob;
        if (!blob || blob.size === 0 || isLikelyErrorBlob(blob)) {
          setDrawerPreviewLoading(false);
          setDrawerPreviewKind('unsupported');
          setDrawerPreviewUrl(null);
          releaseDrawerPreviewUrl();
          return;
        }

        const fileName = getDownloadFileName(response.headers.get('content-disposition'), doc);
        const previewBlob = normalizePreviewBlob(blob, fileName);

        releaseDrawerPreviewUrl();
        const objectUrl = URL.createObjectURL(previewBlob);
        drawerObjectUrlRef.current = objectUrl;

        if (isImageFile(previewBlob, fileName)) {
          setDrawerPreviewKind('image');
          setDrawerPreviewUrl(objectUrl);
        } else if (isIframePreviewable(previewBlob, fileName)) {
          setDrawerPreviewKind('iframe');
          setDrawerPreviewUrl(objectUrl);
        } else {
          setDrawerPreviewKind('unsupported');
          setDrawerPreviewUrl(null);
          releaseDrawerPreviewUrl();
        }

        setDrawerPreviewLoading(false);
      } catch {
        if (requestId !== drawerLoadSeqRef.current || selectedDocumentIdRef.current !== selectedId) {
          return;
        }

        setDrawerPreviewLoading(false);
        setDrawerPreviewKind('unsupported');
        setDrawerPreviewUrl(null);
        releaseDrawerPreviewUrl();
      }
    },
    [releaseDrawerPreviewUrl],
  );

  useEffect(() => {
    if (!detailsDoc || !selectedDocumentId) {
      return;
    }

    if (!isInlinePreviewableDoc(detailsDoc)) {
      setDrawerPreviewLoading(false);
      setDrawerPreviewKind('unsupported');
      setDrawerPreviewUrl(null);
      releaseDrawerPreviewUrl();
      return;
    }

    setDrawerPreviewLoading(true);
    setDrawerPreviewKind(null);
    setDrawerPreviewUrl(null);
    releaseDrawerPreviewUrl();

    const timeoutId = window.setTimeout(() => {
      void loadDrawerPreview(detailsDoc, selectedDocumentId);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [detailsDoc, selectedDocumentId, loadDrawerPreview, releaseDrawerPreviewUrl]);

  const filteredDocuments = useMemo(
    () => filterDocuments(documents, tableSearch, filterFields),
    [documents, tableSearch, filterFields],
  );

  const activeFilterCount = useMemo(
    () => filterFields.filter((field) => hasFilterValue(field)).length,
    [filterFields],
  );

  const onTreeSelect = useCallback(
    (node: TreeNode) => {
      const selection = hierarchySelectionFromNode(node);
      if (!selection) {
        return;
      }

      setSelectedNodeKey(node.key != null ? String(node.key) : null);
      setSelectedHierarchy(selection);
      void loadDocuments(selection.id, selection.type);
    },
    [loadDocuments],
  );

  const onTreeUnselect = useCallback(() => {
    setSelectedNodeKey(null);
    setSelectedHierarchy(null);
    void loadDocuments();
  }, [loadDocuments]);

  const resetAllFilters = useCallback(() => {
    location.reload();
  }, []);

  const clearMetadataFilters = useCallback(() => {
    setFilterFields((current) =>
      current.map((field) => {
        if (field.control === 'multiselect' || field.control === 'tags') {
          return { ...field, value: [], draft: '' };
        }
        if (field.control === 'dropdown') {
          return { ...field, value: null };
        }
        return { ...field, value: '' };
      }),
    );
  }, []);

  const updateFilterField = useCallback((id: number, updater: (field: MetaFilterField) => MetaFilterField) => {
    setFilterFields((current) => current.map((field) => (field.id === id ? updater(field) : field)));
  }, []);

  const addFilterTag = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>, field: MetaFilterField) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        updateFilterField(field.id, (current) => commitTagDraft(current));
      }
    },
    [updateFilterField],
  );

  const onFilterTagBlur = useCallback(
    (field: MetaFilterField) => {
      updateFilterField(field.id, (current) => commitTagDraft(current));
    },
    [updateFilterField],
  );

  const removeFilterTag = useCallback(
    (field: MetaFilterField, tag: string) => {
      updateFilterField(field.id, (current) => ({
        ...current,
        value: filterTagValues(current).filter((item) => item !== tag),
      }));
    },
    [updateFilterField],
  );

  const openDocumentDetails = useCallback((doc: KmsHierarchyDocument) => {
    if (selectedDocumentIdRef.current !== doc.documentId) {
      drawerLoadSeqRef.current += 1;
    }

    setSelectedDocumentId(doc.documentId);
    setDetailsDoc(doc);
  }, []);

  const onDrawerPreviewMediaError = useCallback(() => {
    if (drawerPreviewLoading) {
      return;
    }

    setDrawerPreviewKind('unsupported');
    setDrawerPreviewUrl(null);
    releaseDrawerPreviewUrl();
  }, [drawerPreviewLoading, releaseDrawerPreviewUrl]);

  const viewDocument = useCallback(
    async (doc: KmsHierarchyDocument) => {
      setSelectedDocumentId(doc.documentId);

      try {
        const response = await kmsService.getDocument(doc.documentId, buildDocumentCacheKey(doc));
        const blob = response.blob;

        if (!blob || blob.size === 0) {
          onWarn('The document file is empty or unavailable.');
          return;
        }

        const fileName = getDownloadFileName(response.headers.get('content-disposition'), doc);
        const previewBlob = normalizePreviewBlob(blob, fileName);
        const objectUrl = URL.createObjectURL(previewBlob);
        const opened = window.open(objectUrl, '_blank');

        if (!opened) {
          URL.revokeObjectURL(objectUrl);
          onWarn('Pop-up blocked. Allow pop-ups for this site to open the document.');
          return;
        }

        opened.opener = null;
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } catch {
        onWarn('Failed to load the document.');
      }
    },
    [onWarn],
  );

  const downloadDocument = useCallback(
    async (doc: KmsHierarchyDocument) => {
      setDownloadingDocumentId(doc.documentId);

      try {
        const response = await kmsService.getDocument(doc.documentId, buildDocumentCacheKey(doc));
        const blob = response.blob;

        if (!blob || blob.size === 0) {
          onWarn('The document file is empty or unavailable.');
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = getDownloadFileName(response.headers.get('content-disposition'), doc);
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      } catch {
        onWarn('Failed to download the document.');
      } finally {
        setDownloadingDocumentId(null);
      }
    },
    [onWarn],
  );

  const exportDocumentsCsv = useCallback(() => {
    if (!documents.length) return;

    const now = new Date();
    const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const fileName = `KMS_Documents_${datePart}.xlsx`;

    const metaKeys = getExportMetadataKeys(filterFields, documents);
    const header = [
      'Title',
      'Discipline',
      'Sub Category',
      'Component Type',
      'Document Type',
      'Version',
      'Description',
      'Remarks',
      'Original File Name',
      'File Extension',
      'File Size',
      'File Server Path',
      ...metaKeys,
    ];

    const rows = documents.map((doc) => [
      doc.title ?? '',
      doc.discipline ?? '',
      doc.subCategory ?? '',
      doc.componentType ?? '',
      doc.documentType ?? '',
      doc.version ?? '',
      doc.description ?? '',
      doc.remarks ?? '',
      doc.originalFileName ?? doc.fileName ?? '',
      doc.fileExtension ?? '',
      doc.fileSize != null ? String(doc.fileSize) : '',
      doc.fileServerpath ?? '',
      ...metaKeys.map((key) => getDocumentFieldValue(doc, key)),
    ]);

    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([header, ...rows]);
    sheet['!cols'] = header.map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(workbook, sheet, 'Documents');
    XLSX.writeFile(workbook, fileName);

    onSuccess(`${documents.length} document(s) exported to ${fileName}.`, 'Export');
  }, [documents, filterFields, onSuccess]);

  const onDocumentFileSelected = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.target;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;

      setDocumentImporting(true);
      const reader = new FileReader();

      reader.onload = () => {
        try {
          const workbook = XLSX.read(reader.result, { type: 'binary' });
          const sheetName = workbook.SheetNames?.[0];
          const sheet = sheetName ? workbook.Sheets[sheetName] : null;
          if (!sheet) {
            setDocumentImporting(false);
            onWarn('Unable to read the selected Excel file.');
            return;
          }

          const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
          const rows = parsed.map((record) => mapDocumentImportRow(record)).filter((row) => !!row);

          if (!rows.length) {
            setDocumentImporting(false);
            onWarn('No valid document rows found in the file.');
            return;
          }

          void kmsService
            .importDocuments({ rows })
            .then((response) => {
              setDocumentImporting(false);
              if (!isApiSuccess(response)) {
                onError(getApiMessage(response, 'Failed to import documents.'), 'Import failed');
                return;
              }

              onSuccess(getApiMessage(response, 'Documents imported successfully.'), 'Import');
              void loadDocuments(selectedHierarchy?.id, selectedHierarchy?.type);
              void loadHierarchy();
            })
            .catch((error) => {
              setDocumentImporting(false);
              onError(getHttpErrorMessage(error, 'Failed to import documents.'), 'Import failed');
            });
        } catch {
          setDocumentImporting(false);
          onWarn('Invalid file format. Please upload a valid Excel file.');
        }
      };

      reader.onerror = () => {
        setDocumentImporting(false);
        onWarn('Unable to read the selected file.');
      };

      reader.readAsBinaryString(file);
    },
    [loadDocuments, loadHierarchy, onError, onSuccess, onWarn, selectedHierarchy],
  );

  const deleteDocument = useCallback(
    async (doc: KmsHierarchyDocument) => {
      setDeletingDocumentId(doc.documentId);

      try {
        const response = await kmsService.deleteDocument(doc.documentId);
        if (!isApiSuccess(response)) {
          onError(getApiMessage(response, 'Failed to delete document.'), 'Delete failed');
          return;
        }

        onSuccess(getApiMessage(response, 'Document deleted successfully.'), 'Deleted');
        void loadDocuments(selectedHierarchy?.id, selectedHierarchy?.type);
        void refreshHierarchyCounts();
      } catch (error) {
        onError(getHttpErrorMessage(error, 'Failed to delete document.'), 'Delete failed');
      } finally {
        setDeletingDocumentId(null);
      }
    },
    [loadDocuments, onError, onSuccess, refreshHierarchyCounts, selectedHierarchy],
  );

  const closeEditDialog = useCallback(() => {
    setEditVisible(false);
    setEditSaving(false);
    setEditSubmitted(false);
    setEditingDocumentId(null);
    setEditMetaFields([]);
    setEditSelectedDisciplineId(null);
    setEditSelectedSubCategoryId(null);
    setEditSelectedComponentTypeId(null);
    setEditSelectedDocumentTypeId(null);
    setEditSubCategoryOptions([]);
    setEditComponentTypeOptions([]);
    setEditDocumentTypeOptions([]);
    setEditReplaceFile(null);
    setEditReplaceFileName('');
  }, []);

  const applyEditDocument = useCallback(
    (doc: KmsHierarchyDocument) => {
      setEditTitle(doc.title ?? '');
      setEditVersion(doc.version ?? '');
      setEditDescription(doc.description ?? '');
      setEditRemarks(doc.remarks ?? '');
      setEditMetaFields(buildEditMetaFields(doc, generalMasters));
      setEditReplaceFile(null);
      setEditReplaceFileName('');

      const hierarchy = resolveEditHierarchy(doc, editDisciplines);
      setEditSelectedDisciplineId(hierarchy.editSelectedDisciplineId);
      setEditSelectedSubCategoryId(hierarchy.editSelectedSubCategoryId);
      setEditSelectedComponentTypeId(hierarchy.editSelectedComponentTypeId);
      setEditSelectedDocumentTypeId(hierarchy.editSelectedDocumentTypeId);
      setEditSubCategoryOptions(hierarchy.editSubCategoryOptions);
      setEditComponentTypeOptions(hierarchy.editComponentTypeOptions);
      setEditDocumentTypeOptions(hierarchy.editDocumentTypeOptions);
    },
    [editDisciplines, generalMasters],
  );

  const openEditDocument = useCallback(
    (doc: KmsHierarchyDocument) => {
      setEditVisible(true);
      setEditSaving(false);
      setEditSubmitted(false);
      setEditingDocumentId(doc.documentId);
      applyEditDocument(doc);
    },
    [applyEditDocument],
  );

  const onEditDisciplineChange = useCallback(
    (disciplineId: number | null) => {
      setEditSelectedDisciplineId(disciplineId);
      const discipline = editDisciplines.find((d) => d.id === disciplineId) ?? null;
      setEditSubCategoryOptions(discipline?.subCategories.map((s) => ({ label: s.name, value: s.id })) ?? []);
      setEditSelectedSubCategoryId(null);
      setEditComponentTypeOptions([]);
      setEditSelectedComponentTypeId(null);
      setEditDocumentTypeOptions([]);
      setEditSelectedDocumentTypeId(null);
    },
    [editDisciplines],
  );

  const onEditSubCategoryChange = useCallback(
    (subCategoryId: number | null) => {
      setEditSelectedSubCategoryId(subCategoryId);
      const discipline = editDisciplines.find((d) => d.id === editSelectedDisciplineId) ?? null;
      const subCat = discipline?.subCategories.find((s) => s.id === subCategoryId) ?? null;
      setEditComponentTypeOptions(subCat?.componentTypes.map((c) => ({ label: c.name, value: c.id })) ?? []);
      setEditSelectedComponentTypeId(null);
      setEditDocumentTypeOptions([]);
      setEditSelectedDocumentTypeId(null);
    },
    [editDisciplines, editSelectedDisciplineId],
  );

  const onEditComponentTypeChange = useCallback(
    (componentTypeId: number | null) => {
      setEditSelectedComponentTypeId(componentTypeId);
      const discipline = editDisciplines.find((d) => d.id === editSelectedDisciplineId) ?? null;
      const subCat = discipline?.subCategories.find((s) => s.id === editSelectedSubCategoryId) ?? null;
      const compType = subCat?.componentTypes.find((c) => c.id === componentTypeId) ?? null;
      setEditDocumentTypeOptions(compType?.documentTypes.map((dt) => ({ label: dt.name, value: dt.id })) ?? []);
      setEditSelectedDocumentTypeId(null);
    },
    [editDisciplines, editSelectedDisciplineId, editSelectedSubCategoryId],
  );

  const onEditReplaceFileSelected = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0] ?? null;
    input.value = '';
    setEditReplaceFile(file);
    setEditReplaceFileName(file?.name ?? '');
  }, []);

  const clearEditReplaceFile = useCallback(() => {
    setEditReplaceFile(null);
    setEditReplaceFileName('');
  }, []);

  const updateEditMetaField = useCallback((id: number, updater: (field: EditMetaField) => EditMetaField) => {
    setEditMetaFields((current) => current.map((field) => (field.id === id ? updater(field) : field)));
  }, []);

  const addEditTag = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>, field: EditMetaField) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        updateEditMetaField(field.id, (current) => commitTagDraft(current));
      }
    },
    [updateEditMetaField],
  );

  const onEditTagBlur = useCallback(
    (field: EditMetaField) => {
      updateEditMetaField(field.id, (current) => commitTagDraft(current));
    },
    [updateEditMetaField],
  );

  const removeEditTag = useCallback(
    (field: EditMetaField, tag: string) => {
      updateEditMetaField(field.id, (current) => ({
        ...current,
        value: filterTagValues(current).filter((item) => item !== tag),
      }));
    },
    [updateEditMetaField],
  );

  const isEditMetaInvalid = useCallback(
    (field: EditMetaField) => editSubmitted && field.required && !hasEditMetaValue(field),
    [editSubmitted],
  );

  const saveEditDocument = useCallback(async () => {
    setEditSubmitted(true);

    if (!editingDocumentId) {
      return;
    }

    if (!editTitle.trim()) {
      onWarn('Title is required.');
      return;
    }

    if (!editSelectedDocumentTypeId) {
      onWarn('Please select a Document Type from the hierarchy.');
      return;
    }

    if (editMetaFields.some((field) => field.required && !hasEditMetaValue(field))) {
      onWarn('Please fill all required metadata fields.');
      return;
    }

    setEditSaving(true);

    const metadata = buildMetadataPayload(editMetaFields);
    const formData = new FormData();
    formData.append('documentId', String(editingDocumentId));
    formData.append('title', editTitle.trim());
    formData.append('description', editDescription.trim());
    formData.append('version', editVersion.trim());
    formData.append('remarks', editRemarks.trim());
    formData.append('documentTypeId', String(editSelectedDocumentTypeId));
    formData.append('metadata', JSON.stringify(metadata));
    if (editReplaceFile) {
      formData.append('file', editReplaceFile, editReplaceFile.name);
    }

    try {
      const response = await kmsService.updateDocument(editingDocumentId, formData);
      if (!isApiSuccess(response)) {
        onError(getApiMessage(response, 'Failed to update document.'), 'Update failed');
        return;
      }

      onSuccess(getApiMessage(response, 'Document updated successfully.'), 'Updated');
      closeEditDialog();
      void loadDocuments(selectedHierarchy?.id, selectedHierarchy?.type);
      if (editSelectedDocumentTypeId !== null) {
        void loadHierarchy();
      }
    } catch (error) {
      onError(getHttpErrorMessage(error, 'Failed to update document.'), 'Update failed');
    } finally {
      setEditSaving(false);
    }
  }, [
    closeEditDialog,
    editDescription,
    editMetaFields,
    editRemarks,
    editReplaceFile,
    editSelectedDocumentTypeId,
    editTitle,
    editVersion,
    editingDocumentId,
    loadDocuments,
    loadHierarchy,
    onError,
    onSuccess,
    onWarn,
    selectedHierarchy,
  ]);

  const onDocumentSort = useCallback((event: DataTableSortEvent) => {
    if (!event.field || event.field !== 'uploadedOn') {
      return;
    }

    const order = event.order ?? 1;
    setDocuments((current) =>
      [...current].sort((first, second) => compareUploadedOn(first.uploadedOn, second.uploadedOn, order)),
    );
  }, []);

  return {
    loading,
    hierarchyLoading,
    documentsLoading,
    treeNodes,
    selectedNodeKey,
    setSelectedNodeKey,
    selectedHierarchy,
    documents,
    totalDocumentCount,
    tableSearch,
    setTableSearch,
    rowsPerPage,
    setRowsPerPage,
    filterFields,
    selectedDocumentId,
    downloadingDocumentId,
    deletingDocumentId,
    documentImporting,
    detailsDoc,
    drawerPreviewLoading,
    drawerPreviewKind,
    drawerPreviewUrl,
    editVisible,
    editSaving,
    editSubmitted,
    editTitle,
    setEditTitle,
    editVersion,
    setEditVersion,
    editDescription,
    setEditDescription,
    editRemarks,
    setEditRemarks,
    editMetaFields,
    editDisciplineOptions,
    editSubCategoryOptions,
    editComponentTypeOptions,
    editDocumentTypeOptions,
    editSelectedDisciplineId,
    editSelectedSubCategoryId,
    editSelectedComponentTypeId,
    editSelectedDocumentTypeId,
    setEditSelectedDocumentTypeId,
    editReplaceFileName,
    filteredDocuments,
    activeFilterCount,
    onTreeSelect,
    onTreeUnselect,
    resetAllFilters,
    clearMetadataFilters,
    updateFilterField,
    addFilterTag,
    onFilterTagBlur,
    removeFilterTag,
    openDocumentDetails,
    closeDocumentDetails,
    onDrawerPreviewMediaError,
    viewDocument,
    downloadDocument,
    exportDocumentsCsv,
    onDocumentFileSelected,
    deleteDocument,
    openEditDocument,
    closeEditDialog,
    onEditDisciplineChange,
    onEditSubCategoryChange,
    onEditComponentTypeChange,
    onEditReplaceFileSelected,
    clearEditReplaceFile,
    updateEditMetaField,
    addEditTag,
    onEditTagBlur,
    removeEditTag,
    isEditMetaInvalid,
    saveEditDocument,
    onDocumentSort,
  };
}
