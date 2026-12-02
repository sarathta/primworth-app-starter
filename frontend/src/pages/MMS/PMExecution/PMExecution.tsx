import { useCallback, useEffect, useState } from 'react';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsPmService } from '@/services/mmsPmService';
import type { PmAssignedSchedule, PmAssignedScheduleItem } from '@/types/mmsPmExecution.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  canStartAssignedItem,
  canStartAssignedSchedule,
  formatEstimatedHours,
  getDueDateHighlight,
  getDueStatusDisplayTone,
  getFrequencyTone,
  getStatusDisplayTone,
  groupAssignedItemsByDiscipline,
  type PmHighlightTone,
} from '@/utils/mms/pmExecutionUtils';
import PmEquipmentDetailDialog, { PmEquipmentInstanceCell } from '../PMSchedule/PmEquipmentDetailDialog';
import PmExecutionHistoryDialog from './PmExecutionHistoryDialog';
import '../PMSchedule/PMSchedule.scss';
import './PMExecution.scss';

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

const PM_EXECUTION_ROWS_PER_PAGE_OPTIONS = [10, 20, 50];

export default function PMExecution({ embedded = false }: { embedded?: boolean }) {
  const toast = useAppToast();

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [schedules, setSchedules] = useState<PmAssignedSchedule[]>([]);
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(10);
  const [equipmentDetailVisible, setEquipmentDetailVisible] = useState(false);
  const [equipmentDetailId, setEquipmentDetailId] = useState<number | null>(null);
  const [viewVisible, setViewVisible] = useState(false);
  const [viewSchedule, setViewSchedule] = useState<PmAssignedSchedule | null>(null);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historySchedule, setHistorySchedule] = useState<PmAssignedSchedule | null>(null);

  const loadPageData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await mmsPmService.getAssignedSchedules();
      setSchedules(response.schedules ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load assigned PM schedules.'));
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadPageData();
  }, [loadPageData]);

  const refreshAfterStart = useCallback(async () => {
    const response = await mmsPmService.getAssignedSchedules();
    const nextSchedules = response.schedules ?? [];
    setSchedules(nextSchedules);

    setViewSchedule((current) => {
      if (!current) {
        return current;
      }

      return nextSchedules.find((schedule) => schedule.id === current.id) ?? current;
    });
  }, []);

  const startScheduleExecution = useCallback(
    (row: PmAssignedSchedule) => {
      if (!canStartAssignedSchedule(row)) {
        toast.warn('There are no Due Today or Overdue subsystems assigned to start.', 'Not allowed');
        return;
      }

      confirmDialog({
        group: 'pm-execution-start',
        header: 'Start execution',
        message: `Start execution for all Due Today and Overdue subsystems assigned to you on ${row.scheduleCode}?`,
        icon: 'pi pi-play',
        acceptLabel: 'Start Execute',
        rejectLabel: 'Cancel',
        accept: async () => {
          setStarting(true);
          try {
            const response = await mmsPmService.startAssignedExecution(row.id);
            if (!isApiSuccess(response)) {
              toast.error(getApiMessage(response, 'Failed to start PM execution.'), 'Start failed');
              return;
            }

            toast.success(getApiMessage(response, 'PM execution started for assigned subsystems.'));
            await refreshAfterStart();
          } catch (error) {
            toast.error(getHttpErrorMessage(error, 'Failed to start PM execution.'));
          } finally {
            setStarting(false);
          }
        },
      });
    },
    [refreshAfterStart, toast],
  );

  const startItemExecution = useCallback(
    (schedule: PmAssignedSchedule, item: PmAssignedScheduleItem) => {
      if (!canStartAssignedItem(item)) {
        toast.warn('Only Due Today and Overdue subsystems can be started.', 'Not allowed');
        return;
      }

      confirmDialog({
        group: 'pm-execution-start',
        header: 'Start subsystem execution',
        message: `Start execution for ${item.subsystemName} on ${schedule.scheduleCode}?`,
        icon: 'pi pi-play',
        acceptLabel: 'Start Execute',
        rejectLabel: 'Cancel',
        accept: async () => {
          setStarting(true);
          try {
            const response = await mmsPmService.startAssignedItem(item.id);
            if (!isApiSuccess(response)) {
              toast.error(getApiMessage(response, 'Failed to start subsystem execution.'), 'Start failed');
              return;
            }

            toast.success(getApiMessage(response, 'Subsystem execution started.'));
            await refreshAfterStart();
          } catch (error) {
            toast.error(getHttpErrorMessage(error, 'Failed to start subsystem execution.'));
          } finally {
            setStarting(false);
          }
        },
      });
    },
    [refreshAfterStart, toast],
  );

  const openEquipmentDetail = useCallback((projectEquipmentId: number) => {
    setEquipmentDetailId(projectEquipmentId);
    setEquipmentDetailVisible(true);
  }, []);

  const closeEquipmentDetail = useCallback(() => {
    setEquipmentDetailVisible(false);
    setEquipmentDetailId(null);
  }, []);

  const openViewDialog = useCallback((row: PmAssignedSchedule) => {
    setViewSchedule(row);
    setViewVisible(true);
  }, []);

  const closeViewDialog = useCallback(() => {
    setViewVisible(false);
    setViewSchedule(null);
  }, []);

  const openHistoryDialog = useCallback((row: PmAssignedSchedule) => {
    setHistorySchedule(row);
    setHistoryVisible(true);
  }, []);

  const closeHistoryDialog = useCallback(() => {
    setHistoryVisible(false);
    setHistorySchedule(null);
  }, []);

  const scheduleActionsBody = (row: PmAssignedSchedule) => {
    return (
      <div className="schedule-row-actions">
        <button
          type="button"
          className="icon-action view"
          title="View previous checklist and part requests"
          onClick={() => openHistoryDialog(row)}
        >
          <i className="pi pi-history" />
        </button>
        <button type="button" className="pm-execute-btn" title="Open assigned subsystems" onClick={() => openViewDialog(row)}>
          <i className="pi pi-play" />
          Execute
        </button>
      </div>
    );
  };

  const viewGroups = viewSchedule ? groupAssignedItemsByDiscipline(viewSchedule.items ?? []) : [];

  return (
    <div className={embedded ? 'pm-execution-root pm-execution-root--embedded' : 'pm-schedule-root pm-execution-root'}>
      <ConfirmDialog group="pm-execution-start" draggable={false} className="pm-schedule-delete-confirm" />
      <div className="table-wrap">
                <DataTable
                  value={schedules}
                  loading={loading}
                  className="compact-table pm-schedule-table"
                  paginator
                  first={tableFirst}
                  rows={tableRows}
                  rowsPerPageOptions={PM_EXECUTION_ROWS_PER_PAGE_OPTIONS}
                  paginatorTemplate="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
                  currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                  onPage={(event) => {
                    setTableFirst(event.first ?? 0);
                    setTableRows(event.rows ?? 10);
                  }}
                  showGridlines
                  emptyMessage="No PM schedules are assigned to you."
                  dataKey="id"
                >
                  <Column header="#" headerClassName="col-index" bodyClassName="col-index" body={(_, options) => (options.rowIndex ?? 0) + 1} />
                  <Column field="scheduleCode" header="Schedule Code" />
                  <Column field="title" header="Title" />
                  <Column
                    header="Equipment"
                    body={(row: PmAssignedSchedule) => (
                      <PmEquipmentInstanceCell
                        name={row.equipmentName}
                        onOpen={() => openEquipmentDetail(row.projectEquipmentId)}
                      />
                    )}
                    bodyClassName="equipment-instance-cell"
                  />
                  <Column header="Frequency" body={(row: PmAssignedSchedule) => <FrequencyCell name={row.frequencyName} />} />
                  <Column header="Est. Hrs" body={(row: PmAssignedSchedule) => <EstimatedHoursCell value={row.estimatedHours} />} />
                  <Column
                    header="Status"
                    body={(row: PmAssignedSchedule) => <StatusCell name={row.statusName} nextDueDate={row.nextDueDate} />}
                  />
                  <Column
                    header="Assigned"
                    body={(row: PmAssignedSchedule) => (
                      <span className="pm-assigned-summary">
                        {row.itemCount} subsystem{row.itemCount === 1 ? '' : 's'}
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

      <Dialog
        header={
          <div className="pm-execution-dialog__title">
            <span>Assigned subsystems</span>
            {viewSchedule?.scheduleCode ? <span className="pm-execution-dialog__code">{viewSchedule.scheduleCode}</span> : null}
          </div>
        }
        visible={viewVisible}
        onHide={closeViewDialog}
        className="master-dialog pm-schedule-dialog pm-execution-dialog"
        style={{ width: 'min(780px, 96vw)' }}
        modal
        footer={
          viewSchedule ? (
            <div className="pm-execution-dialog__footer">
              <button
                type="button"
                className={`pm-execute-btn${canStartAssignedSchedule(viewSchedule) ? '' : ' pm-execute-btn--disabled'}`}
                disabled={!canStartAssignedSchedule(viewSchedule) || starting}
                title={
                  canStartAssignedSchedule(viewSchedule)
                    ? 'Start all Due Today and Overdue subsystems'
                    : 'Only Due Today and Overdue Open subsystems can be started'
                }
                onClick={() => startScheduleExecution(viewSchedule)}
              >
                <i className="pi pi-play" />
                Start All
              </button>
            </div>
          ) : null
        }
      >
        {viewSchedule ? (
          <div className="pm-execution-dialog__body">
            <div className="pm-execution-dialog__meta">
              <div className="pm-execution-dialog__meta-card">
                <i className="pi pi-cog" aria-hidden />
                <div>
                  <span>Equipment</span>
                  <strong>{viewSchedule.equipmentName}</strong>
                </div>
              </div>
              <div className="pm-execution-dialog__meta-card">
                <i className="pi pi-flag" aria-hidden />
                <div>
                  <span>Status</span>
                  <HighlightPill label={viewSchedule.statusName.toUpperCase()} tone={getStatusDisplayTone(viewSchedule.statusName, viewSchedule.nextDueDate)} />
                </div>
              </div>
            </div>

            {viewGroups.length === 0 ? (
              <div className="pm-execution-dialog__empty">No subsystems are assigned to you on this schedule.</div>
            ) : (
              <div className="pm-execution-dialog__groups">
                {viewGroups.map((group) => (
                  <section key={group.disciplineId} className="pm-execution-dialog__group">
                    <header className="pm-execution-dialog__group-head">
                      <h3>{group.disciplineName}</h3>
                      <span>
                        {group.items.length} subsystem{group.items.length === 1 ? '' : 's'}
                      </span>
                    </header>
                    <ul>
                      {group.items.map((item) => {
                        const canStart = canStartAssignedItem(item);

                        return (
                          <li key={item.id}>
                            <div className="pm-execution-dialog__item-name">
                              <i className="pi pi-sitemap" aria-hidden />
                              <strong>{item.subsystemName}</strong>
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
                            <button
                              type="button"
                              className={`pm-execute-btn${canStart ? '' : ' pm-execute-btn--disabled'}`}
                              disabled={!canStart || starting}
                              title={canStart ? `Start ${item.subsystemName}` : 'Only Due Today and Overdue Open subsystems can be started'}
                              onClick={() => startItemExecution(viewSchedule, item)}
                            >
                              <i className="pi pi-play" />
                              Start Execute
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Dialog>

      <PmExecutionHistoryDialog
        visible={historyVisible}
        schedule={historySchedule}
        onHide={closeHistoryDialog}
      />

      <PmEquipmentDetailDialog
        visible={equipmentDetailVisible}
        projectEquipmentId={equipmentDetailId}
        onHide={closeEquipmentDetail}
      />
    </div>
  );
}
