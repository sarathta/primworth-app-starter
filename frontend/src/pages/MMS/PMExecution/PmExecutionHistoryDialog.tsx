import { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Dialog } from 'primereact/dialog';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsPmService } from '@/services/mmsPmService';
import type { PmAssignedSchedule, PmScheduleExecutionHistoryRecord } from '@/types/mmsPmExecution.types';
import { getHttpErrorMessage } from '@/utils/kms/kmsHelpers';
import { groupExecutionHistoryByDay } from '@/utils/mms/pmExecutionUtils';
import PmChecklistPartsPanel from '../PMChecklist/PmChecklistPartsPanel';
import '../PMChecklist/PMChecklist.scss';

export interface PmExecutionHistoryDialogProps {
  visible: boolean;
  schedule: PmAssignedSchedule | null;
  onHide: () => void;
}

export default function PmExecutionHistoryDialog({ visible, schedule, onHide }: PmExecutionHistoryDialogProps) {
  const toast = useAppToast();
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<PmScheduleExecutionHistoryRecord[]>([]);
  const [expandedIndex, setExpandedIndex] = useState(0);

  useEffect(() => {
    if (!visible || schedule == null) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setRecords([]);
    setExpandedIndex(0);

    void mmsPmService
      .getScheduleExecutionHistory(schedule.id)
      .then((response) => {
        if (cancelled) {
          return;
        }

        setRecords(groupExecutionHistoryByDay(response.records ?? []));
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setRecords([]);
        toast.error(getHttpErrorMessage(error, 'Failed to load previous checklist history.'), 'Error');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [schedule, toast, visible]);

  return (
    <Dialog
      header={
        <div className="pm-execution-dialog__title">
          <span>Previous executions</span>
          {schedule?.scheduleCode ? <span className="pm-execution-dialog__code">{schedule.scheduleCode}</span> : null}
        </div>
      }
      visible={visible}
      onHide={onHide}
      className="master-dialog pm-schedule-dialog pm-execution-dialog pm-execution-history-dialog"
      style={{ width: 'min(920px, 96vw)' }}
      contentStyle={{ overflow: 'hidden' }}
      modal
      draggable={false}
      blockScroll
      footer={
        <div className="dialog-footer">
          <Button label="Close" icon="pi pi-times" severity="secondary" outlined onClick={onHide} />
        </div>
      }
    >
      <div className="dialog-form breakdown-dialog__form pm-execution-history">
        <p className="field-hint field-hint--block">
          {schedule
            ? `Closed checklists and part requests for ${schedule.equipmentName}, grouped by day.`
            : 'Closed checklists and part requests for this schedule, grouped by day.'}
        </p>

        {loading ? (
          <div className="pm-execution-history__loading">
            <i className="pi pi-spin pi-spinner" />
            <span>Loading previous executions…</span>
          </div>
        ) : records.length === 0 ? (
          <div className="pm-execution-dialog__empty">No previous checklist records were found for this schedule.</div>
        ) : (
          <div className="pm-execution-history__records">
            {records.map((record, index) => {
              const expanded = expandedIndex === index;
              const itemCount = record.subsystems.reduce((total, subsystem) => total + subsystem.items.length, 0);
              const partCount = record.partRequests.reduce((total, request) => total + request.items.length, 0);

              return (
                <section key={`${record.closedOn}-${index}`} className="pm-execution-history__record">
                  <button
                    type="button"
                    className="pm-execution-history__toggle"
                    aria-expanded={expanded}
                    onClick={() => setExpandedIndex(expanded ? -1 : index)}
                  >
                    <i className={`pi ${expanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} aria-hidden />
                    <strong>{record.closedOn}</strong>
                    <span>{record.closedBy?.trim() || '—'}</span>
                    <span>
                      {itemCount} check item{itemCount === 1 ? '' : 's'}
                    </span>
                    <span>
                      {partCount} part{partCount === 1 ? '' : 's'}
                    </span>
                  </button>

                  {expanded ? (
                    <div className="pm-execution-history__body pm-checklist-root">
                      {record.startTime || record.remarks ? (
                        <div className="pm-execution-history__meta">
                          {record.startTime ? <span>Started {record.startTime}</span> : null}
                          {record.remarks ? <span>{record.remarks}</span> : null}
                        </div>
                      ) : null}

                      {record.subsystems.map((subsystem) => (
                        <section key={subsystem.projectSubsystemId} className="pm-checklist-section">
                          <div className="pm-checklist-section__head">
                            <div className="pm-checklist-section__title">
                              <i className="pi pi-sitemap" aria-hidden />
                              <strong>{subsystem.subsystemName}</strong>
                            </div>
                          </div>
                          <div className="pm-checklist-items">
                            {subsystem.items.map((item) => (
                              <div
                                key={`${subsystem.projectSubsystemId}-${item.checklistId}`}
                                className={`pm-checklist-item${item.isChecked ? ' pm-checklist-item--checked' : ''}`}
                              >
                                <Checkbox checked={item.isChecked} disabled onChange={() => undefined} />
                                <label>
                                  {item.name}
                                  {item.isMandatory ? <span className="pm-checklist-item__star">*</span> : null}
                                </label>
                                {item.value?.trim() ? <span className="pm-checklist-item__chip">{item.value}</span> : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}

                      <PmChecklistPartsPanel
                        requests={record.partRequests}
                        loading={false}
                        consumptionState={{}}
                        fieldErrors={{}}
                        deletingItemId={null}
                        allowConsumption={false}
                        allowDelete={false}
                        emptyHint="No part requests were recorded on this day."
                        introHint="Parts requested, allocated, consumed, and returned on this day."
                        onUpdateConsumption={() => undefined}
                        onDeleteItem={() => undefined}
                      />
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
