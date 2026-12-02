import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MmsMasterExcelActions } from '@/components/mms/MmsMasterExcelActions';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { MultiSelect, type MultiSelectChangeEvent } from 'primereact/multiselect';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsMasterdataService } from '@/services/mmsMasterdataService';
import type {
  MmsDeleteWarning,
  MmsFacility,
  MmsGlobalDialogContext,
  MmsGlobalMaster,
  MmsGlobalMasterItem,
  MmsHierarchyDialogContext,
  MmsHierarchyLevelKey,
  MmsHierarchyTableRow,
  MmsMasterInfo,
  MmsProjectHierarchy,
} from '@/types/mms.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  describeMmsImport,
  downloadMmsGeneralExport,
  downloadMmsGeneralTemplate,
  downloadMmsHierarchyExport,
  downloadMmsHierarchyTemplate,
} from '@/utils/mms/mmsMasterExcel';
import {
  activeStatusLabel,
  buildEquipmentOptions,
  buildFacilityDisciplineOptions,
  buildFacilityOptions,
  buildDisciplineEquipmentOptions,
  buildDisciplineSubsystemOptions,
  buildGlobalDeleteWarning,
  buildGlobalMasterOptions,
  buildHierarchyDeleteWarning,
  buildSubsystemOptions,
  countProjectSubsystemsPropagated,
  findGlobalMaster,
  getAvailableHierarchyNames,
  getDefaultHierarchyNameMode,
  getHierarchyDuplicateNameMessage,
  getHierarchyMasterLabel,
  getMappedChecklistIds,
  isChecklistGlobalMaster,
  buildChecklistInputTypeOptions,
  filterMasterTableRows,
  MMS_CHECKLIST_MASTER_KEY,
  MMS_DEFAULT_NAV_KEY,
  MMS_DISCIPLINE_TABLE_KEY,
  MMS_HIERARCHY_LEVELS,
  MMS_HIERARCHY_TABLE_KEYS,
  MMS_NAV_PATH_NOTES,
  MMS_GLOBAL_NAV_GROUPS,
  MMS_MASTER_TABLE_PAGINATOR_TEMPLATE,
  MMS_MASTER_TABLE_ROWS,
  MMS_MASTER_TABLE_ROWS_OPTIONS,
  findMmsNavItem,
  needsDiscipline,
  needsEquipment,
  needsFacility,
  needsSubsystem,
  newGlobalDialog,
  newHierarchyDialog,
  refreshHierarchyRows,
  refreshHierarchyDialogAfterParentChange,
  resolveChecklistMappingChanges,
  supportsLinkExistingHierarchyName,
  validateGlobalDialog,
  validateHierarchyDialog,
} from '@/utils/mms/masterdataUtils';
import './GlobalMasters.scss';

function MmsDeleteWarningMessage({ warning }: { warning: MmsDeleteWarning }) {
  return (
    <div className="delete-warning">
      <p className="delete-warning__lead">
        Delete <span className="delete-warning__type">{warning.levelLabel}</span>{' '}
        <span className="delete-warning__name">&quot;{warning.name}&quot;</span>?
      </p>

      {warning.hasLinkedRecords ? (
        <>
          <p className="delete-warning__impact-title">Linked records</p>
          <div className="delete-warning__impacts">
            {warning.impacts.map((impact) => (
              <span key={impact.label} className="delete-warning__impact">
                {impact.count > 0 ? (
                  <>
                    <strong>{impact.count}</strong> {impact.label}
                  </>
                ) : (
                  impact.label
                )}
              </span>
            ))}
          </div>
          <p className="delete-warning__note">This will remove all related linked records.</p>
        </>
      ) : (
        <p className="delete-warning__note">No linked records are under this item.</p>
      )}

      <p className="delete-warning__note">
        <span className="delete-warning__danger">This cannot be undone.</span>
      </p>
    </div>
  );
}

function DialogIconField({
  icon,
  invalid = false,
  textarea = false,
  children,
}: {
  icon: string;
  invalid?: boolean;
  textarea?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`icon-field${textarea ? ' icon-field--textarea' : ''}${invalid ? ' icon-field--invalid' : ''}`}
    >
      <span className="icon-field__icon">
        <i className={icon} />
      </span>
      {children}
    </div>
  );
}

export default function GlobalMasters() {
  const toast = useAppToast();
  const navGroups = MMS_GLOBAL_NAV_GROUPS;
  const navItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);
  const defaultNavKey = MMS_DEFAULT_NAV_KEY;

  const [activeNavKey, setActiveNavKey] = useState(defaultNavKey);
  const [hierarchyLevel, setHierarchyLevel] = useState<MmsHierarchyLevelKey>('facility');
  const [activeGlobalTableKey, setActiveGlobalTableKey] = useState(MMS_DISCIPLINE_TABLE_KEY);

  const [hierarchyLoading, setHierarchyLoading] = useState(true);
  const [globalLoading, setGlobalLoading] = useState(true);
  const [importing, setImporting] = useState(false);

  const [hierarchyMasters, setHierarchyMasters] = useState<MmsMasterInfo[]>([]);
  const [facilities, setFacilities] = useState<MmsFacility[]>([]);
  const [globalMasters, setGlobalMasters] = useState<MmsGlobalMaster[]>([]);
  const [projects, setProjects] = useState<MmsProjectHierarchy[]>([]);

  const [filterFacilityId, setFilterFacilityId] = useState<number | null>(null);
  const [filterEquipmentId, setFilterEquipmentId] = useState<number | null>(null);
  const [filterSubsystemId, setFilterSubsystemId] = useState<number | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(MMS_MASTER_TABLE_ROWS);


  const [hierarchyDialogVisible, setHierarchyDialogVisible] = useState(false);
  const [hierarchyDialogSubmitted, setHierarchyDialogSubmitted] = useState(false);
  const [hierarchySaving, setHierarchySaving] = useState(false);
  const [hierarchyDialog, setHierarchyDialog] = useState<MmsHierarchyDialogContext>(
    newHierarchyDialog('add', 'facility'),
  );

  const [globalDialogVisible, setGlobalDialogVisible] = useState(false);
  const [globalDialogSubmitted, setGlobalDialogSubmitted] = useState(false);
  const [globalSaving, setGlobalSaving] = useState(false);
  const [globalDialog, setGlobalDialog] = useState<MmsGlobalDialogContext>(
    newGlobalDialog(MMS_DISCIPLINE_TABLE_KEY, 'Disciplines'),
  );


  const activeNavItem = useMemo(
    () => navItems.find((item) => item.key === activeNavKey) ?? navItems[0],
    [activeNavKey, navItems],
  );

  const activeNavPathNote = activeNavItem ? MMS_NAV_PATH_NOTES[activeNavItem.key] ?? '' : '';

  const activeGlobalMaster = useMemo(
    () => findGlobalMaster(globalMasters, activeGlobalTableKey),
    [activeGlobalTableKey, globalMasters],
  );

  const hierarchyRows = useMemo(
    () =>
      refreshHierarchyRows(
        facilities,
        hierarchyLevel,
        filterFacilityId,
        filterEquipmentId,
        filterSubsystemId,
      ),
    [facilities, filterEquipmentId, filterFacilityId, filterSubsystemId, hierarchyLevel],
  );

  const displayedHierarchyRows = useMemo(
    () => filterMasterTableRows(hierarchyRows, tableSearch),
    [hierarchyRows, tableSearch],
  );


  const facilityOptions = useMemo(() => buildFacilityOptions(facilities), [facilities]);
  const equipmentOptions = useMemo(
    () => buildEquipmentOptions(facilities, filterFacilityId),
    [facilities, filterFacilityId],
  );
  const subsystemOptions = useMemo(
    () => buildSubsystemOptions(facilities, filterFacilityId, filterEquipmentId),
    [facilities, filterEquipmentId, filterFacilityId],
  );

  const dialogEquipmentOptions = useMemo(
    () => buildEquipmentOptions(facilities, hierarchyDialog.facilityId),
    [facilities, hierarchyDialog.facilityId],
  );

  const dialogSubsystemOptions = useMemo(
    () => buildSubsystemOptions(facilities, hierarchyDialog.facilityId, hierarchyDialog.equipmentId),
    [facilities, hierarchyDialog.equipmentId, hierarchyDialog.facilityId],
  );

  const checklistMasterDisciplineOptions = useMemo(
    () => buildFacilityDisciplineOptions(facilities, hierarchyDialog.facilityId),
    [facilities, hierarchyDialog.facilityId],
  );

  const checklistMasterEquipmentOptions = useMemo(
    () =>
      buildDisciplineEquipmentOptions(
        facilities,
        hierarchyDialog.facilityId,
        hierarchyDialog.disciplineId,
      ),
    [facilities, hierarchyDialog.disciplineId, hierarchyDialog.facilityId],
  );

  const checklistMasterSubsystemOptions = useMemo(
    () =>
      buildDisciplineSubsystemOptions(
        facilities,
        hierarchyDialog.facilityId,
        hierarchyDialog.equipmentId,
        hierarchyDialog.disciplineId,
      ),
    [facilities, hierarchyDialog.disciplineId, hierarchyDialog.equipmentId, hierarchyDialog.facilityId],
  );

  const isChecklistMappingAdd =
    hierarchyDialog.mode === 'add' && hierarchyDialog.level === 'checklist';

  const checklistSubsystemOptions = isChecklistMappingAdd
    ? checklistMasterSubsystemOptions
    : dialogSubsystemOptions;

  const disciplineOptions = useMemo(
    () => buildGlobalMasterOptions(findGlobalMaster(globalMasters, MMS_DISCIPLINE_TABLE_KEY)?.data ?? []),
    [globalMasters],
  );

  const checklistOptions = useMemo(
    () => buildGlobalMasterOptions(findGlobalMaster(globalMasters, MMS_CHECKLIST_MASTER_KEY)?.data ?? []),
    [globalMasters],
  );

  const hierarchyNameOptions = useMemo(
    () => getAvailableHierarchyNames(facilities, hierarchyDialog),
    [facilities, hierarchyDialog],
  );

  const showHierarchyNameModeToggle =
    hierarchyDialog.mode === 'add' && supportsLinkExistingHierarchyName(hierarchyDialog.level);

  const hierarchyDuplicateNameMessage = useMemo(
    () => getHierarchyDuplicateNameMessage(facilities, hierarchyDialog),
    [facilities, hierarchyDialog],
  );




  const currentHierarchyLabel = useMemo(
    () =>
      getHierarchyMasterLabel(
        hierarchyMasters,
        MMS_HIERARCHY_TABLE_KEYS[hierarchyLevel],
        MMS_HIERARCHY_LEVELS.find((level) => level.key === hierarchyLevel)?.label ?? 'Facility',
      ),
    [hierarchyLevel, hierarchyMasters],
  );


  const globalData = activeGlobalMaster?.data ?? [];
  const displayedGlobalData = useMemo(
    () => filterMasterTableRows(globalData, tableSearch),
    [globalData, tableSearch],
  );

  const loadHierarchyMasters = useCallback(async () => {
    setHierarchyLoading(true);
    try {
      const response = await mmsMasterdataService.getHierarchyMasters();
      setHierarchyMasters(response.masters ?? []);
      setFacilities(response.facilities ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load hierarchy masters.'), 'Load failed');
      setHierarchyMasters([]);
      setFacilities([]);
    } finally {
      setHierarchyLoading(false);
    }
  }, [toast]);

  const loadGlobalMasters = useCallback(async () => {
    setGlobalLoading(true);
    try {
      const response = await mmsMasterdataService.getGlobalMasters();
      setGlobalMasters(response.masters ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load global masters.'), 'Load failed');
      setGlobalMasters([]);
    } finally {
      setGlobalLoading(false);
    }
  }, [toast]);

  const loadProjectMasters = useCallback(async () => {
    try {
      const response = await mmsMasterdataService.getProjectMasters();
      setProjects(response.projects ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load project masters.'), 'Load failed');
      setProjects([]);
    }
  }, [toast]);

  const showImportResult = (response: Awaited<ReturnType<typeof mmsMasterdataService.importHierarchyTypes>>) => {
    const result = describeMmsImport(response);
    if (result.failed > 0) toast.warn(result.message, 'Import finished');
    else toast.success(result.message, 'Import finished');
  };

  const uploadHierarchyFile = async (file: File) => {
    setImporting(true);
    try {
      const response = await mmsMasterdataService.importHierarchyTypes(file);
      if (!isApiSuccess(response)) {
        toast.error(getApiMessage(response, 'Hierarchy import failed.'), 'Import failed');
        return;
      }
      showImportResult(response);
      await loadHierarchyMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Hierarchy import failed.'), 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const uploadGeneralFile = async (file: File) => {
    if (!activeGlobalTableKey) return;
    setImporting(true);
    try {
      const response = await mmsMasterdataService.importGeneralMaster(activeGlobalTableKey, file);
      if (!isApiSuccess(response)) {
        toast.error(getApiMessage(response, 'Master import failed.'), 'Import failed');
        return;
      }
      showImportResult(response);
      await loadGlobalMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Master import failed.'), 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    void Promise.all([loadHierarchyMasters(), loadGlobalMasters(), loadProjectMasters()]);
  }, [loadGlobalMasters, loadHierarchyMasters, loadProjectMasters]);

  useEffect(() => {
    if (globalMasters.length && !globalMasters.some((master) => master.tableKey === activeGlobalTableKey)) {
      setActiveGlobalTableKey(globalMasters[0].tableKey);
    }
  }, [activeGlobalTableKey, globalMasters]);

  useEffect(() => {
    setTableFirst(0);
  }, [
    tableSearch,
    filterFacilityId,
    filterEquipmentId,
    filterSubsystemId,
    hierarchyLevel,
    activeGlobalTableKey,
  ]);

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

  const selectNavItem = useCallback((navKey: string) => {
    const item = findMmsNavItem(navKey);
    if (!item) {
      return;
    }

    setActiveNavKey(navKey);
    setTableSearch('');
    setTableFirst(0);

    if (item.viewKind === 'hierarchy' && item.hierarchyLevel) {
      const level = item.hierarchyLevel;
      setHierarchyLevel(level);
      if (level === 'facility') {
        setFilterFacilityId(null);
        setFilterEquipmentId(null);
        setFilterSubsystemId(null);
      } else if (level === 'equipment') {
        setFilterEquipmentId(null);
        setFilterSubsystemId(null);
      } else if (level === 'subsystem') {
        setFilterSubsystemId(null);
      }
    } else if (item.viewKind === 'globalMaster' && item.globalTableKey) {
      setActiveGlobalTableKey(item.globalTableKey);
    }
  }, []);

  const clearHierarchyFilters = () => {
    setFilterFacilityId(null);
    setFilterEquipmentId(null);
    setFilterSubsystemId(null);
    setTableSearch('');
    setTableFirst(0);
  };


  const openHierarchyAddDialog = () => {
    setHierarchyDialogSubmitted(false);
    const dialog = {
      ...newHierarchyDialog('add', hierarchyLevel),
      facilityId: filterFacilityId,
      equipmentId: filterEquipmentId,
      subsystemId: filterSubsystemId,
    };
    dialog.nameMode = getDefaultHierarchyNameMode(facilities, dialog);
    if (dialog.level === 'checklist' && dialog.subsystemId != null) {
      dialog.checklistIds = getMappedChecklistIds(facilities, dialog.subsystemId);
    }
    setHierarchyDialog(dialog);
    setHierarchyDialogVisible(true);
  };

  const openHierarchyEditDialog = (row: MmsHierarchyTableRow) => {
    setHierarchyDialogSubmitted(false);
    setHierarchyDialog({
      mode: 'edit',
      level: row.level,
      levelLabel: row.levelLabel,
      itemId: row.id,
      tableKey: MMS_HIERARCHY_TABLE_KEYS[row.level],
      nameMode: 'existing',
      name: row.name,
      description: row.description ?? '',
      isActive: row.isActive ?? true,
      facilityId: row.facilityId ?? null,
      equipmentId: row.equipmentId ?? null,
      subsystemId: row.subsystemId ?? null,
      disciplineId: row.disciplineId ?? null,
      checklistId: row.checklistId ?? null,
      checklistIds: [],
      checklistScope: 'master',
      projectId: null,
      projectFacilityId: null,
      projectEquipmentId: null,
      sequenceNo: row.sequenceNo ?? 1,
      isMandatory: row.isMandatory ?? true,
    });
    setHierarchyDialogVisible(true);
  };

  const setHierarchyNameMode = (mode: 'existing' | 'new') => {
    setHierarchyDialog((prev) => ({ ...prev, nameMode: mode, name: '' }));
  };

  const saveHierarchyDialog = async () => {
    setHierarchyDialogSubmitted(true);
    if (!validateHierarchyDialog(facilities, hierarchyDialog)) {
      toast.warn(hierarchyDuplicateNameMessage ?? 'Please fill all mandatory fields.', 'Validation');
      return;
    }

    const dialog = hierarchyDialog;
    const isChecklistAdd = dialog.level === 'checklist' && dialog.mode === 'add';
    const payload = {
      tableKey: dialog.tableKey,
      name: dialog.level === 'checklist' ? dialog.name.trim() || 'Checklist Mapping' : dialog.name.trim(),
      description: dialog.description.trim() || undefined,
      isActive: dialog.isActive,
      facilityId: dialog.facilityId,
      equipmentId: dialog.equipmentId,
      disciplineId: dialog.disciplineId,
      subsystemId: dialog.subsystemId,
      ...(isChecklistAdd
        ? { checklistIds: dialog.checklistIds }
        : { checklistId: dialog.checklistId }),
      sequenceNo: dialog.sequenceNo,
      isMandatory: dialog.isMandatory,
    };

    setHierarchySaving(true);
    try {
      if (isChecklistAdd) {
        const { toAdd, toRemove } = resolveChecklistMappingChanges(
          facilities,
          dialog.subsystemId,
          dialog.checklistIds,
        );

        if (toAdd.length === 0 && toRemove.length === 0) {
          toast.warn('No checklist mapping changes to save.', 'No changes');
          return;
        }

        for (const mapping of toRemove) {
          const deleteResponse = await mmsMasterdataService.deleteHierarchyMaster(
            MMS_HIERARCHY_TABLE_KEYS.checklist,
            mapping.id,
          );
          if (!isApiSuccess(deleteResponse)) {
            showApiMessage(deleteResponse, 'error', 'Save failed', 'Failed to remove checklist mapping.');
            return;
          }
        }

        if (toAdd.length > 0) {
          const addResponse = await mmsMasterdataService.saveHierarchyMaster({
            ...payload,
            checklistIds: toAdd,
          });
          if (!isApiSuccess(addResponse)) {
            showApiMessage(addResponse, 'error', 'Save failed', 'Failed to add checklist mapping.');
            return;
          }
        }

        const summaryParts: string[] = [];
        if (toAdd.length > 0) {
          summaryParts.push(`${toAdd.length} added`);
        }
        if (toRemove.length > 0) {
          summaryParts.push(`${toRemove.length} removed`);
        }

        toast.success(`Checklist mapping updated (${summaryParts.join(', ')}).`, 'Success');
        setHierarchyDialogVisible(false);
        await loadHierarchyMasters();
        return;
      }

      const response =
        dialog.mode === 'add'
          ? await mmsMasterdataService.saveHierarchyMaster(payload)
          : await mmsMasterdataService.updateHierarchyMaster(dialog.itemId!, {
              ...payload,
              id: dialog.itemId ?? undefined,
            });

      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Save failed', 'Failed to save record.');
        return;
      }

      let successMessage =
        dialog.mode === 'add' ? 'Record added successfully.' : 'Record updated successfully.';

      if (dialog.level === 'subsystem') {
        const propagated = countProjectSubsystemsPropagated(response.data);
        if (propagated != null && propagated > 0) {
          successMessage =
            dialog.mode === 'add'
              ? `Subsystem saved. Inherited to ${propagated} existing equipment instance(s).`
              : `Subsystem updated. Inherited to ${propagated} existing equipment instance(s).`;
        }
      }

      if (dialog.level === 'equipment' && dialog.mode === 'edit') {
        const propagated = countProjectSubsystemsPropagated(response.data);
        if (propagated != null && propagated > 0) {
          successMessage = `Equipment type updated. Inherited subsystems added to ${propagated} existing instance(s).`;
        }
      }

      showApiMessage(response, 'success', 'Success', successMessage);
      setHierarchyDialogVisible(false);
      await loadHierarchyMasters();
      if (dialog.level === 'subsystem' || dialog.level === 'equipment') {
        await loadProjectMasters();
      }
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to save record.'), 'Error');
    } finally {
      setHierarchySaving(false);
    }
  };

  const deleteHierarchyRow = (row: MmsHierarchyTableRow) => {
    const warning = buildHierarchyDeleteWarning(facilities, projects, row);

    confirmDialog({
      group: 'mms-masterdata-delete',
      header: 'Delete Confirmation',
      message: <MmsDeleteWarningMessage warning={warning} />,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: async () => {
        try {
          const response = await mmsMasterdataService.deleteHierarchyMaster(
            MMS_HIERARCHY_TABLE_KEYS[row.level],
            row.id,
          );
          if (!isApiSuccess(response)) {
            showApiMessage(response, 'error', 'Delete failed', 'Failed to delete record.');
            return;
          }

          showApiMessage(response, 'success', 'Success', 'Record deleted successfully.');
          await loadHierarchyMasters();
          await loadProjectMasters();
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to delete record.'), 'Error');
        }
      },
    });
  };

  const openGlobalAddDialog = () => {
    const master = activeGlobalMaster;
    if (!master) return;

    setGlobalDialogSubmitted(false);
    setGlobalDialog(newGlobalDialog(master.tableKey, master.masterName, 'add'));
    setGlobalDialogVisible(true);
  };

  const openGlobalEditDialog = (item: MmsGlobalMasterItem) => {
    const master = activeGlobalMaster;
    if (!master) return;

    setGlobalDialogSubmitted(false);
    setGlobalDialog({
      mode: 'edit',
      tableKey: master.tableKey,
      masterName: master.masterName,
      itemId: item.id,
      name: item.name,
      description: item.description ?? '',
      whatToCheck: item.whatToCheck ?? '',
      howToCheck: item.howToCheck ?? '',
      isActive: item.isActive,
      inputRequired: item.inputRequired ?? false,
      isMandatory: item.isMandatory ?? false,
      inputType: item.inputType ?? null,
    });
    setGlobalDialogVisible(true);
  };

  const saveGlobalDialog = async () => {
    setGlobalDialogSubmitted(true);
    if (!validateGlobalDialog(globalDialog)) {
      toast.warn('Please fill all mandatory fields.', 'Validation');
      return;
    }

    const dialog = globalDialog;
    const payload = {
      tableKey: dialog.tableKey,
      name: dialog.name.trim(),
      description: dialog.description.trim() || undefined,
      isActive: dialog.isActive,
      ...(isChecklistGlobalMaster(dialog.tableKey)
        ? {
            whatToCheck: dialog.whatToCheck.trim() || undefined,
            howToCheck: dialog.howToCheck.trim() || undefined,
            inputRequired: dialog.inputRequired,
            isMandatory: dialog.isMandatory,
            inputType: dialog.inputRequired ? dialog.inputType?.trim() || undefined : undefined,
          }
        : {}),
    };

    setGlobalSaving(true);
    try {
      const response =
        dialog.mode === 'add'
          ? await mmsMasterdataService.saveGlobalMaster(payload)
          : await mmsMasterdataService.updateGlobalMaster(dialog.itemId!, {
              ...payload,
              id: dialog.itemId ?? undefined,
            });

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
      setGlobalDialogVisible(false);
      await loadGlobalMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to save record.'), 'Error');
    } finally {
      setGlobalSaving(false);
    }
  };

  const deleteGlobalItem = (item: MmsGlobalMasterItem) => {
    const master = activeGlobalMaster;
    if (!master) return;

    const warning = buildGlobalDeleteWarning(facilities, projects, master.tableKey, master.masterName, item);

    confirmDialog({
      group: 'mms-masterdata-delete',
      header: 'Delete Confirmation',
      message: <MmsDeleteWarningMessage warning={warning} />,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: async () => {
        try {
          const response = await mmsMasterdataService.deleteGlobalMaster(master.tableKey, item.id);
          if (!isApiSuccess(response)) {
            showApiMessage(response, 'error', 'Delete failed', 'Failed to delete record.');
            return;
          }

          showApiMessage(response, 'success', 'Success', 'Record deleted successfully.');
          await loadGlobalMasters();
          await loadHierarchyMasters();
          await loadProjectMasters();
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to delete record.'), 'Error');
        }
      },
    });
  };

  const hierarchyActionsBody = (row: MmsHierarchyTableRow) => (
    <>
      <button type="button" className="icon-action edit" onClick={() => openHierarchyEditDialog(row)}>
        <i className="pi pi-pen-to-square" />
      </button>
      <button type="button" className="icon-action delete" onClick={() => deleteHierarchyRow(row)}>
        <i className="pi pi-trash" />
      </button>
    </>
  );

  const globalActionsBody = (row: MmsGlobalMasterItem) => (
    <>
      <button type="button" className="icon-action edit" onClick={() => openGlobalEditDialog(row)}>
        <i className="pi pi-pen-to-square" />
      </button>
      <button type="button" className="icon-action delete" onClick={() => deleteGlobalItem(row)}>
        <i className="pi pi-trash" />
      </button>
    </>
  );


  return (
    <div className="mms-master-data-root">
      <ConfirmDialog group="mms-masterdata-delete" draggable={false} className="mms-delete-confirm" />

      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-database" />
            </div>
            <div className="page-header__text">
              <h1>Global Masters</h1>
              <p>
                Define facility, equipment, subsystem, discipline, and checklist types once for all projects.
              </p>
            </div>
          </header>

          <section className="masters-section panel">
            <div className="masters-layout">
              <nav
                className="masters-nav masters-nav--tabs"
                aria-label="Global masters navigation"
              >
                {navGroups.map((group) => (
                  <div key={group.key} className="masters-nav__section">
                    {group.variant === 'sub' ? (
                      <h3 className="masters-nav__group-title">{group.title}</h3>
                    ) : (
                      <h2 className="masters-nav__section-title">{group.title}</h2>
                    )}
                    <ul className="masters-nav__list">
                      {group.items.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            className={`masters-nav__item${activeNavKey === item.key ? ' active' : ''}`}
                            onClick={() => selectNavItem(item.key)}
                          >
                            <i className={`pi ${item.icon}`} />
                            <span>{item.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>

              <div className="masters-content">
            {activeNavItem?.viewKind === 'hierarchy' ? (
              <div className="tab-panel">
                <p className="path-note">{activeNavPathNote}</p>
                <div className="tab-panel__toolbar">
                  {hierarchyLevel !== 'facility' ? (
                    <div className="filter-row-fields">
                      <div className="icon-field icon-field--filter">
                        <span className="icon-field__icon">
                          <i className="pi pi-building" />
                        </span>
                        <Dropdown
                          value={filterFacilityId}
                          options={facilityOptions}
                          onChange={(event) => {
                            setFilterFacilityId(event.value ?? null);
                            setFilterEquipmentId(null);
                            setFilterSubsystemId(null);
                          }}
                          optionLabel="label"
                          optionValue="value"
                          placeholder="All facilities"
                          filter
                          showClear
                          appendTo={document.body}
                          className="filter-select w-full"
                        />
                      </div>

                      {needsEquipment(hierarchyLevel) ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-cog" />
                          </span>
                          <Dropdown
                            value={filterEquipmentId}
                            options={equipmentOptions}
                            onChange={(event) => {
                              setFilterEquipmentId(event.value ?? null);
                              setFilterSubsystemId(null);
                            }}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All equipment"
                            filter
                            showClear
                            disabled={filterFacilityId == null}
                            appendTo={document.body}
                            className="filter-select w-full"
                          />
                        </div>
                      ) : null}

                      {needsSubsystem(hierarchyLevel) ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-share-alt" />
                          </span>
                          <Dropdown
                            value={filterSubsystemId}
                            options={subsystemOptions}
                            onChange={(event) => setFilterSubsystemId(event.value ?? null)}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All subsystems"
                            filter
                            showClear
                            disabled={filterEquipmentId == null}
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
                        onClick={clearHierarchyFilters}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="master-table-block">
                  <div className="panel-header">
                    <div className="panel-title">
                      <h2>{activeNavItem?.label ?? currentHierarchyLabel}</h2>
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
                      <MmsMasterExcelActions
                        importing={importing}
                        onTemplate={downloadMmsHierarchyTemplate}
                        onExport={() => {
                          if (!facilities.length) {
                            toast.warn('No records found.', 'Export');
                            return;
                          }
                          downloadMmsHierarchyExport(facilities);
                        }}
                        onFile={(file) => void uploadHierarchyFile(file)}
                      />
                      <Button label="Add" icon="pi pi-plus" size="small" severity="secondary" onClick={openHierarchyAddDialog} />
                    </div>
                  </div>

                  <div className="panel-table-wrap">
                    <DataTable
                      key={hierarchyLevel}
                      value={displayedHierarchyRows}
                      loading={hierarchyLoading}
                      className="compact-table master-data-table"
                      dataKey="id"
                      paginator
                      first={tableFirst}
                      rows={tableRows}
                      rowsPerPageOptions={MMS_MASTER_TABLE_ROWS_OPTIONS}
                      paginatorTemplate={MMS_MASTER_TABLE_PAGINATOR_TEMPLATE}
                      currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                      onPage={(event) => {
                        setTableFirst(event.first ?? 0);
                        setTableRows(event.rows ?? MMS_MASTER_TABLE_ROWS);
                      }}
                      scrollable
                      scrollHeight="flex"
                      showGridlines
                      emptyMessage="No records found."
                    >
                      <Column
                        header="#"
                        headerClassName="col-index"
                        bodyClassName="col-index"
                        body={(_, options) => (options.rowIndex ?? 0) + 1}
                      />
                      {hierarchyLevel === 'equipment' || hierarchyLevel === 'subsystem' || hierarchyLevel === 'checklist' ? (
                        <Column
                          field="facilityName"
                          header="Facility"
                          headerClassName="col-path"
                          bodyClassName="path-cell"
                        />
                      ) : null}
                      {hierarchyLevel === 'subsystem' || hierarchyLevel === 'checklist' ? (
                        <Column field="equipmentName" header="Equipment" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {hierarchyLevel === 'checklist' ? (
                        <Column field="subsystemName" header="Subsystem" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {hierarchyLevel === 'checklist' ? (
                        <Column field="checklistName" header="Checklist" headerClassName="col-name" bodyClassName="name-cell" />
                      ) : (
                        <Column field="name" header="Name" headerClassName="col-name" bodyClassName="name-cell" />
                      )}
                      {hierarchyLevel === 'subsystem' ? (
                        <Column field="disciplineName" header="Discipline" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {hierarchyLevel === 'checklist' ? (
                        <Column field="sequenceNo" header="Sequence" headerClassName="col-code" bodyClassName="path-cell" />
                      ) : null}
                      {hierarchyLevel === 'checklist' ? (
                        <Column
                          header="Mandatory"
                          headerClassName="col-code"
                          body={(row: MmsHierarchyTableRow) => (row.isMandatory ? 'Yes' : 'No')}
                        />
                      ) : null}
                      <Column header="Actions" headerClassName="col-actions" bodyClassName="actions" body={hierarchyActionsBody} />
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

            {activeNavItem?.viewKind === 'globalMaster' ? (
              <div className="tab-panel">
                <p className="path-note">{activeNavPathNote}</p>

                <div className="master-table-block">
                  <div className="panel-header">
                    <div className="panel-title">
                      <h2>{activeGlobalMaster?.masterName ?? activeNavItem.label}</h2>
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
                      <MmsMasterExcelActions
                        importing={importing}
                        onTemplate={() => downloadMmsGeneralTemplate(activeGlobalTableKey)}
                        onExport={() => {
                          if (!activeGlobalMaster?.data.length) {
                            toast.warn('No records found.', 'Export');
                            return;
                          }
                          downloadMmsGeneralExport(activeGlobalMaster);
                        }}
                        onFile={(file) => void uploadGeneralFile(file)}
                      />
                      <Button
                        label="Add"
                        icon="pi pi-plus"
                        size="small"
                        severity="secondary"
                        outlined
                        disabled={!activeGlobalMaster}
                        onClick={openGlobalAddDialog}
                      />
                    </div>
                  </div>

                  <div className="panel-table-wrap">
                    <DataTable
                      value={displayedGlobalData}
                      loading={globalLoading}
                      className="compact-table master-data-table"
                      dataKey="id"
                      paginator
                      first={tableFirst}
                      rows={tableRows}
                      rowsPerPageOptions={MMS_MASTER_TABLE_ROWS_OPTIONS}
                      paginatorTemplate={MMS_MASTER_TABLE_PAGINATOR_TEMPLATE}
                      currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                      onPage={(event) => {
                        setTableFirst(event.first ?? 0);
                        setTableRows(event.rows ?? MMS_MASTER_TABLE_ROWS);
                      }}
                      scrollable
                      scrollHeight="flex"
                      showGridlines
                      emptyMessage="No records found."
                    >
                      <Column
                        header="#"
                        headerClassName="col-index"
                        bodyClassName="col-index"
                        body={(_, options) => (options.rowIndex ?? 0) + 1}
                      />
                      <Column header="Name" headerClassName="col-name" bodyClassName="name-cell" body={(row: MmsGlobalMasterItem) => row.name} />
                      {isChecklistGlobalMaster(activeGlobalMaster?.tableKey ?? '') ? (
                        <Column
                          field="whatToCheck"
                          header="What to Check"
                          headerClassName="col-path"
                          bodyClassName="path-cell"
                          body={(row: MmsGlobalMasterItem) => row.whatToCheck || '—'}
                        />
                      ) : (
                        <Column field="description" header="Description" headerClassName="col-path" bodyClassName="path-cell" />
                      )}
                      {isChecklistGlobalMaster(activeGlobalMaster?.tableKey ?? '') ? (
                        <Column
                          field="howToCheck"
                          header="How to Check"
                          headerClassName="col-path"
                          bodyClassName="path-cell"
                          body={(row: MmsGlobalMasterItem) => row.howToCheck || '—'}
                        />
                      ) : null}
                      {isChecklistGlobalMaster(activeGlobalMaster?.tableKey ?? '') ? (
                        <Column
                          header="Input Required"
                          headerClassName="col-code"
                          bodyClassName="col-code"
                          body={(row: MmsGlobalMasterItem) => (row.inputRequired ? 'Yes' : 'No')}
                        />
                      ) : null}
                      {isChecklistGlobalMaster(activeGlobalMaster?.tableKey ?? '') ? (
                        <Column
                          field="inputType"
                          header="Input Type"
                          headerClassName="col-path"
                          bodyClassName="path-cell"
                          body={(row: MmsGlobalMasterItem) => row.inputType?.trim() || '—'}
                        />
                      ) : null}
                      {isChecklistGlobalMaster(activeGlobalMaster?.tableKey ?? '') ? (
                        <Column
                          header="Mandatory"
                          headerClassName="col-code"
                          bodyClassName="col-code"
                          body={(row: MmsGlobalMasterItem) => (row.isMandatory ? 'Yes' : 'No')}
                        />
                      ) : null}
                      <Column header="Is Active" body={(row: MmsGlobalMasterItem) => activeStatusLabel(row.isActive)} headerClassName="col-code" bodyClassName="col-code" />
                      <Column header="Actions" headerClassName="col-actions" bodyClassName="actions" body={globalActionsBody} />
                    </DataTable>
                  </div>

                  <p className="table-note">
                    {displayedGlobalData.length === globalData.length
                      ? `${globalData.length} entries`
                      : `${displayedGlobalData.length} of ${globalData.length} entries match search`}
                  </p>
                </div>
              </div>
            ) : null}

              </div>
            </div>
          </section>
        </div>
      </section>

      <Dialog
        header={`${hierarchyDialog.mode === 'add' ? 'Add' : 'Edit'} ${hierarchyDialog.levelLabel}`}
        visible={hierarchyDialogVisible}
        onHide={() => setHierarchyDialogVisible(false)}
        modal
        draggable={false}
        style={{ width: '34rem' }}
        contentStyle={{ overflow: 'visible' }}
        className="master-dialog"
        footer={
          <div>
            <Button label="Cancel" severity="secondary" outlined disabled={hierarchySaving} onClick={() => setHierarchyDialogVisible(false)} />
            <Button label="Save" severity="success" loading={hierarchySaving} onClick={() => void saveHierarchyDialog()} />
          </div>
        }
      >
        <div className="dialog-form">
          {isChecklistMappingAdd ? (
            <p className="field-hint">
              Map checklists to a master subsystem type. Facility → Equipment → Subsystem.
            </p>
          ) : null}

          {needsFacility(hierarchyDialog.level) ? (
            <div className="field">
              <label>Facility <span className="required">*</span></label>
              <DialogIconField icon="pi pi-building">
                <Dropdown
                  value={hierarchyDialog.facilityId}
                  options={facilityOptions}
                  onChange={(event) =>
                    setHierarchyDialog((prev) =>
                      refreshHierarchyDialogAfterParentChange(facilities, prev, {
                        facilityId: event.value ?? null,
                        disciplineId: null,
                        equipmentId: null,
                        subsystemId: null,
                        checklistIds: [],
                      }),
                    )
                  }
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select facility"
                  filter
                  appendTo={document.body}
                  className="w-full"
                />
              </DialogIconField>
            </div>
          ) : null}

          {isChecklistMappingAdd ? (
            <div className="field">
              <label>
                Discipline <span className="required">*</span>
              </label>
              <DialogIconField icon="pi pi-sitemap">
                <Dropdown
                  value={hierarchyDialog.disciplineId}
                  options={checklistMasterDisciplineOptions}
                  onChange={(event) =>
                    setHierarchyDialog((prev) => ({
                      ...prev,
                      disciplineId: event.value ?? null,
                      equipmentId: null,
                      subsystemId: null,
                      checklistIds: [],
                    }))
                  }
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select discipline"
                  filter
                  disabled={hierarchyDialog.facilityId == null}
                  appendTo={document.body}
                  className="w-full"
                />
              </DialogIconField>
            </div>
          ) : null}

          {isChecklistMappingAdd ? (
            <div className="field">
              <label>
                Equipment <span className="required">*</span>
              </label>
              <DialogIconField icon="pi pi-cog">
                <Dropdown
                  value={hierarchyDialog.equipmentId}
                  options={checklistMasterEquipmentOptions}
                  onChange={(event) =>
                    setHierarchyDialog((prev) => ({
                      ...prev,
                      equipmentId: event.value ?? null,
                      subsystemId: null,
                      checklistIds: [],
                    }))
                  }
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select equipment"
                  filter
                  disabled={hierarchyDialog.disciplineId == null}
                  appendTo={document.body}
                  className="w-full"
                />
              </DialogIconField>
            </div>
          ) : null}

          {needsEquipment(hierarchyDialog.level) && !isChecklistMappingAdd ? (
            <div className="field">
              <label>Equipment <span className="required">*</span></label>
              <DialogIconField icon="pi pi-cog">
                <Dropdown
                  value={hierarchyDialog.equipmentId}
                  options={dialogEquipmentOptions}
                  onChange={(event) =>
                    setHierarchyDialog((prev) =>
                      refreshHierarchyDialogAfterParentChange(facilities, prev, {
                        equipmentId: event.value ?? null,
                        subsystemId: null,
                        checklistIds: [],
                      }),
                    )
                  }
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select equipment"
                  filter
                  disabled={hierarchyDialog.facilityId == null}
                  appendTo={document.body}
                  className="w-full"
                />
              </DialogIconField>
            </div>
          ) : null}

          {needsDiscipline(hierarchyDialog.level) ? (
            <div className="field">
              <label>Discipline <span className="required">*</span></label>
              <DialogIconField icon="pi pi-sitemap">
                <Dropdown
                  value={hierarchyDialog.disciplineId}
                  options={disciplineOptions}
                  onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, disciplineId: event.value ?? null }))}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select discipline"
                  filter
                  appendTo={document.body}
                  className="w-full"
                />
              </DialogIconField>
            </div>
          ) : null}

          {needsSubsystem(hierarchyDialog.level) ? (
            <>
              <div className="field">
                <label>Subsystem <span className="required">*</span></label>
                <DialogIconField icon="pi pi-share-alt">
                  <Dropdown
                    value={hierarchyDialog.subsystemId}
                    options={checklistSubsystemOptions}
                    onChange={(event) =>
                      setHierarchyDialog((prev) => ({
                        ...prev,
                        subsystemId: event.value ?? null,
                        checklistId: null,
                        checklistIds: getMappedChecklistIds(facilities, event.value ?? null),
                      }))
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select subsystem"
                    filter
                    disabled={isChecklistMappingAdd ? hierarchyDialog.equipmentId == null : hierarchyDialog.equipmentId == null}
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>Checklist <span className="required">*</span></label>
                {hierarchyDialog.mode === 'add' && hierarchyDialog.level === 'checklist' ? (
                  <DialogIconField icon="pi pi-list-check">
                    <MultiSelect
                      value={hierarchyDialog.checklistIds}
                      options={checklistOptions}
                      onChange={(event: MultiSelectChangeEvent) =>
                        setHierarchyDialog((prev) => ({
                          ...prev,
                          checklistIds: (event.value as number[]) ?? [],
                        }))
                      }
                      optionLabel="label"
                      optionValue="value"
                      placeholder="Select checklists"
                      filter
                      display="chip"
                      disabled={hierarchyDialog.subsystemId == null}
                      appendTo={document.body}
                      className="w-full"
                    />
                  </DialogIconField>
                ) : (
                  <DialogIconField icon="pi pi-list-check">
                    <Dropdown
                      value={hierarchyDialog.checklistId}
                      options={checklistOptions}
                      onChange={(event) => {
                        const selected = checklistOptions.find((item) => item.value === event.value);
                        setHierarchyDialog((prev) => ({
                          ...prev,
                          checklistId: event.value ?? null,
                          name: selected?.label ?? prev.name,
                        }));
                      }}
                      optionLabel="label"
                      optionValue="value"
                      placeholder="Select checklist"
                      filter
                      appendTo={document.body}
                      className="w-full"
                    />
                  </DialogIconField>
                )}
              </div>
              <div className="field">
                <label>Sequence No</label>
                <DialogIconField icon="pi pi-sort-numeric-down">
                  <InputNumber
                    value={hierarchyDialog.sequenceNo}
                    onValueChange={(event) => setHierarchyDialog((prev) => ({ ...prev, sequenceNo: event.value ?? 1 }))}
                    min={1}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field field--checkbox">
                <Checkbox inputId="hierarchy-mandatory" checked={hierarchyDialog.isMandatory} onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, isMandatory: !!event.checked }))} />
                <label htmlFor="hierarchy-mandatory">Mandatory</label>
              </div>
            </>
          ) : null}

          {hierarchyDialog.level !== 'checklist' ? (
            <>
              <div className="field">
                <label>Name <span className="required">*</span></label>

                {hierarchyDialog.mode === 'edit' ? (
                  <DialogIconField
                    icon="pi pi-pencil"
                    invalid={hierarchyDialogSubmitted && !hierarchyDialog.name.trim()}
                  >
                    <InputText
                      value={hierarchyDialog.name}
                      onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder="Enter name"
                      className="w-full"
                    />
                  </DialogIconField>
                ) : (
                  <>
                    {showHierarchyNameModeToggle ? (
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

                    {hierarchyDialog.nameMode === 'existing' && showHierarchyNameModeToggle ? (
                      <>
                        <DialogIconField
                          icon="pi pi-link"
                          invalid={hierarchyDialogSubmitted && !hierarchyDialog.name.trim()}
                        >
                          <Dropdown
                            value={hierarchyDialog.name}
                            options={hierarchyNameOptions.map((name) => ({ label: name, value: name }))}
                            onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, name: event.value ?? '' }))}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Select existing name"
                            filter
                            appendTo={document.body}
                            className="w-full"
                          />
                        </DialogIconField>
                        {hierarchyNameOptions.length === 0 ? (
                          <small className="field-hint">
                            No unused names found for this combination. Switch to Create new to enter a name.
                          </small>
                        ) : (
                          <small className="field-hint">
                            Reuse an existing {hierarchyDialog.levelLabel.toLowerCase()} under this parent.
                          </small>
                        )}
                      </>
                    ) : (
                      <DialogIconField
                        icon="pi pi-pencil"
                        invalid={hierarchyDialogSubmitted && !hierarchyDialog.name.trim()}
                      >
                        <InputText
                          value={hierarchyDialog.name}
                          onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, name: event.target.value }))}
                          placeholder="Enter new name"
                          className="w-full"
                        />
                      </DialogIconField>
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
              <div className="field">
                <label>Description</label>
                <DialogIconField icon="pi pi-align-left" textarea>
                  <InputTextarea
                    value={hierarchyDialog.description}
                    onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, description: event.target.value }))}
                    placeholder="Optional description"
                    rows={3}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
            </>
          ) : null}

          <div className="field field--checkbox">
            <Checkbox inputId="hierarchy-active" checked={hierarchyDialog.isActive} onChange={(event) => setHierarchyDialog((prev) => ({ ...prev, isActive: !!event.checked }))} />
            <label htmlFor="hierarchy-active">Active</label>
          </div>
        </div>
      </Dialog>

      <Dialog
        header={`${globalDialog.mode === 'add' ? 'Add' : 'Edit'} ${globalDialog.masterName}`}
        visible={globalDialogVisible}
        onHide={() => setGlobalDialogVisible(false)}
        modal
        draggable={false}
        style={{ width: isChecklistGlobalMaster(globalDialog.tableKey) ? '38rem' : '34rem' }}
        className="master-dialog"
        footer={
          <div>
            <Button label="Cancel" severity="secondary" outlined disabled={globalSaving} onClick={() => setGlobalDialogVisible(false)} />
            <Button label="Save" severity="success" loading={globalSaving} onClick={() => void saveGlobalDialog()} />
          </div>
        }
      >
        <div className="dialog-form">
          <div className="field">
            <label>Name <span className="required">*</span></label>
            <DialogIconField icon="pi pi-pencil" invalid={globalDialogSubmitted && !globalDialog.name.trim()}>
              <InputText
                value={globalDialog.name}
                onChange={(event) => setGlobalDialog((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Enter name"
                className="w-full"
              />
            </DialogIconField>
            {globalDialogSubmitted && !globalDialog.name.trim() ? <small className="field-error">Name is required.</small> : null}
          </div>
          {isChecklistGlobalMaster(globalDialog.tableKey) ? (
            <>
              <div className="field">
                <label>What to Check</label>
                <DialogIconField icon="pi pi-search" textarea>
                  <InputTextarea
                    value={globalDialog.whatToCheck}
                    onChange={(event) => setGlobalDialog((prev) => ({ ...prev, whatToCheck: event.target.value }))}
                    placeholder="Describe what should be inspected (item, condition, parameter)"
                    rows={3}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>How to Check</label>
                <DialogIconField icon="pi pi-list-check" textarea>
                  <InputTextarea
                    value={globalDialog.howToCheck}
                    onChange={(event) => setGlobalDialog((prev) => ({ ...prev, howToCheck: event.target.value }))}
                    placeholder="Describe how to perform the check (steps, tool, acceptance criteria)"
                    rows={3}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
            </>
          ) : null}
          <div className="field">
            <label>{isChecklistGlobalMaster(globalDialog.tableKey) ? 'Notes' : 'Description'}</label>
            <DialogIconField icon="pi pi-align-left" textarea>
              <InputTextarea
                value={globalDialog.description}
                onChange={(event) => setGlobalDialog((prev) => ({ ...prev, description: event.target.value }))}
                placeholder={isChecklistGlobalMaster(globalDialog.tableKey) ? 'Optional additional notes' : 'Optional description'}
                rows={3}
                className="w-full"
              />
            </DialogIconField>
          </div>
          {isChecklistGlobalMaster(globalDialog.tableKey) ? (
            <>
              <div className="field field--checkbox">
                <Checkbox
                  inputId="global-input-required"
                  checked={globalDialog.inputRequired}
                  onChange={(event) =>
                    setGlobalDialog((prev) => ({
                      ...prev,
                      inputRequired: !!event.checked,
                      inputType: event.checked ? prev.inputType : null,
                    }))
                  }
                />
                <label htmlFor="global-input-required">Input Required</label>
              </div>
              <div className="field">
                <label>
                  Input Type {globalDialog.inputRequired ? <span className="required">*</span> : null}
                </label>
                <DialogIconField
                  icon="pi pi-sliders-h"
                  invalid={globalDialogSubmitted && globalDialog.inputRequired && !globalDialog.inputType}
                >
                  <Dropdown
                    value={globalDialog.inputType}
                    options={buildChecklistInputTypeOptions(globalDialog.inputType)}
                    onChange={(event) => setGlobalDialog((prev) => ({ ...prev, inputType: event.value ?? null }))}
                    optionLabel="label"
                    optionValue="value"
                    placeholder={globalDialog.inputRequired ? 'Select input type' : 'Enable Input Required to select'}
                    filter
                    showClear
                    disabled={!globalDialog.inputRequired}
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
                {globalDialogSubmitted && globalDialog.inputRequired && !globalDialog.inputType ? (
                  <small className="field-error">Input type is required when input is required.</small>
                ) : null}
              </div>
              <div className="field field--checkbox">
                <Checkbox inputId="global-mandatory" checked={globalDialog.isMandatory} onChange={(event) => setGlobalDialog((prev) => ({ ...prev, isMandatory: !!event.checked }))} />
                <label htmlFor="global-mandatory">Is Mandatory</label>
              </div>
            </>
          ) : null}
          <div className="field field--checkbox">
            <Checkbox inputId="global-active" checked={globalDialog.isActive} onChange={(event) => setGlobalDialog((prev) => ({ ...prev, isActive: !!event.checked }))} />
            <label htmlFor="global-active">Active</label>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
