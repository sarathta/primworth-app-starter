import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import * as XLSX from 'xlsx';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { useAppToast } from '@/hooks/useAppToast';
import { kmsService } from '@/services/kmsService';
import type {
  IdLabelOption,
  KmsGeneralDialogContext,
  KmsGeneralMaster,
  KmsGeneralMasterItem,
  KmsHierarchyDeleteWarning,
  KmsHierarchyDialogContext,
  KmsHierarchyDiscipline,
  KmsHierarchyDocumentCount,
  KmsHierarchyLevelKey,
  KmsHierarchyTableRow,
} from '@/types/kms.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  buildExportRows,
  buildHierarchyDeleteWarning,
  currentTableKeyForImportExport,
  exportFileNameByTableKey,
  filterMasterTableRows,
  exportHierarchyMastersFileName,
  findDiscipline,
  findSubCategory,
  getAvailableHierarchyNames,
  getDefaultNameMode,
  getGeneralDuplicateNameMessage,
  getHierarchyDuplicateNameMessage,
  HIERARCHY_LEVELS,
  KMS_MASTER_TABLE_PAGINATOR_TEMPLATE,
  KMS_MASTER_TABLE_ROWS,
  KMS_MASTER_TABLE_ROWS_OPTIONS,
  HIERARCHY_TABLE_KEYS,
  itemLabel,
  MASTER_TABS,
  METADATA_CONTROL_TYPE_OPTIONS,
  needsComponentType,
  needsDiscipline,
  needsSubCategory,
  newGeneralDialog,
  newHierarchyDialog,
  refreshHierarchyRows,
  sheetNameByTableKey,
  validateGeneralDialog,
  validateHierarchyDialog,
} from '@/utils/kms/masterdataUtils';
import './MasterData.scss';

function HierarchyDeleteWarningMessage({ warning }: { warning: KmsHierarchyDeleteWarning }) {
  return (
    <div className="delete-warning">
      <p className="delete-warning__lead">
        Delete <span className="delete-warning__type">{warning.levelLabel}</span>{' '}
        <span className="delete-warning__name">&quot;{warning.name}&quot;</span>?
      </p>

      {warning.hasChildren ? (
        <>
          <p className="delete-warning__impact-title">Linked child data</p>
          <div className="delete-warning__impacts">
            {warning.impacts.map((impact) => (
              <span key={impact.label} className="delete-warning__impact">
                <strong>{impact.count}</strong> {impact.label}
              </span>
            ))}
          </div>
          <p className="delete-warning__note">This will remove or unlink all related child records.</p>
        </>
      ) : null}

      <p className="delete-warning__impact-title">Related documents</p>
      {warning.relatedDocuments > 0 ? (
        <div className="delete-warning__impacts">
          <span className="delete-warning__impact delete-warning__impact--documents">
            <strong>{warning.relatedDocuments}</strong>{' '}
            {warning.relatedDocuments === 1 ? 'Document' : 'Documents'}
          </span>
        </div>
      ) : null}

      <p className="delete-warning__note">
        Documents in the documents table are linked using <strong>{warning.referenceField}</strong>.
        {warning.relatedDocuments > 0 ? (
          <>
            {' '}
            All {warning.relatedDocuments} related{' '}
            {warning.relatedDocuments === 1 ? 'document' : 'documents'} for this{' '}
            {warning.levelLabel.toLowerCase()} will be permanently deleted.
          </>
        ) : (
          <> Any documents linked to this {warning.levelLabel.toLowerCase()} will also be deleted.</>
        )}
        <span className="delete-warning__danger">This cannot be undone.</span>
      </p>

      {!warning.hasChildren && warning.relatedDocuments === 0 ? (
        <p className="delete-warning__note">No linked child records are under this item.</p>
      ) : null}
    </div>
  );
}

export default function MasterData() {
  const toast = useAppToast();
  const masterImportInputRef = useRef<HTMLInputElement>(null);
  const hierarchyImportInputRef = useRef<HTMLInputElement>(null);

  const [activeTabKey, setActiveTabKey] = useState('hierarchy');
  const [hierarchyLevel, setHierarchyLevel] = useState<KmsHierarchyLevelKey>('discipline');
  const [hierarchyLoading, setHierarchyLoading] = useState(true);
  const [generalLoading, setGeneralLoading] = useState(true);
  const [masterImporting, setMasterImporting] = useState(false);
  const [hierarchyImporting, setHierarchyImporting] = useState(false);

  const [disciplines, setDisciplines] = useState<KmsHierarchyDiscipline[]>([]);
  const [hierarchyDocumentCounts, setHierarchyDocumentCounts] = useState<KmsHierarchyDocumentCount[]>([]);
  const [generalMasters, setGeneralMasters] = useState<KmsGeneralMaster[]>([]);

  const [filterDisciplineId, setFilterDisciplineId] = useState<number | null>(null);
  const [filterSubCategoryId, setFilterSubCategoryId] = useState<number | null>(null);
  const [filterComponentTypeId, setFilterComponentTypeId] = useState<number | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(KMS_MASTER_TABLE_ROWS);

  const [hierarchyDialogVisible, setHierarchyDialogVisible] = useState(false);
  const [hierarchyDialogSubmitted, setHierarchyDialogSubmitted] = useState(false);
  const [hierarchySaving, setHierarchySaving] = useState(false);
  const [hierarchyDialog, setHierarchyDialog] = useState<KmsHierarchyDialogContext>(
    newHierarchyDialog('add', 'discipline'),
  );

  const [generalDialogVisible, setGeneralDialogVisible] = useState(false);
  const [generalDialogSubmitted, setGeneralDialogSubmitted] = useState(false);
  const [generalSaving, setGeneralSaving] = useState(false);
  const [generalDialog, setGeneralDialog] = useState<KmsGeneralDialogContext>(
    newGeneralDialog('manufacturers', 'Manufacturers'),
  );

  const activeTab = useMemo(
    () => MASTER_TABS.find((tab) => tab.key === activeTabKey),
    [activeTabKey],
  );

  const activeGeneralMaster = useMemo(
    () => generalMasters.find((master) => master.tableKey === activeTabKey),
    [generalMasters, activeTabKey],
  );

  const isMetadataKeysTab = activeTabKey === 'metadata_keys';

  const currentLevelLabel = useMemo(
    () => HIERARCHY_LEVELS.find((level) => level.key === hierarchyLevel)?.label ?? 'Disciplines',
    [hierarchyLevel],
  );

  const hierarchyRows = useMemo(
    () =>
      refreshHierarchyRows(
        disciplines,
        hierarchyLevel,
        filterDisciplineId,
        filterSubCategoryId,
        filterComponentTypeId,
      ),
    [disciplines, hierarchyLevel, filterDisciplineId, filterSubCategoryId, filterComponentTypeId],
  );

  const displayedHierarchyRows = useMemo(
    () => filterMasterTableRows(hierarchyRows, tableSearch),
    [hierarchyRows, tableSearch],
  );

  const disciplineOptions = useMemo<IdLabelOption[]>(
    () => disciplines.map((item) => ({ label: item.name, value: item.id })),
    [disciplines],
  );

  const subCategoryOptions = useMemo<IdLabelOption[]>(
    () =>
      (findDiscipline(disciplines, filterDisciplineId)?.subCategories ?? []).map((item) => ({
        label: item.name,
        value: item.id,
      })),
    [disciplines, filterDisciplineId],
  );

  const componentTypeOptions = useMemo<IdLabelOption[]>(
    () =>
      (findSubCategory(disciplines, filterDisciplineId, filterSubCategoryId)?.componentTypes ?? []).map(
        (item) => ({ label: item.name, value: item.id }),
      ),
    [disciplines, filterDisciplineId, filterSubCategoryId],
  );

  const dialogSubCategoryOptions = useMemo<IdLabelOption[]>(
    () =>
      (findDiscipline(disciplines, hierarchyDialog.disciplineId)?.subCategories ?? []).map((item) => ({
        label: item.name,
        value: item.id,
      })),
    [disciplines, hierarchyDialog.disciplineId],
  );

  const dialogComponentTypeOptions = useMemo<IdLabelOption[]>(
    () =>
      (
        findSubCategory(disciplines, hierarchyDialog.disciplineId, hierarchyDialog.subCategoryId)
          ?.componentTypes ?? []
      ).map((item) => ({ label: item.name, value: item.id })),
    [disciplines, hierarchyDialog.disciplineId, hierarchyDialog.subCategoryId],
  );

  const hierarchyNameOptions = useMemo(
    () => getAvailableHierarchyNames(disciplines, hierarchyDialog),
    [disciplines, hierarchyDialog],
  );

  const canLinkExistingHierarchyName =
    hierarchyDialog.mode === 'add' && hierarchyNameOptions.length > 0;

  const hierarchyDuplicateNameMessage = useMemo(
    () => getHierarchyDuplicateNameMessage(disciplines, hierarchyDialog),
    [disciplines, hierarchyDialog],
  );

  const generalDuplicateNameMessage = useMemo(
    () => getGeneralDuplicateNameMessage(activeGeneralMaster, generalDialog, isMetadataKeysTab),
    [activeGeneralMaster, generalDialog, isMetadataKeysTab],
  );

  const loadHierarchyMasters = useCallback(async () => {
    setHierarchyLoading(true);
    try {
      const response = await kmsService.getHierarchyMasters();
      setDisciplines(response.disciplines ?? []);
    } catch {
      toast.error('Failed to load hierarchy masters.', 'Load failed');
    } finally {
      setHierarchyLoading(false);
    }
  }, [toast]);

  const loadHierarchyDocumentCounts = useCallback(async () => {
    try {
      const response = await kmsService.getHierarchyDocumentsCount();
      setHierarchyDocumentCounts(response ?? []);
    } catch {
      setHierarchyDocumentCounts([]);
    }
  }, []);

  const loadGeneralMasters = useCallback(async () => {
    setGeneralLoading(true);
    try {
      const response = await kmsService.getGeneralMasters();
      setGeneralMasters(response.masters ?? []);
    } catch {
      toast.error('Failed to load general masters.', 'Load failed');
    } finally {
      setGeneralLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadHierarchyMasters();
    void loadHierarchyDocumentCounts();
    void loadGeneralMasters();
  }, [loadHierarchyMasters, loadHierarchyDocumentCounts, loadGeneralMasters]);

  const showApiMessage = useCallback(
    (
      response: { message?: string } | null | undefined,
      severity: 'success' | 'error' | 'warn',
      summary: string,
      fallback: string,
    ) => {
      const detail = getApiMessage(response, fallback);
      if (severity === 'success') toast.success(detail, summary);
      else if (severity === 'warn') toast.warn(detail, summary);
      else toast.error(detail, summary);
    },
    [toast],
  );

  const exportCurrentMasterTable = () => {
    const tableKey = currentTableKeyForImportExport(activeTab, hierarchyLevel, activeGeneralMaster);
    if (!tableKey) {
      toast.warn('No master table is selected.');
      return;
    }

    const rows = buildExportRows(tableKey, disciplines, activeGeneralMaster);
    if (!rows.length) {
      toast.warn('No records found to export.');
      return;
    }

    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = rows[0].map(() => ({ wch: 24 }));
    XLSX.utils.book_append_sheet(workbook, sheet, sheetNameByTableKey(tableKey));
    XLSX.writeFile(workbook, exportFileNameByTableKey(tableKey));
    toast.success(`${sheetNameByTableKey(tableKey)} exported successfully.`, 'Export');
  };

  const exportHierarchyMasters = () => {
    if (hierarchyLoading) {
      toast.warn('Hierarchy masters are still loading.');
      return;
    }

    const workbook = XLSX.utils.book_new();
    const sheets: Array<{ key: string; name: string }> = [
      { key: 'master_disciplines', name: 'Disciplines' },
      { key: 'master_sub_categories', name: 'Sub Categories' },
      { key: 'master_component_types', name: 'Component Types' },
      { key: 'master_document_types', name: 'Document Types' },
    ];

    for (const item of sheets) {
      const rows = buildExportRows(item.key, disciplines, activeGeneralMaster);
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet['!cols'] = rows[0].map(() => ({ wch: 28 }));
      XLSX.utils.book_append_sheet(workbook, sheet, item.name);
    }

    const fileName = exportHierarchyMastersFileName();
    XLSX.writeFile(workbook, fileName);
    toast.success(`${fileName} downloaded with 4 hierarchy sheets.`, 'Export');
  };

  const onHierarchyFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      toast.warn('Please upload a valid Excel file (.xlsx / .xls).');
      return;
    }

    setHierarchyImporting(true);
    try {
      const response = await kmsService.importHierarchyMasters(file);
      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Import failed', 'Failed to import hierarchy masters.');
        return;
      }

      showApiMessage(response, 'success', 'Import', 'Hierarchy masters imported successfully.');
      await loadHierarchyMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to import hierarchy masters.'), 'Error');
    } finally {
      setHierarchyImporting(false);
    }
  };

  const onMasterFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const tableKey = activeGeneralMaster?.tableKey ?? null;
    if (!tableKey) {
      toast.warn('No general master table is selected.');
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      toast.warn('Please upload a valid Excel file (.xlsx / .xls).');
      return;
    }

    setMasterImporting(true);
    try {
      const response = await kmsService.importGeneralMasterFile(tableKey, file);
      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Import failed', 'Failed to import master data.');
        return;
      }

      showApiMessage(response, 'success', 'Import', 'Master data imported successfully.');
      await loadGeneralMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to import master data.'), 'Error');
    } finally {
      setMasterImporting(false);
    }
  };

  const selectHierarchyLevel = (level: KmsHierarchyLevelKey) => {
    setHierarchyLevel(level);
    if (level === 'discipline') {
      setFilterDisciplineId(null);
      setFilterSubCategoryId(null);
      setFilterComponentTypeId(null);
    } else if (level === 'subCategory') {
      setFilterSubCategoryId(null);
      setFilterComponentTypeId(null);
    } else if (level === 'componentType') {
      setFilterComponentTypeId(null);
    }
  };

  const clearFilters = () => {
    setFilterDisciplineId(null);
    setFilterSubCategoryId(null);
    setFilterComponentTypeId(null);
    setTableSearch('');
    setTableFirst(0);
  };

  const openHierarchyAddDialog = () => {
    setHierarchyDialogSubmitted(false);
    const dialog = {
      ...newHierarchyDialog('add', hierarchyLevel),
      disciplineId: filterDisciplineId,
      subCategoryId: filterSubCategoryId,
      componentTypeId: filterComponentTypeId,
    };
    dialog.nameMode = getDefaultNameMode(disciplines, dialog);
    setHierarchyDialog(dialog);
    setHierarchyDialogVisible(true);
  };

  const closeHierarchyDialog = () => {
    setHierarchyDialogVisible(false);
    setHierarchyDialogSubmitted(false);
  };

  const closeGeneralDialog = () => {
    setGeneralDialogVisible(false);
    setGeneralDialogSubmitted(false);
  };

  const openHierarchyEditDialog = (row: KmsHierarchyTableRow) => {
    setHierarchyDialogSubmitted(false);
    setHierarchyDialog({
      mode: 'edit',
      level: row.level,
      levelLabel: row.levelLabel,
      itemId: row.id,
      name: row.name,
      nameMode: 'existing',
      disciplineId: row.disciplineId ?? null,
      subCategoryId: row.subCategoryId ?? null,
      componentTypeId: row.componentTypeId ?? null,
    });
    setHierarchyDialogVisible(true);
  };

  const setHierarchyNameMode = (mode: 'existing' | 'new') => {
    setHierarchyDialog((prev) => ({ ...prev, nameMode: mode, name: '' }));
  };

  const onDialogDisciplineChange = (disciplineId: number | null) => {
    setHierarchyDialog((prev) => {
      const next = { ...prev, disciplineId, subCategoryId: null, componentTypeId: null, name: '' };
      if (prev.mode === 'add') {
        next.nameMode = getDefaultNameMode(disciplines, next);
      }
      return next;
    });
  };

  const onDialogSubCategoryChange = (subCategoryId: number | null) => {
    setHierarchyDialog((prev) => {
      const next = { ...prev, subCategoryId, componentTypeId: null, name: '' };
      if (prev.mode === 'add') {
        next.nameMode = getDefaultNameMode(disciplines, next);
      }
      return next;
    });
  };

  const onDialogComponentTypeChange = (componentTypeId: number | null) => {
    setHierarchyDialog((prev) => {
      const next = { ...prev, componentTypeId, name: '' };
      if (prev.mode === 'add') {
        next.nameMode = getDefaultNameMode(disciplines, next);
      }
      return next;
    });
  };

  const saveHierarchyDialog = async () => {
    setHierarchyDialogSubmitted(true);
    if (!validateHierarchyDialog(disciplines, hierarchyDialog)) {
      toast.warn(
        hierarchyDuplicateNameMessage ?? 'Please fill all mandatory fields.',
        'Validation',
      );
      return;
    }

    const dialog = hierarchyDialog;
    const payload = {
      tableKey: HIERARCHY_TABLE_KEYS[dialog.level],
      name: dialog.name.trim(),
      disciplineId: dialog.disciplineId,
      subCategoryId: dialog.subCategoryId,
      componentTypeId: dialog.componentTypeId,
    };

    setHierarchySaving(true);
    try {
      const response =
        dialog.mode === 'add'
          ? await kmsService.createHierarchyMaster(payload)
          : await kmsService.updateHierarchyMaster(dialog.itemId!, { ...payload, id: dialog.itemId });

      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Save failed', 'Failed to save record.');
        return;
      }

      showApiMessage(
        response,
        'success',
        'Success',
        dialog.mode === 'add' ? 'Record added successfully.' : 'Record updated successfully.',
      );
      closeHierarchyDialog();
      await loadHierarchyMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to save record.'), 'Error');
    } finally {
      setHierarchySaving(false);
    }
  };

  const deleteHierarchyRow = (row: KmsHierarchyTableRow) => {
    const warning = buildHierarchyDeleteWarning(disciplines, hierarchyDocumentCounts, row);

    confirmDialog({
      group: 'kms-masterdata-delete',
      header: 'Delete Confirmation',
      message: <HierarchyDeleteWarningMessage warning={warning} />,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: async () => {
        try {
          const response = await kmsService.deleteHierarchyMaster(HIERARCHY_TABLE_KEYS[row.level], row.id);
          if (!isApiSuccess(response)) {
            showApiMessage(response, 'error', 'Delete failed', 'Failed to delete record.');
            return;
          }

          showApiMessage(response, 'success', 'Success', 'Record deleted successfully.');
          await loadHierarchyMasters();
          await loadHierarchyDocumentCounts();
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to delete record.'), 'Error');
        }
      },
    });
  };

  const openGeneralAddDialog = () => {
    const master = activeGeneralMaster;
    if (!master) return;

    setGeneralDialogSubmitted(false);
    setGeneralDialog(newGeneralDialog(master.tableKey, master.masterName, 'add'));
    setGeneralDialogVisible(true);
  };

  const openGeneralEditDialog = (item: KmsGeneralMasterItem) => {
    const master = activeGeneralMaster;
    if (!master) return;

    setGeneralDialogSubmitted(false);
    setGeneralDialog({
      mode: 'edit',
      tableKey: master.tableKey,
      masterName: master.masterName,
      itemId: item.id,
      name: item.name ?? '',
      keyName: item.keyName ?? '',
      controlType: item.controlType?.trim() === 'TAGS' ? 'TAGS' : 'DROPDOWN',
      isActive: item.isActive !== false,
      isMultiselect: item.controlType?.trim() === 'DROPDOWN' ? !!item.isMultiselect : false,
      isRequired: item.isRequired !== false,
    });
    setGeneralDialogVisible(true);
  };

  const saveGeneralDialog = async () => {
    setGeneralDialogSubmitted(true);
    if (!validateGeneralDialog(generalDialog, activeGeneralMaster, isMetadataKeysTab)) {
      toast.warn(
        generalDuplicateNameMessage ?? 'Please fill all mandatory fields.',
        'Validation',
      );
      return;
    }

    const dialog = generalDialog;
    const isDropdownControl = dialog.controlType.trim() === 'DROPDOWN';
    const payload = isMetadataKeysTab
      ? {
          tableKey: dialog.tableKey,
          keyName: dialog.keyName.trim(),
          controlType: dialog.controlType.trim(),
          isActive: dialog.isActive,
          isMultiselect: isDropdownControl ? dialog.isMultiselect : false,
          isRequired: dialog.isRequired,
        }
      : { tableKey: dialog.tableKey, name: dialog.name.trim() };

    setGeneralSaving(true);
    try {
      const response =
        dialog.mode === 'add'
          ? await kmsService.createGeneralMaster(payload)
          : await kmsService.updateGeneralMaster(dialog.itemId!, { ...payload, id: dialog.itemId });

      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Save failed', 'Failed to save record.');
        return;
      }

      showApiMessage(
        response,
        'success',
        'Success',
        dialog.mode === 'add' ? 'Record added successfully.' : 'Record updated successfully.',
      );
      closeGeneralDialog();
      await loadGeneralMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to save record.'), 'Error');
    } finally {
      setGeneralSaving(false);
    }
  };

  const deleteGeneralItem = (item: KmsGeneralMasterItem) => {
    const master = activeGeneralMaster;
    if (!master) return;

    confirmDialog({
      group: 'kms-masterdata-delete',
      header: 'Delete Confirmation',
      message: `Delete ${master.masterName} "${itemLabel(item)}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: async () => {
        try {
          const response = await kmsService.deleteGeneralMaster(master.tableKey, item.id);
          if (!isApiSuccess(response)) {
            showApiMessage(response, 'error', 'Delete failed', 'Failed to delete record.');
            return;
          }

          showApiMessage(response, 'success', 'Success', 'Record deleted successfully.');
          await loadGeneralMasters();
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to delete record.'), 'Error');
        }
      },
    });
  };

  const hierarchyActionsBody = (row: KmsHierarchyTableRow) => (
    <>
      <button type="button" className="icon-action edit" onClick={() => openHierarchyEditDialog(row)}>
        <i className="pi pi-pen-to-square" />
      </button>
      <button type="button" className="icon-action delete" onClick={() => deleteHierarchyRow(row)}>
        <i className="pi pi-trash" />
      </button>
    </>
  );

  const generalActionsBody = (row: KmsGeneralMasterItem) => (
    <>
      <button type="button" className="icon-action edit" onClick={() => openGeneralEditDialog(row)}>
        <i className="pi pi-pen-to-square" />
      </button>
      <button type="button" className="icon-action delete" onClick={() => deleteGeneralItem(row)}>
        <i className="pi pi-trash" />
      </button>
    </>
  );

  const generalData = activeGeneralMaster?.data ?? [];
  const displayedGeneralData = useMemo(
    () => filterMasterTableRows(generalData, tableSearch),
    [generalData, tableSearch],
  );

  useEffect(() => {
    setTableSearch('');
    setTableFirst(0);
  }, [activeTabKey, hierarchyLevel]);

  useEffect(() => {
    setTableFirst(0);
  }, [tableSearch, filterDisciplineId, filterSubCategoryId, filterComponentTypeId]);

  return (
    <div className="master-data-root">
      <ConfirmDialog group="kms-masterdata-delete" draggable={false} className="kms-delete-confirm" />

      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-database" />
            </div>
            <div className="page-header__text">
              <h1>KMS Masterdata</h1>
              <p>Manage hierarchy masters, general masters, and metadata keys.</p>
            </div>
          </header>

          <section className="masters-section panel">
            <div className="tab-header-row">
              <div className="tab-header-scroll">
                {MASTER_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`master-tab${activeTabKey === tab.key ? ' active' : ''}`}
                    onClick={() => setActiveTabKey(tab.key)}
                  >
                    {tab.title}
                  </button>
                ))}
              </div>
            </div>

            <input
              ref={masterImportInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden-file-input"
              onChange={onMasterFileSelected}
            />

            {activeTab?.kind === 'hierarchy' ? (
              <div className="tab-panel">
                <div className="tab-panel__toolbar">
                  <div className="toolbar-top-row">
                    <div className="level-picker-buttons">
                      {HIERARCHY_LEVELS.map((level) => (
                        <button
                          key={level.key}
                          type="button"
                          className={`level-btn${hierarchyLevel === level.key ? ' active' : ''}`}
                          onClick={() => selectHierarchyLevel(level.key)}
                        >
                          {level.label}
                        </button>
                      ))}
                    </div>

                    <div className="hierarchy-toolbar-actions">
                      <Button
                        className="toolbar-icon"
                        icon="pi pi-file-excel"
                        size="small"
                        severity="success"
                        aria-label="Export all"
                        tooltip="Export all"
                        tooltipOptions={{ position: 'top', appendTo: document.body }}
                        loading={hierarchyLoading}
                        disabled={hierarchyLoading || !disciplines.length}
                        onClick={exportHierarchyMasters}
                      />
                      <Button
                        className="toolbar-icon"
                        icon="pi pi-upload"
                        size="small"
                        severity="success"
                        aria-label="Import all"
                        tooltip="Import all"
                        tooltipOptions={{ position: 'top', appendTo: document.body }}
                        loading={hierarchyImporting}
                        disabled={hierarchyImporting}
                        onClick={() => hierarchyImportInputRef.current?.click()}
                      />
                      <input
                        ref={hierarchyImportInputRef}
                        type="file"
                        accept=".xlsx,.xls"
                        className="hidden-file-input"
                        onChange={onHierarchyFileSelected}
                      />
                    </div>
                  </div>

                  {hierarchyLevel !== 'discipline' ? (
                    <div className="filter-row-fields">
                      <div className="icon-field icon-field--filter">
                        <span className="icon-field__icon">
                          <i className="pi pi-sitemap" />
                        </span>
                        <Dropdown
                          value={filterDisciplineId}
                          options={disciplineOptions}
                          onChange={(e) => {
                            setFilterDisciplineId(e.value ?? null);
                            setFilterSubCategoryId(null);
                            setFilterComponentTypeId(null);
                          }}
                          optionLabel="label"
                          optionValue="value"
                          placeholder="All disciplines"
                          filter
                          showClear
                          appendTo={document.body}
                          className="filter-select w-full"
                        />
                      </div>

                      {hierarchyLevel === 'componentType' || hierarchyLevel === 'documentType' ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-share-alt" />
                          </span>
                          <Dropdown
                            value={filterSubCategoryId}
                            options={subCategoryOptions}
                            onChange={(e) => {
                              setFilterSubCategoryId(e.value ?? null);
                              setFilterComponentTypeId(null);
                            }}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All sub categories"
                            filter
                            showClear
                            disabled={filterDisciplineId == null}
                            appendTo={document.body}
                            className="filter-select w-full"
                          />
                        </div>
                      ) : null}

                      {hierarchyLevel === 'documentType' ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-cog" />
                          </span>
                          <Dropdown
                            value={filterComponentTypeId}
                            options={componentTypeOptions}
                            onChange={(e) => setFilterComponentTypeId(e.value ?? null)}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All component types"
                            filter
                            showClear
                            disabled={filterSubCategoryId == null}
                            appendTo={document.body}
                            className="filter-select w-full"
                          />
                        </div>
                      ) : null}

                      <Button
                        label="Clear filters"
                        icon="pi pi-filter-slash"
                        size="small"
                        severity="secondary"
                        outlined
                        onClick={clearFilters}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="master-table-block">
                  <div className="panel-header">
                    <div className="panel-title">
                      <h2>{currentLevelLabel}</h2>
                      <span className="search-box">
                        <i className="pi pi-search" />
                        <input
                          type="text"
                          placeholder="Search..."
                          value={tableSearch}
                          onChange={(event) => setTableSearch(event.target.value)}
                        />
                      </span>
                    </div>
                    <div className="panel-header__actions">
                      <Button
                        label="Add"
                        icon="pi pi-plus"
                        size="small"
                        severity="secondary"
                        onClick={openHierarchyAddDialog}
                      />
                    </div>
                  </div>

                  <div className="panel-table-wrap">
                    <DataTable
                      value={displayedHierarchyRows}
                      loading={hierarchyLoading}
                      className="compact-table master-data-table"
                      dataKey="id"
                      paginator
                      first={tableFirst}
                      rows={tableRows}
                      rowsPerPageOptions={KMS_MASTER_TABLE_ROWS_OPTIONS}
                      paginatorTemplate={KMS_MASTER_TABLE_PAGINATOR_TEMPLATE}
                      currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                      onPage={(event) => {
                        setTableFirst(event.first ?? 0);
                        setTableRows(event.rows ?? KMS_MASTER_TABLE_ROWS);
                      }}
                      scrollable
                      //scrollHeight="flex"
                      showGridlines
                      emptyMessage="No records found."
                    >
                      <Column
                        header="#"
                        headerClassName="col-index"
                        bodyClassName="col-index"
                        body={(_, options) => (options.rowIndex ?? 0) + 1}
                      />
                      <Column field="name" header="Name" headerClassName="col-name" bodyClassName="name-cell" />
                      {hierarchyLevel !== 'discipline' ? (
                        <Column
                          field="pathLabel"
                          header="Parent Path"
                          headerClassName="col-path"
                          bodyClassName="path-cell"
                        />
                      ) : null}
                      <Column
                        header="Actions"
                        headerClassName="col-actions"
                        bodyClassName="actions"
                        body={hierarchyActionsBody}
                      />
                    </DataTable>
                  </div>

                  <p className="table-note">
                    {displayedHierarchyRows.length === hierarchyRows.length
                      ? `${hierarchyRows.length} entries`
                      : `${displayedHierarchyRows.length} of ${hierarchyRows.length} entries match search`}
                  </p>
                </div>
              </div>
            ) : null}

            {activeTab?.kind === 'general' ? (
              <div className="tab-panel">
                <div className="master-table-block">
                  <div className="panel-header">
                    <div className="panel-title">
                      <h2>{activeTab.title}</h2>
                      <span className="search-box">
                        <i className="pi pi-search" />
                        <input
                          type="text"
                          placeholder="Search..."
                          value={tableSearch}
                          onChange={(event) => setTableSearch(event.target.value)}
                        />
                      </span>
                    </div>
                    <div className="panel-header__actions">
                      <Button
                        className="toolbar-icon"
                        icon="pi pi-file-excel"
                        severity="secondary"
                        outlined
                        size="small"
                        aria-label="Export"
                        tooltip="Export"
                        tooltipOptions={{ position: 'top', appendTo: document.body }}
                        disabled={!activeGeneralMaster}
                        onClick={exportCurrentMasterTable}
                      />
                      <Button
                        className="toolbar-icon"
                        icon="pi pi-upload"
                        severity="secondary"
                        outlined
                        size="small"
                        aria-label="Import"
                        tooltip="Import"
                        tooltipOptions={{ position: 'top', appendTo: document.body }}
                        loading={masterImporting}
                        disabled={!activeGeneralMaster || masterImporting}
                        onClick={() => masterImportInputRef.current?.click()}
                      />
                      <Button
                        label="Add"
                        icon="pi pi-plus"
                        severity="secondary"
                        outlined
                        size="small"
                        disabled={!activeGeneralMaster}
                        onClick={openGeneralAddDialog}
                      />
                    </div>
                  </div>

                  <div className="panel-table-wrap">
                    <DataTable
                      value={displayedGeneralData}
                      loading={generalLoading}
                      className="compact-table master-data-table"
                      dataKey="id"
                      paginator
                      first={tableFirst}
                      rows={tableRows}
                      rowsPerPageOptions={KMS_MASTER_TABLE_ROWS_OPTIONS}
                      paginatorTemplate={KMS_MASTER_TABLE_PAGINATOR_TEMPLATE}
                      currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                      onPage={(event) => {
                        setTableFirst(event.first ?? 0);
                        setTableRows(event.rows ?? KMS_MASTER_TABLE_ROWS);
                      }}
                      scrollable
                      //scrollHeight="flex"
                      showGridlines
                      emptyMessage="No records found."
                    >
                      <Column
                        header="#"
                        headerClassName="col-index"
                        bodyClassName="col-index"
                        body={(_, options) => (options.rowIndex ?? 0) + 1}
                      />
                      {isMetadataKeysTab ? (
                        <Column
                          field="keyName"
                          header="Key Name"
                          headerClassName="col-key-name"
                          bodyClassName="name-cell"
                        />
                      ) : (
                        <Column
                          header="Name"
                          headerClassName="col-name"
                          bodyClassName="name-cell"
                          body={(row: KmsGeneralMasterItem) => itemLabel(row)}
                        />
                      )}
                      <Column
                        header="Actions"
                        headerClassName="col-actions"
                        bodyClassName="actions"
                        body={generalActionsBody}
                      />
                    </DataTable>
                  </div>

                  <p className="table-note">
                    {displayedGeneralData.length === generalData.length
                      ? `${generalData.length} entries`
                      : `${displayedGeneralData.length} of ${generalData.length} entries match search`}
                  </p>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </section>

      <Dialog
        header={`${hierarchyDialog.mode === 'add' ? 'Add' : 'Edit'} ${hierarchyDialog.levelLabel}`}
        visible={hierarchyDialogVisible}
        onHide={closeHierarchyDialog}
        modal
        draggable={false}
        focusOnShow={false}
        style={{ width: '34rem' }}
        contentStyle={{ overflow: 'visible' }}
        className="master-dialog"
        footer={
          <div>
            <Button label="Cancel" severity="secondary" outlined disabled={hierarchySaving} onClick={closeHierarchyDialog} />
            <Button label="Save" severity="success" loading={hierarchySaving} onClick={saveHierarchyDialog} />
          </div>
        }
      >
        <div className="dialog-form">
          {needsDiscipline(hierarchyDialog.level) ? (
            <div className="field">
              <label>
                Discipline <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  hierarchyDialogSubmitted && hierarchyDialog.disciplineId == null ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-sitemap" />
                </span>
                <Dropdown
                  value={hierarchyDialog.disciplineId}
                  options={disciplineOptions}
                  onChange={(e) => onDialogDisciplineChange(e.value ?? null)}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select discipline"
                  filter
                  appendTo={document.body}
                  className="w-full"
                />
              </div>
              {hierarchyDialogSubmitted && hierarchyDialog.disciplineId == null ? (
                <small className="field-error">Discipline is required.</small>
              ) : null}
            </div>
          ) : null}

          {needsSubCategory(hierarchyDialog.level) ? (
            <div className="field">
              <label>
                Sub Category <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  hierarchyDialogSubmitted && hierarchyDialog.subCategoryId == null ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-share-alt" />
                </span>
                <Dropdown
                  value={hierarchyDialog.subCategoryId}
                  options={dialogSubCategoryOptions}
                  onChange={(e) => onDialogSubCategoryChange(e.value ?? null)}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select sub category"
                  filter
                  disabled={hierarchyDialog.disciplineId == null}
                  appendTo={document.body}
                  className="w-full"
                />
              </div>
              {hierarchyDialogSubmitted && hierarchyDialog.subCategoryId == null ? (
                <small className="field-error">Sub category is required.</small>
              ) : null}
            </div>
          ) : null}

          {needsComponentType(hierarchyDialog.level) ? (
            <div className="field">
              <label>
                Component Type <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  hierarchyDialogSubmitted && hierarchyDialog.componentTypeId == null ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-cog" />
                </span>
                <Dropdown
                  value={hierarchyDialog.componentTypeId}
                  options={dialogComponentTypeOptions}
                  onChange={(e) => onDialogComponentTypeChange(e.value ?? null)}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select component type"
                  filter
                  disabled={hierarchyDialog.subCategoryId == null}
                  appendTo={document.body}
                  className="w-full"
                />
              </div>
              {hierarchyDialogSubmitted && hierarchyDialog.componentTypeId == null ? (
                <small className="field-error">Component type is required.</small>
              ) : null}
            </div>
          ) : null}

          <div className="field">
            <label>
              Name <span className="required">*</span>
            </label>

            {hierarchyDialog.mode === 'edit' ? (
              <div
                className={`icon-field${
                  hierarchyDialogSubmitted && !hierarchyDialog.name.trim() ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-pencil" />
                </span>
                <InputText
                  value={hierarchyDialog.name}
                  onChange={(e) => setHierarchyDialog((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter name"
                />
              </div>
            ) : (
              <>
                {canLinkExistingHierarchyName ? (
                  <div className="name-mode-buttons">
                    <button
                      type="button"
                      className={`name-mode-btn${hierarchyDialog.nameMode === 'existing' ? ' active' : ''}`}
                      onClick={() => setHierarchyNameMode('existing')}
                    >
                      Link existing
                    </button>
                    <button
                      type="button"
                      className={`name-mode-btn${hierarchyDialog.nameMode === 'new' ? ' active' : ''}`}
                      onClick={() => setHierarchyNameMode('new')}
                    >
                      Create new
                    </button>
                  </div>
                ) : null}

                {hierarchyDialog.nameMode === 'existing' ? (
                  <>
                    <div
                      className={`icon-field${
                        hierarchyDialogSubmitted && !hierarchyDialog.name.trim() ? ' icon-field--invalid' : ''
                      }`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-link" />
                      </span>
                      <Dropdown
                        value={hierarchyDialog.name}
                        options={hierarchyNameOptions}
                        onChange={(e) => setHierarchyDialog((prev) => ({ ...prev, name: e.value ?? '' }))}
                        placeholder="Select existing name"
                        filter
                        appendTo={document.body}
                        className="w-full"
                      />
                    </div>
                    <small className="field-hint">
                      Reuse an existing {hierarchyDialog.levelLabel.toLowerCase()} under this parent.
                    </small>
                  </>
                ) : (
                  <div
                    className={`icon-field${
                      hierarchyDialogSubmitted && !hierarchyDialog.name.trim() ? ' icon-field--invalid' : ''
                    }`}
                  >
                    <span className="icon-field__icon">
                      <i className="pi pi-pencil" />
                    </span>
                    <InputText
                      ref={(input) => input?.focus()}
                      value={hierarchyDialog.name}
                      onChange={(e) => setHierarchyDialog((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="Enter new name"
                    />
                  </div>
                )}
              </>
            )}

            {hierarchyDialogSubmitted && !hierarchyDialog.name.trim() ? (
              <small className="field-error">Name is required.</small>
            ) : null}
            {hierarchyDuplicateNameMessage ? (
              <small className="field-error">{hierarchyDuplicateNameMessage}</small>
            ) : null}
          </div>
        </div>
      </Dialog>

      <Dialog
        header={`${generalDialog.mode === 'add' ? 'Add' : 'Edit'} ${generalDialog.masterName}`}
        visible={generalDialogVisible}
        onHide={closeGeneralDialog}
        modal
        draggable={false}
        focusOnShow={false}
        style={{ width: '34rem' }}
        contentStyle={{ overflow: 'visible' }}
        className="master-dialog"
        footer={
          <div>
            <Button label="Cancel" severity="secondary" outlined disabled={generalSaving} onClick={closeGeneralDialog} />
            <Button label="Save" severity="success" loading={generalSaving} onClick={saveGeneralDialog} />
          </div>
        }
      >
        <div className="dialog-form">
          {isMetadataKeysTab ? (
            <>
            <div className="field">
              <label>
                Key Name <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  generalDialogSubmitted && !generalDialog.keyName.trim() ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-key" />
                </span>
                <InputText
                  ref={generalDialog.mode === 'add' ? (input) => input?.focus() : undefined}
                  value={generalDialog.keyName}
                  onChange={(e) => setGeneralDialog((prev) => ({ ...prev, keyName: e.target.value }))}
                  placeholder="Enter key name"
                />
              </div>
              {generalDialogSubmitted && !generalDialog.keyName.trim() ? (
                <small className="field-error">Key name is required.</small>
              ) : null}
            </div>
            <div className="field">
              <label>
                Control Type <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  generalDialogSubmitted && !generalDialog.controlType.trim() ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-list" />
                </span>
                <Dropdown
                  value={generalDialog.controlType}
                  options={METADATA_CONTROL_TYPE_OPTIONS}
                  onChange={(e) =>
                    setGeneralDialog((prev) => ({
                      ...prev,
                      controlType: e.value ?? '',
                      isMultiselect: e.value === 'DROPDOWN' ? prev.isMultiselect : false,
                    }))
                  }
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select control type"
                  appendTo={document.body}
                  className="w-full"
                />
              </div>
              {generalDialogSubmitted && !generalDialog.controlType.trim() ? (
                <small className="field-error">Control type is required.</small>
              ) : null}
            </div>
            {generalDialog.controlType === 'DROPDOWN' ? (
              <div className="field field--checkbox">
                <Checkbox
                  inputId="metadata-multiselect"
                  checked={generalDialog.isMultiselect}
                  onChange={(event) =>
                    setGeneralDialog((prev) => ({ ...prev, isMultiselect: !!event.checked }))
                  }
                />
                <label htmlFor="metadata-multiselect">Allow multiselect</label>
              </div>
            ) : null}
            <div className="field field--checkbox">
              <Checkbox
                inputId="metadata-required"
                checked={generalDialog.isRequired}
                onChange={(event) =>
                  setGeneralDialog((prev) => ({ ...prev, isRequired: !!event.checked }))
                }
              />
              <label htmlFor="metadata-required">Required</label>
            </div>
            <div className="field field--checkbox">
              <Checkbox
                inputId="metadata-active"
                checked={generalDialog.isActive}
                onChange={(event) =>
                  setGeneralDialog((prev) => ({ ...prev, isActive: !!event.checked }))
                }
              />
              <label htmlFor="metadata-active">Active</label>
            </div>
            </>
          ) : (
            <div className="field">
              <label>
                Name <span className="required">*</span>
              </label>
              <div
                className={`icon-field${
                  generalDialogSubmitted && !generalDialog.name.trim() ? ' icon-field--invalid' : ''
                }`}
              >
                <span className="icon-field__icon">
                  <i className="pi pi-pencil" />
                </span>
                <InputText
                  ref={generalDialog.mode === 'add' ? (input) => input?.focus() : undefined}
                  value={generalDialog.name}
                  onChange={(e) => setGeneralDialog((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter name"
                />
              </div>
              {generalDialogSubmitted && !generalDialog.name.trim() ? (
                <small className="field-error">Name is required.</small>
              ) : null}
              {generalDuplicateNameMessage ? (
                <small className="field-error">{generalDuplicateNameMessage}</small>
              ) : null}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}
