import { useCallback, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsMasterdataService } from '@/services/mmsMasterdataService';
import { mmsPmService } from '@/services/mmsPmService';
import type { IdLabelOption, MmsProjectHierarchy } from '@/types/mms.types';
import type {
  PmEngineerOption,
  PmScheduleAssignmentRow,
  PmScheduleDeleteImpact,
  PmScheduleDetail,
  PmScheduleDialogState,
  PmScheduleItem,
  PmScheduleScreenTab,
} from '@/types/mmsPm.types';
import {
  MMS_FREQUENCY_TABLE_KEY,
  newPmScheduleDialogState,
} from '@/types/mmsPm.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  buildGlobalMasterOptions,
  buildProjectOptions,
  findGlobalMaster,
} from '@/utils/mms/masterdataUtils';
import {
  buildAssignmentRows,
  buildPmScheduleEditDialogState,
  buildPmScheduleEquipmentOptions,
  buildPmScheduleFacilityOptions,
  countPmSchedulesByDueBucket,
  filterPmSchedules,
  flattenAssignedItems,
  formatEstimatedHours,
  getAssignmentError,
  getAssignmentSaveItems,
  getDueDateHighlight,
  getDueStatusDisplayTone,
  getFrequencyTone,
  getPmScheduleFieldErrors,
  getStatusDisplayTone,
  getTodayDateInputValue,
  groupAssignmentRows,
  hasPmScheduleFieldErrors,
  isPmScheduleOpenStatus,
  PM_SCHEDULE_DUE_BUCKETS,
  readSavedScheduleId,
  type PmHighlightTone,
  type PmScheduleDueBucket,
} from '@/utils/mms/pmScheduleUtils';
import PmEquipmentDetailDialog, { PmEquipmentInstanceCell } from './PmEquipmentDetailDialog';
import './PMSchedule.scss';
import '../PMExecution/PMExecution.scss';

function HighlightPill({ label, tone }: { label: string; tone: PmHighlightTone }) {
  return <span className={`pm-pill pm-pill--${tone}`}>{label}</span>;
}

function FrequencyCell({ name }: { name: string }) {
  return <HighlightPill label={name.trim().toUpperCase()} tone={getFrequencyTone(name)} />;
}

function StatusCell({ name, nextDueDate }: { name: string; nextDueDate: string }) {
  return <HighlightPill label={name.trim().toUpperCase()} tone={getStatusDisplayTone(name, nextDueDate)} />;
}

function DueDateCell({ nextDueDate, dueStatus = '' }: { nextDueDate: string; dueStatus?: string }) {
  const highlight = getDueDateHighlight(nextDueDate, new Date(), dueStatus);

  return (
    <span className={`pm-due-date pm-due-date--${highlight.tone}`}>
      <span>{highlight.label}</span>
      {highlight.showWarning ? <i className="pi pi-exclamation-triangle" aria-hidden /> : null}
    </span>
  );
}

function DueStatusCell({ dueStatus }: { dueStatus: string }) {
  const label = dueStatus?.trim() || '—';
  return <HighlightPill label={label.toUpperCase()} tone={getDueStatusDisplayTone(label)} />;
}

function EstimatedHoursCell({ value }: { value?: number | null }) {
  return <span className="pm-est-hours">{formatEstimatedHours(value)}</span>;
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

function PmScheduleDeleteWarning({
  schedule,
  impact,
}: {
  schedule: PmScheduleItem;
  impact: PmScheduleDeleteImpact;
}) {
  const hasLinkedRecords = impact.checklistHistoryCount > 0;

  return (
    <div className="delete-warning pm-schedule-delete-warning">
      <p className="delete-warning__lead">
        Delete PM schedule <span className="delete-warning__type">{schedule.scheduleCode}</span>{' '}
        <span className="delete-warning__name">&quot;{schedule.title}&quot;</span>?
      </p>
      <p className="delete-warning__note">
        This will permanently remove the schedule, assigned subsystems, and related checklist history.
      </p>
      {hasLinkedRecords ? (
        <>
          <p className="delete-warning__impact-title">Linked records to be deleted</p>
          <div className="delete-warning__impacts">
            <span className="delete-warning__impact">
              Checklist history entries <strong>{impact.checklistHistoryCount}</strong>
            </span>
          </div>
        </>
      ) : (
        <p className="delete-warning__note">No checklist history is linked to this schedule.</p>
      )}
      <p className="delete-warning__note">
        <span className="delete-warning__danger">This action cannot be undone.</span>
      </p>
    </div>
  );
}

function AssignmentBoard({
  rows,
  engineers,
  disabled,
  loading,
  showEngineerErrors,
  onToggle,
  onToggleDiscipline,
  onAssignDiscipline,
}: {
  rows: PmScheduleAssignmentRow[];
  engineers: PmEngineerOption[];
  disabled?: boolean;
  loading?: boolean;
  showEngineerErrors?: boolean;
  onToggle: (projectSubsystemId: number, selected: boolean) => void;
  onToggleDiscipline: (disciplineId: number, selected: boolean) => void;
  onAssignDiscipline: (disciplineId: number, assignedEmployeeId: string | null) => void;
}) {
  const groups = useMemo(() => groupAssignmentRows(rows), [rows]);
  const engineerOptions = useMemo(
    () => engineers.map((engineer) => ({ label: engineer.label, value: engineer.id })),
    [engineers],
  );

  if (loading) {
    return (
      <div className="pm-assign-empty">
        <i className="pi pi-spin pi-spinner" />
        Loading subsystems...
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="pm-assign-empty">
        No subsystems are configured for this equipment. Add them in Equipment first.
      </div>
    );
  }

  return (
    <div className="pm-assign-board">
      {groups.map((group) => {
        const selectedCount = group.rows.filter((row) => row.selected).length;
        const allSelected = selectedCount === group.rows.length && group.rows.length > 0;
        const disciplineEngineerId =
          group.rows.find((row) => row.assignedEmployeeId)?.assignedEmployeeId ?? null;
        const missingEngineer = selectedCount > 0 && !disciplineEngineerId;
        const showEngineerError = Boolean(showEngineerErrors && missingEngineer);

        return (
          <section key={group.disciplineId} className={`pm-assign-group${showEngineerError ? ' pm-assign-group--invalid' : ''}`}>
            <header className="pm-assign-group__header">
              <label className="pm-assign-group__select-all">
                <Checkbox
                  inputId={`disc-${group.disciplineId}`}
                  checked={allSelected}
                  disabled={disabled}
                  onChange={(event) => onToggleDiscipline(group.disciplineId, Boolean(event.checked))}
                />
                <span>
                  <strong title={group.disciplineName}>{group.disciplineName}</strong>
                  <small>
                    {selectedCount} of {group.rows.length} selected
                  </small>
                </span>
              </label>
              <Dropdown
                value={disciplineEngineerId}
                options={engineerOptions}
                onChange={(event) => onAssignDiscipline(group.disciplineId, event.value ?? null)}
                optionLabel="label"
                optionValue="value"
                placeholder="Select engineer"
                filter
                showClear
                disabled={disabled}
                appendTo={document.body}
                title={engineerOptions.find((option) => option.value === disciplineEngineerId)?.label}
                className={`pm-assign-group__apply${showEngineerError ? ' pm-assign-group__apply--invalid' : ''}`}
              />
            </header>
            <div className="pm-assign-group__chips">
              {group.rows.map((row) => (
                <button
                  key={row.projectSubsystemId}
                  type="button"
                  className={`pm-assign-chip${row.selected ? ' pm-assign-chip--selected' : ''}`}
                  disabled={disabled}
                  onClick={() => onToggle(row.projectSubsystemId, !row.selected)}
                >
                  <span className="pm-assign-chip__mark" aria-hidden="true">
                    <i className={`pi ${row.selected ? 'pi-check' : ''}`} />
                  </span>
                  {row.subsystemName}
                </button>
              ))}
            </div>
            {showEngineerError ? (
              <p className="pm-assign-group__error">Select an engineer for {group.disciplineName}.</p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

const PM_SCHEDULE_ROWS_PER_PAGE_OPTIONS = [10, 20, 50];

export default function PMSchedule() {
  const toast = useAppToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [screenTab, setScreenTab] = useState<PmScheduleScreenTab>('list');
  const [schedules, setSchedules] = useState<PmScheduleItem[]>([]);
  const [projects, setProjects] = useState<MmsProjectHierarchy[]>([]);
  const [frequencyOptions, setFrequencyOptions] = useState<IdLabelOption[]>([]);
  const [engineers, setEngineers] = useState<PmEngineerOption[]>([]);
  const [createForm, setCreateForm] = useState<PmScheduleDialogState>(newPmScheduleDialogState());
  const [createSubmitted, setCreateSubmitted] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdSchedule, setCreatedSchedule] = useState<{
    id: number;
    scheduleCode: string;
    equipmentName: string;
    equipmentPath: string;
  } | null>(null);
  const [createAssignments, setCreateAssignments] = useState<PmScheduleAssignmentRow[]>([]);
  const [assignmentAttempted, setAssignmentAttempted] = useState(false);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogSubmitted, setDialogSubmitted] = useState(false);
  const [dialog, setDialog] = useState<PmScheduleDialogState>(newPmScheduleDialogState());
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [editAssignments, setEditAssignments] = useState<PmScheduleAssignmentRow[]>([]);
  const [viewVisible, setViewVisible] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewDetail, setViewDetail] = useState<PmScheduleDetail | null>(null);
  const [dueBucketTab, setDueBucketTab] = useState<PmScheduleDueBucket | null>(null);
  const [equipmentDetailVisible, setEquipmentDetailVisible] = useState(false);
  const [equipmentDetailId, setEquipmentDetailId] = useState<number | null>(null);
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(10);

  const createFieldErrors = useMemo(
    () => (createSubmitted ? getPmScheduleFieldErrors(createForm, 'add') : {}),
    [createForm, createSubmitted],
  );
  const fieldErrors = useMemo(
    () => (dialogSubmitted ? getPmScheduleFieldErrors(dialog, dialog.mode) : {}),
    [dialog, dialogSubmitted],
  );

  const dueBucketCounts = useMemo(
    () => countPmSchedulesByDueBucket(schedules),
    [schedules],
  );
  const displayedSchedules = useMemo(
    () => filterPmSchedules(schedules, '', null, null, null, dueBucketTab),
    [dueBucketTab, schedules],
  );

  useEffect(() => {
    setTableFirst(0);
  }, [displayedSchedules.length, dueBucketTab]);

  const toggleDueBucketTab = useCallback((bucket: PmScheduleDueBucket) => {
    setDueBucketTab((current) => (current === bucket ? null : bucket));
  }, []);

  const loadPageData = useCallback(async () => {
    setLoading(true);
    try {
      const [scheduleResponse, globalMasters, projectMasters, engineerResponse] = await Promise.all([
        mmsPmService.getSchedules(),
        mmsMasterdataService.getGlobalMasters(),
        mmsMasterdataService.getProjectMasters(),
        mmsPmService.getEngineers(),
      ]);

      setSchedules(scheduleResponse.schedules ?? []);
      setProjects(projectMasters.projects ?? []);
      setEngineers(engineerResponse.engineers ?? []);

      const frequencyMaster = findGlobalMaster(globalMasters.masters ?? [], MMS_FREQUENCY_TABLE_KEY);
      setFrequencyOptions(buildGlobalMasterOptions(frequencyMaster?.data ?? []));
    } catch (error) {
      setSchedules([]);
      toast.error(getHttpErrorMessage(error, 'Failed to load PM schedules.'), 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadPageData();
  }, [loadPageData]);

  const minNextDueDate = getTodayDateInputValue();
  const projectOptions = useMemo(() => buildProjectOptions(projects), [projects]);
  const createFacilityOptions = useMemo(
    () => buildPmScheduleFacilityOptions(projects, createForm.projectId),
    [createForm.projectId, projects],
  );
  const createEquipmentOptions = useMemo(
    () => buildPmScheduleEquipmentOptions(projects, createForm.projectId, createForm.projectFacilityId),
    [createForm.projectFacilityId, createForm.projectId, projects],
  );

  const loadAssignmentsForEquipment = useCallback(
    async (equipmentId: number, assignedItems: PmScheduleDetail['disciplines'] = []) => {
      setAssignmentLoading(true);
      try {
        const response = await mmsPmService.getEquipmentSubsystems(equipmentId);
        return buildAssignmentRows(response.disciplines ?? [], flattenAssignedItems(assignedItems));
      } finally {
        setAssignmentLoading(false);
      }
    },
    [],
  );

  const resetCreateWorkspace = useCallback(() => {
    setCreateForm(newPmScheduleDialogState());
    setCreateSubmitted(false);
    setCreateError(null);
    setCreatedSchedule(null);
    setCreateAssignments([]);
    setAssignmentAttempted(false);
  }, []);

  const openCreateTab = useCallback((reset = false) => {
    if (reset) {
      resetCreateWorkspace();
    }
    setScreenTab('create');
  }, [resetCreateWorkspace]);

  const openEquipmentDetail = useCallback((projectEquipmentId: number) => {
    setEquipmentDetailId(projectEquipmentId);
    setEquipmentDetailVisible(true);
  }, []);

  const closeEquipmentDetail = useCallback(() => {
    setEquipmentDetailVisible(false);
    setEquipmentDetailId(null);
  }, []);

  const assignDiscipline = useCallback(
    (
      setter: Dispatch<SetStateAction<PmScheduleAssignmentRow[]>>,
      disciplineId: number,
      assignedEmployeeId: string | null,
    ) => {
      setter((current) =>
        current.map((row) => (row.disciplineId === disciplineId ? { ...row, assignedEmployeeId } : row)),
      );
    },
    [],
  );

  const toggleDiscipline = useCallback(
    (
      setter: Dispatch<SetStateAction<PmScheduleAssignmentRow[]>>,
      disciplineId: number,
      selected: boolean,
    ) => {
      setter((current) =>
        current.map((row) => (row.disciplineId === disciplineId ? { ...row, selected } : row)),
      );
    },
    [],
  );

  const toggleAssignment = useCallback(
    (
      setter: Dispatch<SetStateAction<PmScheduleAssignmentRow[]>>,
      projectSubsystemId: number,
      selected: boolean,
    ) => {
      setter((current) => {
        const target = current.find((row) => row.projectSubsystemId === projectSubsystemId);
        if (!target) {
          return current;
        }

        const disciplineEngineer =
          current.find((row) => row.disciplineId === target.disciplineId && row.assignedEmployeeId)?.assignedEmployeeId ??
          null;

        return current.map((row) =>
          row.projectSubsystemId === projectSubsystemId
            ? {
                ...row,
                selected,
                assignedEmployeeId: selected ? row.assignedEmployeeId || disciplineEngineer : row.assignedEmployeeId,
              }
            : row,
        );
      });
    },
    [],
  );

  const openViewDialog = useCallback(
    async (row: PmScheduleItem) => {
      setViewVisible(true);
      setViewLoading(true);
      setViewDetail(null);
      try {
        const detail = await mmsPmService.getSchedule(row.id);
        setViewDetail(detail);
      } catch (error) {
        setViewVisible(false);
        toast.error(getHttpErrorMessage(error, 'Failed to load schedule assignments.'), 'Error');
      } finally {
        setViewLoading(false);
      }
    },
    [toast],
  );

  const openEditDialog = useCallback(
    async (row: PmScheduleItem) => {
      if (!isPmScheduleOpenStatus(row.statusName)) {
        toast.warn('Only schedules with Open status can be updated.', 'Not allowed');
        return;
      }

      setDialog(buildPmScheduleEditDialogState(row, projects));
      setDialogSubmitted(false);
      setDialogError(null);
      setDialogVisible(true);
      setEditAssignments([]);

      try {
        const detail = await mmsPmService.getSchedule(row.id);
        const rows = await loadAssignmentsForEquipment(row.projectEquipmentId, detail.disciplines ?? []);
        setEditAssignments(rows);
      } catch (error) {
        setDialogVisible(false);
        toast.error(getHttpErrorMessage(error, 'Failed to load schedule assignments.'), 'Error');
      }
    },
    [loadAssignmentsForEquipment, projects, toast],
  );

  const deleteSchedule = useCallback(
    (row: PmScheduleItem) => {
      if (!isPmScheduleOpenStatus(row.statusName)) {
        toast.warn('Only schedules with Open status can be deleted.', 'Not allowed');
        return;
      }

      void (async () => {
        let impact: PmScheduleDeleteImpact;

        try {
          impact = await mmsPmService.getScheduleDeleteImpact(row.id);
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to load delete impact for this schedule.'), 'Error');
          return;
        }

        confirmDialog({
          group: 'pm-schedule-delete',
          header: 'Delete PM Schedule',
          message: <PmScheduleDeleteWarning schedule={row} impact={impact} />,
          icon: 'pi pi-exclamation-triangle',
          acceptLabel: 'Delete',
          rejectLabel: 'Cancel',
          acceptClassName: 'p-button-danger',
          accept: async () => {
            try {
              const response = await mmsPmService.deleteSchedule(row.id);
              if (!isApiSuccess(response)) {
                toast.error(getApiMessage(response, 'Failed to delete PM schedule.'), 'Delete failed');
                return;
              }

              toast.success(getApiMessage(response, 'PM schedule deleted successfully.'), 'Success');
              await loadPageData();
            } catch (error) {
              toast.error(getHttpErrorMessage(error, 'Failed to delete PM schedule.'), 'Error');
            }
          },
        });
      })();
    },
    [loadPageData, toast],
  );

  const closeDialog = useCallback(() => {
    setDialogVisible(false);
    setDialogSubmitted(false);
    setDialogError(null);
    setEditAssignments([]);
  }, []);

  const createSchedule = useCallback(async () => {
    setCreateSubmitted(true);
    const errors = getPmScheduleFieldErrors(createForm, 'add');
    if (hasPmScheduleFieldErrors(errors)) {
      setCreateError(null);
      return;
    }

    setSaving(true);
    setCreateError(null);

    try {
      const response = await mmsPmService.saveSchedule({
        projectEquipmentId: createForm.projectEquipmentId!,
        title: createForm.title.trim(),
        description: createForm.description.trim() || undefined,
        frequencyId: createForm.frequencyId!,
        nextDueDate: createForm.nextDueDate,
        estimatedHours: createForm.estimatedHours,
        isActive: createForm.isActive,
      });

      if (!isApiSuccess(response)) {
        setCreateError(getApiMessage(response, 'Failed to create PM schedule.'));
        return;
      }

      const scheduleId = readSavedScheduleId(response.data);
      if (scheduleId == null) {
        setCreateError('Schedule was created, but its id was not returned.');
        await loadPageData();
        return;
      }

      const selectedEquipment = createEquipmentOptions.find((option) => option.value === createForm.projectEquipmentId);
      const rows = await loadAssignmentsForEquipment(createForm.projectEquipmentId!);
      setCreatedSchedule({
        id: scheduleId,
        scheduleCode: String((response.data as { scheduleCode?: string; ScheduleCode?: string } | null)?.scheduleCode
          ?? (response.data as { scheduleCode?: string; ScheduleCode?: string } | null)?.ScheduleCode
          ?? ''),
        equipmentName: selectedEquipment?.label ?? '',
        equipmentPath: '',
      });
      setCreateAssignments(rows);
      toast.success(getApiMessage(response, 'PM schedule created. Select subsystems and assign engineers.'), 'Success');
      await loadPageData();
    } catch (error) {
      setCreateError(getHttpErrorMessage(error, 'Failed to create PM schedule.'));
    } finally {
      setSaving(false);
    }
  }, [createEquipmentOptions, createForm, loadAssignmentsForEquipment, loadPageData, toast]);

  const saveCreateAssignments = useCallback(async () => {
    if (!createdSchedule) {
      return;
    }

    setAssignmentAttempted(true);
    const assignmentError = getAssignmentError(createAssignments);
    if (assignmentError) {
      if (!assignmentError.startsWith('Select an engineer')) {
        setCreateError(assignmentError);
      } else {
        setCreateError(null);
      }
      return;
    }

    setSaving(true);
    setCreateError(null);

    try {
      const response = await mmsPmService.saveScheduleItems(createdSchedule.id, {
        items: getAssignmentSaveItems(createAssignments),
      });

      if (!isApiSuccess(response)) {
        const message = getApiMessage(response, 'Failed to save assignments.');
        setCreateError(message);
        toast.error(message, 'Error');
        return;
      }

      toast.success(getApiMessage(response, 'Assignments saved successfully.'), 'Success');
      resetCreateWorkspace();
      setScreenTab('list');
      await loadPageData();
    } catch (error) {
      const message = getHttpErrorMessage(error, 'Failed to save assignments.');
      setCreateError(message);
      toast.error(message, 'Error');
    } finally {
      setSaving(false);
    }
  }, [createAssignments, createdSchedule, loadPageData, resetCreateWorkspace, toast]);

  const saveSchedule = useCallback(async () => {
    setDialogSubmitted(true);
    const errors = getPmScheduleFieldErrors(dialog, dialog.mode);
    if (hasPmScheduleFieldErrors(errors) || dialog.scheduleId == null) {
      setDialogError(null);
      return;
    }

    const assignmentError = getAssignmentError(editAssignments);
    if (assignmentError) {
      if (!assignmentError.startsWith('Select an engineer')) {
        setDialogError(assignmentError);
      } else {
        setDialogError(null);
      }
      return;
    }

    setSaving(true);
    setDialogError(null);

    try {
      const response = await mmsPmService.updateSchedule(dialog.scheduleId, {
        title: dialog.title.trim(),
        description: dialog.description.trim() || undefined,
        frequencyId: dialog.frequencyId!,
        nextDueDate: dialog.nextDueDate,
        estimatedHours: dialog.estimatedHours,
        isActive: dialog.isActive,
        items: getAssignmentSaveItems(editAssignments),
      });

      if (!isApiSuccess(response)) {
        setDialogError(getApiMessage(response, 'Failed to update PM schedule.'));
        return;
      }

      toast.success(getApiMessage(response, 'PM schedule updated successfully.'), 'Success');
      closeDialog();
      await loadPageData();
    } catch (error) {
      setDialogError(getHttpErrorMessage(error, 'Failed to update PM schedule.'));
    } finally {
      setSaving(false);
    }
  }, [closeDialog, dialog, editAssignments, loadPageData, schedules, toast]);

  const scheduleActionsBody = (row: PmScheduleItem) => {
    const canModify = isPmScheduleOpenStatus(row.statusName);

    return (
      <div className="schedule-row-actions">
        <button type="button" className="icon-action view" title="View assignments" onClick={() => void openViewDialog(row)}>
          <i className="pi pi-eye" />
        </button>
        <button
          type="button"
          className={`icon-action edit${canModify ? '' : ' disabled'}`}
          disabled={!canModify}
          title={canModify ? 'Edit schedule' : 'Only Open schedules can be edited'}
          onClick={() => void openEditDialog(row)}
        >
          <i className="pi pi-pen-to-square" />
        </button>
        <button
          type="button"
          className={`icon-action delete${canModify ? '' : ' disabled'}`}
          disabled={!canModify}
          title={canModify ? 'Delete schedule' : 'Only Open schedules can be deleted'}
          onClick={() => deleteSchedule(row)}
        >
          <i className="pi pi-trash" />
        </button>
      </div>
    );
  };

  const dialogFooter = (
    <div className="dialog-footer">
      <Button label="Cancel" icon="pi pi-times" severity="secondary" outlined onClick={closeDialog} disabled={saving} />
      <Button label="Update" icon="pi pi-check" onClick={() => void saveSchedule()} loading={saving} />
    </div>
  );

  return (
    <div className="pm-schedule-root">
      <ConfirmDialog group="pm-schedule-delete" draggable={false} className="pm-schedule-delete-confirm" />
      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-calendar" />
            </div>
            <div className="page-header__text">
              <h1>PM Schedule</h1>
              <p>Create, assign, and track preventive maintenance schedules for equipment.</p>
            </div>
            <div className="page-header__actions">
              <div className="count-tab" title="Total PM schedules">
                <span className="count-tab__icon">
                  <i className="pi pi-list" />
                </span>
                <div className="count-tab__meta">
                  <span className="count-tab__label">Schedules</span>
                  <strong className="count-tab__value">{schedules.length}</strong>
                </div>
              </div>
            </div>
          </header>

          <section className="pm-workspace">
            <header className="pm-workspace__header">
              <nav className="pm-screen-tabs" role="tablist" aria-label="PM schedule views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={screenTab === 'list'}
                  className={`pm-screen-tab${screenTab === 'list' ? ' pm-screen-tab--active' : ''}`}
                  onClick={() => setScreenTab('list')}
                >
                  <i className="pi pi-list" />
                  Schedule List
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={screenTab === 'create'}
                  className={`pm-screen-tab${screenTab === 'create' ? ' pm-screen-tab--active' : ''}`}
                  onClick={() => openCreateTab(false)}
                >
                  <i className="pi pi-user-plus" />
                  Create & Assign
                </button>
              </nav>

              <div className="pm-due-tabs" role="tablist" aria-label="Due status quick filters">
                {PM_SCHEDULE_DUE_BUCKETS.map((bucket) => {
                  const isActive = dueBucketTab === bucket;
                  const toneClass =
                    bucket === 'Overdue'
                      ? 'pm-due-tab--overdue'
                      : bucket === 'Due Today'
                        ? 'pm-due-tab--today'
                        : 'pm-due-tab--upcoming';

                  return (
                    <button
                      key={bucket}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`pm-due-tab ${toneClass}${isActive ? ' pm-due-tab--active' : ''}`}
                      onClick={() => {
                        setScreenTab('list');
                        toggleDueBucketTab(bucket);
                      }}
                    >
                      <span className="pm-due-tab__label">{bucket}</span>
                      <span className="pm-due-tab__count">{dueBucketCounts[bucket]}</span>
                    </button>
                  );
                })}
              </div>
            </header>

          {screenTab === 'list' ? (
            <section className="pm-workspace__body">
                <div className="table-wrap">
                  <DataTable
                    value={displayedSchedules}
                    loading={loading}
                    className="compact-table pm-schedule-table"
                    paginator
                    first={tableFirst}
                    rows={tableRows}
                    rowsPerPageOptions={PM_SCHEDULE_ROWS_PER_PAGE_OPTIONS}
                    paginatorTemplate="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
                    currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                    onPage={(event) => {
                      setTableFirst(event.first ?? 0);
                      setTableRows(event.rows ?? 10);
                    }}
                    showGridlines
                    emptyMessage="No PM schedules found."
                    dataKey="id"
                  >
                    <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => (options.rowIndex ?? 0) + 1} />
                    <Column field="scheduleCode" header="Schedule Code" />
                    <Column field="title" header="Title" />
                    <Column
                      header="Equipment"
                      body={(row: PmScheduleItem) => (
                        <PmEquipmentInstanceCell
                          name={row.equipmentName}
                          onOpen={() => openEquipmentDetail(row.projectEquipmentId)}
                        />
                      )}
                      bodyClassName="equipment-instance-cell"
                    />
                    <Column header="Frequency" body={(row: PmScheduleItem) => <FrequencyCell name={row.frequencyName} />} />
                    <Column header="Est. Hrs" body={(row: PmScheduleItem) => <EstimatedHoursCell value={row.estimatedHours} />} />
                    <Column
                      header="Status"
                      body={(row: PmScheduleItem) => <StatusCell name={row.statusName} nextDueDate={row.nextDueDate} />}
                    />
                    <Column
                      header="Assigned"
                      body={(row: PmScheduleItem) => (
                        <span className="pm-assigned-summary" title={row.assignedSummary ?? ''}>
                          {row.itemCount > 0 ? `${row.itemCount} item${row.itemCount === 1 ? '' : 's'}` : 'Unassigned'}
                          {row.assignedSummary ? ` · ${row.assignedSummary}` : ''}
                        </span>
                      )}
                    />
                    <Column
                      header="Actions"
                      headerClassName="col-actions"
                      bodyClassName="actions"
                      body={scheduleActionsBody}
                    />
                  </DataTable>
                </div>
            </section>
          ) : (
            <section className="pm-workspace__body pm-workspace__body--create">
              <section className={`pm-create-card${createdSchedule ? ' pm-create-card--assign' : ''}`}>
                <header className="pm-create-card__header">
                  <h2>{createdSchedule ? `Assign subsystems · ${createdSchedule.scheduleCode}` : 'Create schedule'}</h2>
                  <div className="pm-create-card__header-actions">
                    {createdSchedule ? (
                      <Button
                        label="New schedule"
                        icon="pi pi-refresh"
                        size="small"
                        className="pm-create-header-btn"
                        onClick={resetCreateWorkspace}
                        disabled={saving}
                      />
                    ) : null}
                  </div>
                </header>

                <div className="pm-create-split">
                  <aside className="pm-create-pane">
                    <div className="pm-create-pane__title">
                      <strong>Schedule details</strong>
                      {createdSchedule ? <span>Created</span> : <span>Required first</span>}
                    </div>
                    <div className="dialog-form pm-create-form">
                      <div className="field">
                        <label>
                          Project / Plant <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-briefcase" invalid={!!createFieldErrors.projectId}>
                          <Dropdown
                            value={createForm.projectId}
                            options={projectOptions}
                            onChange={(event) =>
                              setCreateForm((prev) => ({
                                ...prev,
                                projectId: event.value ?? null,
                                projectFacilityId: null,
                                projectEquipmentId: null,
                              }))
                            }
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Select project / plant"
                            filter
                            disabled={Boolean(createdSchedule)}
                            appendTo={document.body}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.projectId ? <small className="field-error">{createFieldErrors.projectId}</small> : null}
                      </div>
                      <div className="field">
                        <label>
                          Facility <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-building" invalid={!!createFieldErrors.projectFacilityId}>
                          <Dropdown
                            value={createForm.projectFacilityId}
                            options={createFacilityOptions}
                            onChange={(event) =>
                              setCreateForm((prev) => ({
                                ...prev,
                                projectFacilityId: event.value ?? null,
                                projectEquipmentId: null,
                              }))
                            }
                            optionLabel="label"
                            optionValue="value"
                            placeholder={createForm.projectId == null ? 'Select project first' : 'Select facility'}
                            filter
                            disabled={Boolean(createdSchedule) || createForm.projectId == null}
                            appendTo={document.body}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.projectFacilityId ? (
                          <small className="field-error">{createFieldErrors.projectFacilityId}</small>
                        ) : null}
                      </div>
                      <div className="field">
                        <label>
                          Equipment Instance <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-cog" invalid={!!createFieldErrors.projectEquipmentId}>
                          <Dropdown
                            value={createForm.projectEquipmentId}
                            options={createEquipmentOptions}
                            onChange={(event) => {
                              setCreateError(null);
                              setCreateForm((prev) => ({ ...prev, projectEquipmentId: event.value ?? null }));
                            }}
                            optionLabel="label"
                            optionValue="value"
                            placeholder={
                              createForm.projectFacilityId == null
                                ? 'Select project and facility first'
                                : 'Select equipment instance'
                            }
                            filter
                            disabled={Boolean(createdSchedule) || createForm.projectFacilityId == null}
                            appendTo={document.body}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.projectEquipmentId ? (
                          <small className="field-error">{createFieldErrors.projectEquipmentId}</small>
                        ) : null}
                      </div>
                      <div className="field">
                        <label>
                          Title <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-bookmark" invalid={!!createFieldErrors.title}>
                          <InputText
                            value={createForm.title}
                            onChange={(event) => setCreateForm((prev) => ({ ...prev, title: event.target.value }))}
                            disabled={Boolean(createdSchedule)}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.title ? <small className="field-error">{createFieldErrors.title}</small> : null}
                      </div>
                      <div className="field">
                        <label>
                          Frequency <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-sync" invalid={!!createFieldErrors.frequencyId || Boolean(createError && !createdSchedule)}>
                          <Dropdown
                            value={createForm.frequencyId}
                            options={frequencyOptions}
                            onChange={(event) => {
                              setCreateError(null);
                              setCreateForm((prev) => ({ ...prev, frequencyId: event.value ?? null }));
                            }}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Select frequency"
                            filter
                            disabled={Boolean(createdSchedule)}
                            appendTo={document.body}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.frequencyId ? <small className="field-error">{createFieldErrors.frequencyId}</small> : null}
                        {!createFieldErrors.frequencyId && createError && !createdSchedule ? (
                          <small className="field-error">{createError}</small>
                        ) : null}
                      </div>
                      <div className="field">
                        <label>
                          Next Due Date <span className="required">*</span>
                        </label>
                        <DialogIconField icon="pi pi-calendar" invalid={!!createFieldErrors.nextDueDate}>
                          <InputText
                            type="date"
                            min={minNextDueDate}
                            value={createForm.nextDueDate}
                            onChange={(event) => setCreateForm((prev) => ({ ...prev, nextDueDate: event.target.value }))}
                            disabled={Boolean(createdSchedule)}
                            className="w-full"
                          />
                        </DialogIconField>
                        {createFieldErrors.nextDueDate ? <small className="field-error">{createFieldErrors.nextDueDate}</small> : (
                          <small className="field-hint">Copied to newly assigned subsystems.</small>
                        )}
                      </div>
                      <div className="field">
                        <label>Est. Hours</label>
                        <DialogIconField icon="pi pi-clock">
                          <InputNumber
                            value={createForm.estimatedHours}
                            onValueChange={(event) => setCreateForm((prev) => ({ ...prev, estimatedHours: event.value ?? null }))}
                            min={0}
                            minFractionDigits={0}
                            maxFractionDigits={1}
                            disabled={Boolean(createdSchedule)}
                            className="w-full"
                          />
                        </DialogIconField>
                      </div>
                      <div className="field">
                        <label>Description</label>
                        <DialogIconField icon="pi pi-align-left">
                          <InputText
                            value={createForm.description}
                            onChange={(event) => setCreateForm((prev) => ({ ...prev, description: event.target.value }))}
                            disabled={Boolean(createdSchedule)}
                            className="w-full"
                          />
                        </DialogIconField>
                      </div>
                    </div>
                    {!createdSchedule ? (
                      <div className="pm-create-pane__footer">
                        <Button
                          label="Create schedule"
                          icon="pi pi-check"
                          size="small"
                          onClick={() => void createSchedule()}
                          loading={saving}
                        />
                      </div>
                    ) : null}
                  </aside>

                  <section className="pm-assign-pane">
                    {createdSchedule ? (
                      <div className="pm-assign-panel">
                        <AssignmentBoard
                          rows={createAssignments}
                          engineers={engineers}
                          loading={assignmentLoading}
                          disabled={saving}
                          showEngineerErrors={assignmentAttempted}
                          onToggle={(id, selected) => toggleAssignment(setCreateAssignments, id, selected)}
                          onToggleDiscipline={(disciplineId, selected) =>
                            toggleDiscipline(setCreateAssignments, disciplineId, selected)
                          }
                          onAssignDiscipline={(disciplineId, assignedEmployeeId) =>
                            assignDiscipline(setCreateAssignments, disciplineId, assignedEmployeeId)
                          }
                        />
                        <footer className="pm-assign-footer">
                          {createError ? <p className="field-error">{createError}</p> : <span />}
                          <Button
                            label="Save assignments"
                            icon="pi pi-save"
                            size="small"
                            onClick={() => void saveCreateAssignments()}
                            loading={saving}
                          />
                        </footer>
                      </div>
                    ) : (
                      <div className="pm-assign-placeholder">
                        <i className="pi pi-sitemap" />
                        <strong>Discipline assignment</strong>
                        <p>
                          Create the schedule on the left to load subsystems here. One engineer per discipline will apply to all selected subsystems.
                        </p>
                      </div>
                    )}
                  </section>
                </div>
              </section>
            </section>
          )}
          </section>
        </div>
      </section>

      <Dialog
        header={
          <div className="pm-edit-dialog-title">
            <span>Edit PM Schedule</span>
            {dialog.scheduleCode ? <span className="pm-edit-dialog-code">{dialog.scheduleCode}</span> : null}
          </div>
        }
        visible={dialogVisible}
        onHide={closeDialog}
        className="master-dialog pm-schedule-dialog pm-schedule-dialog--wide pm-schedule-dialog--assign"
        style={{ width: 'min(1180px, 96vw)' }}
        modal
        footer={dialogFooter}
      >
        <div className="dialog-form pm-edit-layout">
          <div className="pm-edit-layout__fields">
            <div className="dialog-form__row dialog-form__row--5">
              <div className="field">
                <label>
                  Title <span className="required">*</span>
                </label>
                <DialogIconField icon="pi pi-bookmark" invalid={!!fieldErrors.title}>
                  <InputText
                    value={dialog.title}
                    onChange={(event) => setDialog((prev) => ({ ...prev, title: event.target.value }))}
                    className="w-full"
                  />
                </DialogIconField>
                {fieldErrors.title ? <small className="field-error">{fieldErrors.title}</small> : null}
              </div>
              <div className="field">
                <label>
                  Frequency <span className="required">*</span>
                </label>
                <DialogIconField icon="pi pi-sync">
                  <Dropdown
                    value={dialog.frequencyId}
                    options={frequencyOptions}
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select frequency"
                    appendTo={document.body}
                    className="w-full"
                    disabled
                  />
                </DialogIconField>
                <small className="field-hint">Frequency is set when the schedule is created.</small>
              </div>
              <div className="field">
                <label>
                  Next Due Date <span className="required">*</span>
                </label>
                <DialogIconField icon="pi pi-calendar">
                  <InputText
                    type="date"
                    value={dialog.nextDueDate}
                    className="w-full"
                    disabled
                  />
                </DialogIconField>
                <small className="field-hint">Template due date is set at creation. Working due dates are per subsystem.</small>
              </div>
              <div className="field">
                <label>Est. Hours</label>
                <DialogIconField icon="pi pi-clock">
                  <InputNumber
                    value={dialog.estimatedHours}
                    onValueChange={(event) => setDialog((prev) => ({ ...prev, estimatedHours: event.value ?? null }))}
                    min={0}
                    minFractionDigits={0}
                    maxFractionDigits={1}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>Description</label>
                <DialogIconField icon="pi pi-align-left">
                  <InputText
                    value={dialog.description}
                    onChange={(event) => setDialog((prev) => ({ ...prev, description: event.target.value }))}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
            </div>
            {dialogError ? <p className="field-error">{dialogError}</p> : null}
          </div>

          <section className="pm-assign-pane pm-edit-layout__assign">
            <div className="pm-assign-panel">
              <AssignmentBoard
                rows={editAssignments}
                engineers={engineers}
                loading={assignmentLoading}
                disabled={saving}
                showEngineerErrors={dialogSubmitted}
                onToggle={(id, selected) => toggleAssignment(setEditAssignments, id, selected)}
                onToggleDiscipline={(disciplineId, selected) =>
                  toggleDiscipline(setEditAssignments, disciplineId, selected)
                }
                onAssignDiscipline={(disciplineId, assignedEmployeeId) =>
                  assignDiscipline(setEditAssignments, disciplineId, assignedEmployeeId)
                }
              />
            </div>
          </section>
        </div>
      </Dialog>

      <Dialog
        header={
          <div className="pm-execution-dialog__title">
            <span>Assignments</span>
            {viewDetail?.scheduleCode ? <span className="pm-execution-dialog__code">{viewDetail.scheduleCode}</span> : null}
          </div>
        }
        visible={viewVisible}
        onHide={() => {
          setViewVisible(false);
          setViewDetail(null);
        }}
        className="master-dialog pm-schedule-dialog pm-execution-dialog pm-execution-dialog--schedule"
        style={{ width: 'min(860px, 96vw)' }}
        modal
      >
        {viewLoading ? (
          <div className="pm-execution-dialog__empty">
            <i className="pi pi-spin pi-spinner" />
            Loading assignments...
          </div>
        ) : viewDetail ? (
          <div className="pm-execution-dialog__body">
            <div className="pm-execution-dialog__meta">
              <div className="pm-execution-dialog__meta-card">
                <i className="pi pi-cog" aria-hidden />
                <div>
                  <span>Equipment</span>
                  <strong>{viewDetail.equipmentName}</strong>
                </div>
              </div>
              <div className="pm-execution-dialog__meta-card">
                <i className="pi pi-flag" aria-hidden />
                <div>
                  <span>Status</span>
                  <HighlightPill
                    label={viewDetail.statusName.toUpperCase()}
                    tone={getStatusDisplayTone(viewDetail.statusName, viewDetail.nextDueDate)}
                  />
                </div>
              </div>
              <div className="pm-execution-dialog__meta-card">
                <i className="pi pi-replay" aria-hidden />
                <div>
                  <span>Frequency</span>
                  <HighlightPill label={viewDetail.frequencyName.toUpperCase()} tone={getFrequencyTone(viewDetail.frequencyName)} />
                </div>
              </div>
            </div>
            {(viewDetail.disciplines ?? []).length === 0 ? (
              <div className="pm-execution-dialog__empty">No subsystems have been assigned yet.</div>
            ) : (
              <div className="pm-execution-dialog__groups">
                {(viewDetail.disciplines ?? []).map((group) => (
                  <section key={group.disciplineId} className="pm-execution-dialog__group">
                    <header className="pm-execution-dialog__group-head">
                      <h3>{group.disciplineName}</h3>
                      <span>
                        {(group.items ?? []).length} subsystem{(group.items ?? []).length === 1 ? '' : 's'}
                      </span>
                    </header>
                    <ul>
                      {(group.items ?? []).map((item) => (
                        <li key={item.id}>
                          <div className="pm-execution-dialog__item-name">
                            <i className="pi pi-sitemap" aria-hidden />
                            <strong>{item.subsystemName}</strong>
                          </div>
                          <div className="pm-execution-dialog__item-assignee">
                            <i className="pi pi-user" aria-hidden />
                            <span>{item.assignedEmployeeLabel}</span>
                          </div>
                          <div className="pm-execution-dialog__item-due">
                            <DueDateCell nextDueDate={item.nextDueDate} dueStatus={item.dueStatus} />
                          </div>
                          <div className="pm-execution-dialog__item-due-status">
                            <DueStatusCell dueStatus={item.dueStatus} />
                          </div>
                          <div className="pm-execution-dialog__item-status">
                            <HighlightPill
                              label={item.statusName.toUpperCase()}
                              tone={getStatusDisplayTone(item.statusName, item.nextDueDate)}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Dialog>

      <PmEquipmentDetailDialog
        visible={equipmentDetailVisible}
        projectEquipmentId={equipmentDetailId}
        onHide={closeEquipmentDetail}
      />
    </div>
  );
}
