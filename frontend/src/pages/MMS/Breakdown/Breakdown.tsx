import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { MultiSelect, type MultiSelectChangeEvent } from 'primereact/multiselect';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsBreakdownService } from '@/services/mmsBreakdownService';
import { mmsMasterdataService } from '@/services/mmsMasterdataService';
import { mmsPmService } from '@/services/mmsPmService';
import type { IdLabelOption, MmsProjectHierarchy } from '@/types/mms.types';
import type { BreakdownItem, CloseBreakdownRequest } from '@/types/mmsBreakdown.types';
import { newBreakdownDialogState } from '@/types/mmsBreakdown.types';
import type { PartRequestDialogContext } from '@/types/mmsPartRequest.types';
import { MMS_STATUS_TABLE_KEY } from '@/types/mmsPm.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  buildGlobalMasterOptions,
  buildProjectOptions,
  findGlobalMaster,
  MMS_SEVERITY_TABLE_KEY,
} from '@/utils/mms/masterdataUtils';
import {
  attachBreakdownDueStatus,
  BREAKDOWN_DUE_BUCKETS,
  buildBreakdownEditDialogState,
  buildBreakdownSubsystemOptions,
  canRequestBreakdownParts,
  countBreakdownsByDueBucket,
  filterBreakdowns,
  findOpenStatusLabel,
  getBreakdownFieldErrors,
  getBreakdownStatusTone,
  getSeverityTone,
  hasBreakdownFieldErrors,
  isBreakdownClosedStatus,
  isBreakdownInProgressStatus,
  isBreakdownOpenStatus,
  toBreakdownDateTimePayload,
  truncateText,
  type BreakdownDueBucket,
} from '@/utils/mms/breakdownUtils';
import {
  buildPmScheduleEquipmentOptions,
  buildPmScheduleFacilityOptions,
  getDefaultProjectFacilityId,
  getDueDateHighlight,
  getDueStatusDisplayTone,
  type PmHighlightTone,
} from '@/utils/mms/pmScheduleUtils';
import PmEquipmentDetailDialog, { PmEquipmentInstanceCell } from '../PMSchedule/PmEquipmentDetailDialog';
import PartRequestDialog from '../PartRequest/PartRequestDialog';
import BreakdownCloseDialog from './BreakdownCloseDialog';
import BreakdownPartsDialog from './BreakdownPartsDialog';
import '../PMSchedule/PMSchedule.scss';
import './Breakdown.scss';

function HighlightPill({ label, tone }: { label: string; tone: PmHighlightTone }) {
  return <span className={`pm-pill pm-pill--${tone}`}>{label}</span>;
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

function DueDateCell({ reportedOn }: { reportedOn: string }) {
  const highlight = getDueDateHighlight(reportedOn.split(/\s+/)[0] ?? reportedOn);

  return (
    <span className={`pm-due-date pm-due-date--${highlight.tone}`}>
      <span>{reportedOn?.trim() || '—'}</span>
      {highlight.showWarning ? <i className="pi pi-exclamation-triangle" aria-hidden /> : null}
    </span>
  );
}

function DueStatusCell({ dueStatus }: { dueStatus: string }) {
  const label = dueStatus?.trim() || '—';
  return <HighlightPill label={label.toUpperCase()} tone={getDueStatusDisplayTone(label)} />;
}

const BREAKDOWN_ROWS_PER_PAGE_OPTIONS = [10, 20, 50];

export default function Breakdown() {
  const toast = useAppToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [breakdowns, setBreakdowns] = useState<BreakdownItem[]>([]);
  const [projects, setProjects] = useState<MmsProjectHierarchy[]>([]);
  const [severityOptions, setSeverityOptions] = useState<IdLabelOption[]>([]);
  const [statusOptions, setStatusOptions] = useState<IdLabelOption[]>([]);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogSubmitted, setDialogSubmitted] = useState(false);
  const [dialog, setDialog] = useState(newBreakdownDialogState());
  const [dueBucketTab, setDueBucketTab] = useState<BreakdownDueBucket | null>(null);
  const [equipmentDetailVisible, setEquipmentDetailVisible] = useState(false);
  const [equipmentDetailId, setEquipmentDetailId] = useState<number | null>(null);
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(10);
  const [subsystemOptions, setSubsystemOptions] = useState<IdLabelOption[]>([]);
  const [subsystemLoading, setSubsystemLoading] = useState(false);
  const [closeTarget, setCloseTarget] = useState<BreakdownItem | null>(null);
  const [closing, setClosing] = useState(false);
  const [partRequestContext, setPartRequestContext] = useState<PartRequestDialogContext | null>(null);
  const [partRequestVisible, setPartRequestVisible] = useState(false);
  const [partsRefreshKey, setPartsRefreshKey] = useState(0);
  const [partsTarget, setPartsTarget] = useState<BreakdownItem | null>(null);

  const fieldErrors = useMemo(
    () => (dialogSubmitted ? getBreakdownFieldErrors(dialog) : {}),
    [dialog, dialogSubmitted],
  );

  const breakdownsWithDueStatus = useMemo(() => attachBreakdownDueStatus(breakdowns), [breakdowns]);

  const dueBucketCounts = useMemo(
    () => countBreakdownsByDueBucket(breakdownsWithDueStatus),
    [breakdownsWithDueStatus],
  );

  const displayedBreakdowns = useMemo(
    () => filterBreakdowns(breakdownsWithDueStatus, dueBucketTab),
    [breakdownsWithDueStatus, dueBucketTab],
  );

  useEffect(() => {
    setTableFirst(0);
  }, [displayedBreakdowns.length, dueBucketTab]);

  const toggleDueBucketTab = useCallback((bucket: BreakdownDueBucket) => {
    setDueBucketTab((current) => (current === bucket ? null : bucket));
  }, []);

  const loadPageData = useCallback(async () => {
    setLoading(true);
    try {
      const [breakdownResponse, globalMasters, projectMasters] = await Promise.all([
        mmsBreakdownService.getBreakdowns(),
        mmsMasterdataService.getGlobalMasters(),
        mmsMasterdataService.getProjectMasters(),
      ]);

      setBreakdowns(breakdownResponse.breakdowns ?? []);
      setProjects(projectMasters.projects ?? []);

      const severityMaster = findGlobalMaster(globalMasters.masters ?? [], MMS_SEVERITY_TABLE_KEY);
      const statusMaster = findGlobalMaster(globalMasters.masters ?? [], MMS_STATUS_TABLE_KEY);

      setSeverityOptions(buildGlobalMasterOptions(severityMaster?.data ?? []));
      setStatusOptions(buildGlobalMasterOptions(statusMaster?.data ?? []));
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load breakdown logs.'), 'Error');
      setBreakdowns([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadPageData();
  }, [loadPageData]);

  const openStatusLabel = useMemo(() => findOpenStatusLabel(statusOptions), [statusOptions]);
  const projectOptions = useMemo(() => buildProjectOptions(projects), [projects]);

  const projectFacilityOptions = useMemo(
    () => buildPmScheduleFacilityOptions(projects, dialog.projectId),
    [dialog.projectId, projects],
  );

  const projectEquipmentOptions = useMemo(
    () => buildPmScheduleEquipmentOptions(projects, dialog.projectId, dialog.projectFacilityId),
    [dialog.projectFacilityId, dialog.projectId, projects],
  );

  useEffect(() => {
    if (!dialogVisible || dialog.projectEquipmentId == null) {
      setSubsystemOptions([]);
      setSubsystemLoading(false);
      return;
    }

    let cancelled = false;
    setSubsystemLoading(true);

    void mmsPmService
      .getEquipmentSubsystems(dialog.projectEquipmentId)
      .then((response) => {
        if (cancelled) {
          return;
        }

        setSubsystemOptions(buildBreakdownSubsystemOptions(response.disciplines ?? []));
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setSubsystemOptions([]);
        toast.error(getHttpErrorMessage(error, 'Failed to load equipment subsystems.'), 'Error');
      })
      .finally(() => {
        if (!cancelled) {
          setSubsystemLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dialog.projectEquipmentId, dialogVisible, toast]);

  const openAddDialog = useCallback(() => {
    setDialog(newBreakdownDialogState());
    setDialogSubmitted(false);
    setDialogVisible(true);
  }, []);

  const openEditDialog = useCallback(
    (row: BreakdownItem) => {
      if (!isBreakdownOpenStatus(row.statusName)) {
        toast.warn('Only breakdown logs with Open status can be edited.', 'Not allowed');
        return;
      }

      setDialog(buildBreakdownEditDialogState(row, projects));
      setDialogSubmitted(false);
      setDialogVisible(true);
    },
    [projects, toast],
  );

  const closeDialog = useCallback(() => {
    setDialogVisible(false);
    setDialogSubmitted(false);
  }, []);

  const openEquipmentDetail = useCallback((projectEquipmentId: number) => {
    setEquipmentDetailId(projectEquipmentId);
    setEquipmentDetailVisible(true);
  }, []);

  const closeEquipmentDetail = useCallback(() => {
    setEquipmentDetailVisible(false);
    setEquipmentDetailId(null);
  }, []);

  const deleteBreakdown = useCallback(
    (row: BreakdownItem) => {
      if (!isBreakdownOpenStatus(row.statusName)) {
        toast.warn('Only breakdown logs with Open status can be deleted.', 'Not allowed');
        return;
      }

      confirmDialog({
        group: 'breakdown-delete',
        header: 'Delete Breakdown',
        message: (
          <div className="delete-warning">
            <p className="delete-warning__lead">
              Delete breakdown log <span className="delete-warning__type">{row.breakdownCode}</span>{' '}
              for <span className="delete-warning__name">{row.equipmentName}</span>?
            </p>
            <p className="delete-warning__note">This will also remove linked subsystem items. This action cannot be undone.</p>
          </div>
        ),
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Delete',
        rejectLabel: 'Cancel',
        acceptClassName: 'p-button-danger',
        accept: async () => {
          try {
            const response = await mmsBreakdownService.deleteBreakdown(row.id);
            if (!isApiSuccess(response)) {
              toast.error(getApiMessage(response, 'Failed to delete breakdown log.'), 'Delete failed');
              return;
            }

            toast.success(getApiMessage(response, 'Breakdown log deleted successfully.'), 'Success');
            await loadPageData();
          } catch (error) {
            toast.error(getHttpErrorMessage(error, 'Failed to delete breakdown log.'), 'Error');
          }
        },
      });
    },
    [loadPageData, toast],
  );

  const startBreakdown = useCallback(
    (row: BreakdownItem) => {
      if (!isBreakdownOpenStatus(row.statusName)) {
        toast.warn('Only breakdown logs with Open status can be started.', 'Not allowed');
        return;
      }

      confirmDialog({
        group: 'breakdown-start',
        header: 'Start Breakdown',
        message: `Start work on breakdown "${row.breakdownCode}" for ${row.equipmentName}? Status will change to In Progress.`,
        icon: 'pi pi-play',
        acceptLabel: 'Start',
        rejectLabel: 'Cancel',
        accept: async () => {
          try {
            const response = await mmsBreakdownService.startBreakdown(row.id);
            if (!isApiSuccess(response)) {
              toast.error(getApiMessage(response, 'Failed to start breakdown log.'), 'Start failed');
              return;
            }

            toast.success(getApiMessage(response, 'Breakdown started successfully.'), 'Success');
            await loadPageData();
          } catch (error) {
            toast.error(getHttpErrorMessage(error, 'Failed to start breakdown log.'), 'Error');
          }
        },
      });
    },
    [loadPageData, toast],
  );

  const closeBreakdownDialog = useCallback(() => {
    setCloseTarget(null);
  }, []);

  const openPartRequest = useCallback((row: BreakdownItem) => {
    if (!canRequestBreakdownParts(row.statusName)) {
      toast.warn('Parts can only be requested for Open or In Progress breakdowns.', 'Not allowed');
      return;
    }

    const subsystems = (row.subsystems ?? []).map((item) => ({
      id: item.projectSubsystemId,
      name: item.subsystemName,
    }));

    if (subsystems.length === 0) {
      toast.warn('This breakdown has no subsystems to request parts against.', 'Not allowed');
      return;
    }

    setPartRequestContext({
      requestFrom: 'BREAKDOWN',
      parentId: row.id,
      parentCode: row.breakdownCode,
      equipmentName: row.equipmentName,
      subsystems,
    });
    setPartRequestVisible(true);
  }, [toast]);

  const closePartRequest = useCallback(() => {
    setPartRequestVisible(false);
    setPartRequestContext(null);
  }, []);

  const openPartsView = useCallback((row: BreakdownItem) => {
    setPartsTarget(row);
  }, []);

  const closePartsView = useCallback(() => {
    setPartsTarget(null);
  }, []);

  const handlePartRequestSubmitted = useCallback(() => {
    setPartsRefreshKey((current) => current + 1);

    if (closeTarget != null) {
      return;
    }

    const parentId = partRequestContext?.parentId;
    if (parentId == null) {
      return;
    }

    const row = breakdowns.find((item) => item.id === parentId) ?? partsTarget;
    if (row) {
      setPartsTarget(row);
    }
  }, [breakdowns, closeTarget, partRequestContext?.parentId, partsTarget]);

  const openCloseDialog = useCallback((row: BreakdownItem) => {
    if (!isBreakdownInProgressStatus(row.statusName)) {
      toast.warn('Only breakdown logs with In Progress status can be closed.', 'Not allowed');
      return;
    }

    setCloseTarget(row);
  }, [toast]);

  const submitCloseBreakdown = useCallback(
    async (payload: CloseBreakdownRequest) => {
      if (closeTarget == null) {
        return false;
      }

      setClosing(true);
      try {
        const response = await mmsBreakdownService.closeBreakdown(closeTarget.id, payload);
        if (!isApiSuccess(response)) {
          toast.error(getApiMessage(response, 'Failed to close breakdown log.'), 'Close failed');
          return false;
        }

        toast.success(getApiMessage(response, 'Breakdown closed successfully.'), 'Success');
        setCloseTarget(null);
        await loadPageData();
        return true;
      } catch (error) {
        toast.error(getHttpErrorMessage(error, 'Failed to close breakdown log.'), 'Error');
        return false;
      } finally {
        setClosing(false);
      }
    },
    [closeTarget, loadPageData, toast],
  );

  const saveBreakdown = useCallback(async () => {
    setDialogSubmitted(true);

    const errors = getBreakdownFieldErrors(dialog);
    if (hasBreakdownFieldErrors(errors)) {
      toast.warn('Please fill all mandatory fields.', 'Validation');
      return;
    }

    const occurredOn = toBreakdownDateTimePayload(dialog.occurredOn);
    if (!occurredOn) {
      toast.warn('Please fill all mandatory fields.', 'Validation');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        severityId: dialog.severityId!,
        failureDescription: dialog.failureDescription.trim(),
        assignedTo: dialog.assignedTo.trim() || undefined,
        remarks: dialog.remarks.trim() || undefined,
        occurredOn,
        projectSubsystemIds: dialog.projectSubsystemIds,
      };

      const response =
        dialog.mode === 'edit' && dialog.breakdownId != null
          ? await mmsBreakdownService.updateBreakdown(dialog.breakdownId, payload)
          : await mmsBreakdownService.saveBreakdown({
              projectEquipmentId: dialog.projectEquipmentId!,
              ...payload,
            });

      if (!isApiSuccess(response)) {
        toast.error(
          getApiMessage(
            response,
            dialog.mode === 'edit' ? 'Failed to update breakdown log.' : 'Failed to log breakdown.',
          ),
          'Save failed',
        );
        return;
      }

      toast.success(
        getApiMessage(
          response,
          dialog.mode === 'edit' ? 'Breakdown log updated successfully.' : 'Breakdown logged successfully.',
        ),
        'Success',
      );
      closeDialog();
      await loadPageData();
    } catch (error) {
      toast.error(
        getHttpErrorMessage(error, dialog.mode === 'edit' ? 'Failed to update breakdown log.' : 'Failed to log breakdown.'),
        'Error',
      );
    } finally {
      setSaving(false);
    }
  }, [closeDialog, dialog, loadPageData, toast]);

  const isEditMode = dialog.mode === 'edit';

  const breakdownActionsBody = (row: BreakdownItem) => {
    const canModify = isBreakdownOpenStatus(row.statusName);
    const canStart = canModify;
    const canRequest = canRequestBreakdownParts(row.statusName);
    const canClose = isBreakdownInProgressStatus(row.statusName);
    const canViewResolution = isBreakdownClosedStatus(row.statusName);
    const canViewDetails = canRequest || canViewResolution;

    return (
      <div className="schedule-row-actions">
        <button
          type="button"
          className={`icon-action edit${canModify ? '' : ' disabled'}`}
          disabled={!canModify}
          title={canModify ? 'Edit breakdown' : 'Only Open breakdowns can be edited'}
          onClick={() => openEditDialog(row)}
        >
          <i className="pi pi-pen-to-square" />
        </button>
        <button
          type="button"
          className={`icon-action delete${canModify ? '' : ' disabled'}`}
          disabled={!canModify}
          title={canModify ? 'Delete breakdown' : 'Only Open breakdowns can be deleted'}
          onClick={() => deleteBreakdown(row)}
        >
          <i className="pi pi-trash" />
        </button>
        <button
          type="button"
          className={`icon-action view${canViewDetails ? '' : ' disabled'}`}
          disabled={!canViewDetails}
          title={
            canViewResolution
              ? 'View resolution and part request details'
              : canViewDetails
                ? 'View requested parts'
                : 'Details are available after parts are requested or the breakdown is closed'
          }
          onClick={() => openPartsView(row)}
        >
          <i className="pi pi-history" />
        </button>
        <button
          type="button"
          className={`pm-execute-btn breakdown-start-btn${canStart ? '' : ' pm-execute-btn--disabled'}`}
          disabled={!canStart}
          title={canStart ? 'Start breakdown' : 'Only Open breakdowns can be started'}
          onClick={() => startBreakdown(row)}
        >
          Start
        </button>
        <button
          type="button"
          className={`pm-execute-btn breakdown-request-btn${canRequest ? '' : ' pm-execute-btn--disabled'}`}
          disabled={!canRequest}
          title={canRequest ? 'Request parts' : 'Parts can only be requested for Open or In Progress breakdowns'}
          onClick={() => openPartRequest(row)}
        >
          Request
        </button>
        <button
          type="button"
          className={`pm-execute-btn breakdown-close-btn${canClose ? '' : ' pm-execute-btn--disabled'}`}
          disabled={!canClose}
          title={canClose ? 'Close breakdown' : 'Only In Progress breakdowns can be closed'}
          onClick={() => openCloseDialog(row)}
        >
          Close
        </button>
      </div>
    );
  };

  const dialogFooter = (
    <div className="dialog-footer">
      <Button label="Cancel" icon="pi pi-times" severity="secondary" outlined disabled={saving} onClick={closeDialog} />
      <Button
        label={dialog.mode === 'edit' ? 'Update' : 'Save'}
        icon="pi pi-check"
        loading={saving}
        onClick={() => void saveBreakdown()}
      />
    </div>
  );

  return (
    <div className="pm-schedule-root breakdown-screen">
      <ConfirmDialog group="breakdown-delete" draggable={false} />
      <ConfirmDialog group="breakdown-start" draggable={false} />
      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-exclamation-circle" />
            </div>
            <div className="page-header__text">
              <h1>Breakdown Logs</h1>
              <p>Log equipment breakdowns and affected subsystems. New records default to Open status.</p>
            </div>
            <div className="page-header__actions">
              <div className="count-tab" title="Total breakdown logs">
                <span className="count-tab__icon">
                  <i className="pi pi-list" />
                </span>
                <div className="count-tab__meta">
                  <span className="count-tab__label">Breakdowns</span>
                  <strong className="count-tab__value">{breakdowns.length}</strong>
                </div>
              </div>
            </div>
          </header>

          <section className="pm-workspace">
            <header className="pm-workspace__header">
              <div className="pm-screen-tabs">
                <Button
                  label="Add"
                  icon="pi pi-plus"
                  size="small"
                  severity="secondary"
                  className="pm-white-btn"
                  onClick={openAddDialog}
                />
              </div>

              <div className="pm-due-tabs" role="tablist" aria-label="Due status quick filters">
                {BREAKDOWN_DUE_BUCKETS.map((bucket) => {
                  const isActive = dueBucketTab === bucket;
                  const toneClass =
                    bucket === 'Overdue'
                      ? 'pm-due-tab--overdue'
                      : bucket === 'Due Today'
                        ? 'pm-due-tab--today'
                        : 'pm-due-tab--closed';

                  return (
                    <button
                      key={bucket}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`pm-due-tab ${toneClass}${isActive ? ' pm-due-tab--active' : ''}`}
                      onClick={() => toggleDueBucketTab(bucket)}
                    >
                      <span className="pm-due-tab__label">{bucket}</span>
                      <span className="pm-due-tab__count">{dueBucketCounts[bucket]}</span>
                    </button>
                  );
                })}
              </div>
            </header>

            <section className="pm-workspace__body">
              <div className="table-wrap">
                <DataTable
                  value={displayedBreakdowns}
                  loading={loading}
                  className="compact-table pm-schedule-table breakdown-table"
                  paginator
                  first={tableFirst}
                  rows={tableRows}
                  rowsPerPageOptions={BREAKDOWN_ROWS_PER_PAGE_OPTIONS}
                  paginatorTemplate="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
                  currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                  onPage={(event) => {
                    setTableFirst(event.first ?? 0);
                    setTableRows(event.rows ?? 10);
                  }}
                  showGridlines
                  emptyMessage="No breakdown logs found."
                  dataKey="id"
                >
                  <Column
                    header="#"
                    headerClassName="col-index"
                    bodyClassName="col-index"
                    body={(_, options) => (options.rowIndex ?? 0) + 1}
                  />
                  <Column field="breakdownCode" header="Breakdown Code" />
                  <Column
                    header="Equipment"
                    body={(row: BreakdownItem) => (
                      <PmEquipmentInstanceCell
                        name={row.equipmentName}
                        onOpen={() => openEquipmentDetail(row.projectEquipmentId)}
                      />
                    )}
                    bodyClassName="equipment-instance-cell"
                  />
                  <Column
                    header="Subsystems"
                    body={(row: BreakdownItem) => (
                      <span className="pm-assigned-summary" title={row.subsystemSummary}>
                        {row.subsystemCount > 0
                          ? `${row.subsystemCount} item${row.subsystemCount === 1 ? '' : 's'} · ${truncateText(row.subsystemSummary, 48)}`
                          : '—'}
                      </span>
                    )}
                  />
                  <Column
                    header="Failure Description"
                    body={(row: BreakdownItem) => (
                      <span className="breakdown-description" title={row.failureDescription}>
                        {truncateText(row.failureDescription)}
                      </span>
                    )}
                  />
                  <Column
                    header="Severity"
                    body={(row: BreakdownItem) => (
                      <HighlightPill label={row.severityName.trim().toUpperCase()} tone={getSeverityTone(row.severityName)} />
                    )}
                  />
                  <Column field="reportedOn" header="Reported On" body={(row: BreakdownItem) => <DueDateCell reportedOn={row.reportedOn} />} />
                  <Column header="Occurred On" body={(row: BreakdownItem) => row.occurredOn?.trim() || '—'} />
                  <Column header="Actual Start" body={(row: BreakdownItem) => row.actualStartTime?.trim() || '—'} />
                  <Column header="Actual End" body={(row: BreakdownItem) => row.actualEndTime?.trim() || '—'} />
                  <Column
                    header="Status"
                    body={(row: BreakdownItem) => (
                      <HighlightPill label={row.statusName.trim().toUpperCase()} tone={getBreakdownStatusTone(row.statusName)} />
                    )}
                  />
                  <Column
                    header="Due Status"
                    body={(row: BreakdownItem) => <DueStatusCell dueStatus={row.dueStatus ?? '—'} />}
                  />
                  <Column
                    header="Assigned To"
                    body={(row: BreakdownItem) => row.assignedTo?.trim() || '—'}
                  />
                  <Column
                    header="Actions"
                    headerClassName="col-actions"
                    bodyClassName="actions"
                    body={breakdownActionsBody}
                  />
                </DataTable>
              </div>
            </section>
          </section>
        </div>
      </section>

      <Dialog
        header={dialog.mode === 'edit' ? 'Edit Breakdown' : 'Log Breakdown'}
        visible={dialogVisible}
        onHide={closeDialog}
        className="master-dialog pm-schedule-dialog breakdown-dialog"
        style={{ width: 'min(720px, 95vw)' }}
        contentStyle={{ overflow: 'hidden' }}
        modal
        draggable={false}
        blockScroll
        footer={dialogFooter}
      >
        <div className="dialog-form breakdown-dialog__form">
          {isEditMode ? (
            <div className="field">
              <label>Breakdown Code</label>
              <DialogIconField icon="pi pi-hashtag">
                <InputText value={dialog.breakdownCode} readOnly disabled className="w-full" />
              </DialogIconField>
            </div>
          ) : null}

          <div className="field">
            <label>
              Project / Plant {!isEditMode ? <span className="required">*</span> : null}
            </label>
            <small className="field-hint field-hint--block">
              Select project, facility, equipment instance, and one or more subsystems.
            </small>
            <DialogIconField icon="pi pi-briefcase" invalid={!!fieldErrors.projectId}>
              <Dropdown
                value={dialog.projectId}
                options={projectOptions}
                onChange={(event) => {
                  const projectId = event.value ?? null;
                  setDialog((prev) => ({
                    ...prev,
                    projectId,
                    projectFacilityId: getDefaultProjectFacilityId(projects, projectId),
                    projectEquipmentId: null,
                    projectSubsystemIds: [],
                  }));
                }}
                optionLabel="label"
                optionValue="value"
                placeholder="Select project / plant"
                filter
                disabled={isEditMode}
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.projectId ? <small className="field-error">{fieldErrors.projectId}</small> : null}
          </div>

          <div className="field">
            <label>
              Facility Instance {!isEditMode ? <span className="required">*</span> : null}
            </label>
            <DialogIconField icon="pi pi-building" invalid={!!fieldErrors.projectFacilityId}>
              <Dropdown
                value={dialog.projectFacilityId}
                options={projectFacilityOptions}
                onChange={(event) => {
                  const projectFacilityId = event.value ?? null;
                  setDialog((prev) => ({
                    ...prev,
                    projectFacilityId,
                    projectEquipmentId: null,
                    projectSubsystemIds: [],
                  }));
                }}
                optionLabel="label"
                optionValue="value"
                placeholder="Select facility instance"
                filter
                disabled={isEditMode || dialog.projectId == null}
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.projectFacilityId ? (
              <small className="field-error">{fieldErrors.projectFacilityId}</small>
            ) : null}
          </div>

          <div className="field">
            <label>
              Equipment Instance {!isEditMode ? <span className="required">*</span> : null}
            </label>
            <DialogIconField icon="pi pi-cog" invalid={!!fieldErrors.projectEquipmentId}>
              <Dropdown
                value={dialog.projectEquipmentId}
                options={projectEquipmentOptions}
                onChange={(event) =>
                  setDialog((prev) => ({
                    ...prev,
                    projectEquipmentId: event.value ?? null,
                    projectSubsystemIds: [],
                  }))
                }
                optionLabel="label"
                optionValue="value"
                placeholder="Select equipment instance"
                filter
                disabled={isEditMode || dialog.projectFacilityId == null}
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.projectEquipmentId ? (
              <small className="field-error">{fieldErrors.projectEquipmentId}</small>
            ) : null}
          </div>

          <div className="field">
            <label>
              Subsystems <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-sitemap" invalid={!!fieldErrors.projectSubsystemIds}>
              <MultiSelect
                value={dialog.projectSubsystemIds}
                options={subsystemOptions}
                onChange={(event: MultiSelectChangeEvent) =>
                  setDialog((prev) => ({
                    ...prev,
                    projectSubsystemIds: (event.value as number[]) ?? [],
                  }))
                }
                optionLabel="label"
                optionValue="value"
                placeholder={
                  dialog.projectEquipmentId == null
                    ? 'Select equipment instance first'
                    : subsystemLoading
                      ? 'Loading subsystems...'
                      : subsystemOptions.length === 0
                        ? 'No subsystems for this equipment'
                        : 'Select subsystems'
                }
                filter
                display="chip"
                disabled={dialog.projectEquipmentId == null || subsystemLoading || subsystemOptions.length === 0}
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.projectSubsystemIds ? (
              <small className="field-error">{fieldErrors.projectSubsystemIds}</small>
            ) : (
              <small className="field-hint">At least one subsystem of the selected equipment is required.</small>
            )}
          </div>

          <div className="field">
            <label>
              Breakdown Occurred On <span className="required">*</span>
            </label>
            <small className="field-hint field-hint--block">
              Reported On stays the time this log is saved. Select when the breakdown actually happened.
            </small>
            <DialogIconField icon="pi pi-calendar" invalid={!!fieldErrors.occurredOn}>
              <Calendar
                value={dialog.occurredOn}
                onChange={(event) =>
                  setDialog((prev) => ({
                    ...prev,
                    occurredOn: event.value instanceof Date ? event.value : null,
                  }))
                }
                showTime
                hourFormat="24"
                dateFormat="dd M yy"
                placeholder="Select date and time"
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.occurredOn ? <small className="field-error">{fieldErrors.occurredOn}</small> : null}
          </div>

          <div className="field">
            <label>
              Failure Description <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-align-left" textarea invalid={!!fieldErrors.failureDescription}>
              <InputTextarea
                value={dialog.failureDescription}
                onChange={(event) => setDialog((prev) => ({ ...prev, failureDescription: event.target.value }))}
                placeholder="Describe the failure, symptoms, or observed issue"
                rows={4}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.failureDescription ? (
              <small className="field-error">{fieldErrors.failureDescription}</small>
            ) : null}
          </div>

          <div className="field">
            <label>
              Severity <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-exclamation-triangle" invalid={!!fieldErrors.severityId}>
              <Dropdown
                value={dialog.severityId}
                options={severityOptions}
                onChange={(event) => setDialog((prev) => ({ ...prev, severityId: event.value ?? null }))}
                optionLabel="label"
                optionValue="value"
                placeholder="Select severity"
                filter
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.severityId ? <small className="field-error">{fieldErrors.severityId}</small> : null}
          </div>

          <div className="field">
            <label>Assigned To</label>
            <DialogIconField icon="pi pi-user">
              <InputText
                value={dialog.assignedTo}
                onChange={(event) => setDialog((prev) => ({ ...prev, assignedTo: event.target.value }))}
                placeholder="Optional assignee"
                className="w-full"
              />
            </DialogIconField>
          </div>

          <div className="field">
            <label>Remarks</label>
            <DialogIconField icon="pi pi-comment" textarea>
              <InputTextarea
                value={dialog.remarks}
                onChange={(event) => setDialog((prev) => ({ ...prev, remarks: event.target.value }))}
                placeholder="Optional remarks"
                rows={2}
                className="w-full"
              />
            </DialogIconField>
          </div>

          {!isEditMode ? (
            <div className="field breakdown-default-status">
              <label>Default Status</label>
              <HighlightPill label={openStatusLabel.toUpperCase()} tone="orange" />
              <small className="field-hint">New breakdown logs are created with Open status.</small>
            </div>
          ) : null}
        </div>
      </Dialog>

      <PmEquipmentDetailDialog
        visible={equipmentDetailVisible}
        projectEquipmentId={equipmentDetailId}
        onHide={closeEquipmentDetail}
      />

      <BreakdownCloseDialog
        visible={closeTarget != null}
        breakdown={closeTarget}
        saving={closing}
        partsRefreshKey={partsRefreshKey}
        onHide={closeBreakdownDialog}
        onRequestPart={() => {
          if (closeTarget) {
            openPartRequest(closeTarget);
          }
        }}
        onSubmit={submitCloseBreakdown}
      />

      <BreakdownPartsDialog
        visible={partsTarget != null && closeTarget == null}
        breakdown={partsTarget}
        partsRefreshKey={partsRefreshKey}
        canRequest={partsTarget != null && canRequestBreakdownParts(partsTarget.statusName)}
        onHide={closePartsView}
        onRequestPart={() => {
          if (partsTarget) {
            openPartRequest(partsTarget);
          }
        }}
      />

      <PartRequestDialog
        visible={partRequestVisible}
        context={partRequestContext}
        onHide={closePartRequest}
        onSubmitted={handlePartRequestSubmitted}
      />
    </div>
  );
}
