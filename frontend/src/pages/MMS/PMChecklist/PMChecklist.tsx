import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsPartRequestService } from '@/services/mmsPartRequestService';
import { mmsPmService } from '@/services/mmsPmService';
import type {
  PmChecklistItemState,
  PmExecutionChecklistResponse,
  PmInProgressExecutionItem,
} from '@/types/mmsPmChecklist.types';
import type {
  PartConsumptionState,
  PartRequestByParent,
  PartRequestDialogContext,
} from '@/types/mmsPartRequest.types';
import { countPartRequestItems } from '@/types/mmsPartRequest.types';
import {
  buildClosePmExecutionPayload,
  buildInitialChecklistState,
  checklistItemKey,
  flattenChecklistItems,
  getPmChecklistFieldErrors,
} from '@/types/mmsPmChecklist.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import { getFrequencyTone, type PmHighlightTone } from '@/utils/mms/pmScheduleUtils';
import {
  buildClosePmPartItemsPayload,
  buildInitialPartConsumptionState,
  getPartConsumptionFieldErrors,
} from '@/utils/mms/partRequestUtils';
import PmEquipmentDetailDialog from '../PMSchedule/PmEquipmentDetailDialog';
import PartRequestDialog from '../PartRequest/PartRequestDialog';
import PmChecklistPartsPanel from './PmChecklistPartsPanel';
import PmChecklistSectionParts from './PmChecklistSectionParts';
import '../PMSchedule/PMSchedule.scss';
import './PMChecklist.scss';

type PmChecklistWorkspaceTab = 'checklist' | 'parts';

function HighlightPill({ label, tone }: { label: string; tone: PmHighlightTone }) {
  return <span className={`pm-pill pm-pill--${tone}`}>{label}</span>;
}

export default function PMChecklist({ embedded = false }: { embedded?: boolean }) {
  const toast = useAppToast();

  const [loadingQueue, setLoadingQueue] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closingSubsystemId, setClosingSubsystemId] = useState<number | null>(null);
  const [queueSearch, setQueueSearch] = useState('');
  const [executions, setExecutions] = useState<PmInProgressExecutionItem[]>([]);
  const [selectedExecutionId, setSelectedExecutionId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PmExecutionChecklistResponse | null>(null);
  const [checklistState, setChecklistState] = useState<Record<string, PmChecklistItemState>>({});
  const [remarks, setRemarks] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [equipmentDetailVisible, setEquipmentDetailVisible] = useState(false);
  const [equipmentDetailId, setEquipmentDetailId] = useState<number | null>(null);
  const [equipmentDetailSubsystemId, setEquipmentDetailSubsystemId] = useState<number | null>(null);
  const [partRequestVisible, setPartRequestVisible] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<PmChecklistWorkspaceTab>('checklist');
  const [loadingParts, setLoadingParts] = useState(false);
  const [partRequests, setPartRequests] = useState<PartRequestByParent[]>([]);
  const [partConsumptionState, setPartConsumptionState] = useState<Record<number, PartConsumptionState>>({});
  const [partFieldErrors, setPartFieldErrors] = useState<Record<number, string>>({});
  const [deletingPartItemId, setDeletingPartItemId] = useState<number | null>(null);
  const [partRequestSubsystemId, setPartRequestSubsystemId] = useState<number | null>(null);
  const [expandedPartSubsystems, setExpandedPartSubsystems] = useState<number[]>([]);

  const partRequestContext = useMemo<PartRequestDialogContext | null>(() => {
    if (!detail) {
      return null;
    }

    return {
      requestFrom: 'PM',
      parentId: detail.pmScheduleId,
      parentCode: detail.scheduleCode,
      equipmentName: detail.equipmentName,
      subsystems: detail.subsystems.map((subsystem) => ({
        id: subsystem.projectSubsystemId,
        name: subsystem.subsystemName,
      })),
      lockedProjectSubsystemId: partRequestSubsystemId,
    };
  }, [detail, partRequestSubsystemId]);

  const flatItems = useMemo(() => flattenChecklistItems(detail), [detail]);
  const partItemCount = useMemo(() => countPartRequestItems(partRequests), [partRequests]);
  const selectedExecution = useMemo(
    () => executions.find((item) => item.id === selectedExecutionId) ?? null,
    [executions, selectedExecutionId],
  );

  const displayedExecutions = useMemo(() => {
    const query = queueSearch.trim().toLowerCase();
    if (!query) {
      return executions;
    }

    return executions.filter((item) =>
      [item.scheduleCode, item.title, item.equipmentName, item.plannedDueDate, item.executionCode]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [executions, queueSearch]);

  const loadQueue = useCallback(async (preserveSelection = true) => {
    setLoadingQueue(true);
    try {
      const response = await mmsPmService.getInProgressExecutions();
      const items = response.executions ?? [];
      setExecutions(items);

      if (items.length === 0) {
        setSelectedExecutionId(null);
        setDetail(null);
        setChecklistState({});
        return;
      }

      setSelectedExecutionId((current) => {
        if (preserveSelection && current != null && items.some((item) => item.id === current)) {
          return current;
        }
        return items[0].id;
      });
    } catch (error) {
      setExecutions([]);
      toast.error(getHttpErrorMessage(error, 'Failed to load assigned schedules.'), 'Error');
    } finally {
      setLoadingQueue(false);
    }
  }, [toast]);

  const loadParts = useCallback(
    async (executionId: number) => {
      setLoadingParts(true);
      setPartFieldErrors({});
      try {
        const response = await mmsPartRequestService.getPartRequestsByParent('PM', executionId);
        const requests = response.requests ?? [];
        setPartRequests(requests);
        setPartConsumptionState(buildInitialPartConsumptionState(requests));
      } catch (error) {
        setPartRequests([]);
        setPartConsumptionState({});
        toast.error(getHttpErrorMessage(error, 'Failed to load part requests.'), 'Error');
      } finally {
        setLoadingParts(false);
      }
    },
    [toast],
  );

  const loadDetail = useCallback(
    async (executionId: number) => {
      setLoadingDetail(true);
      setFieldErrors({});
      setPartFieldErrors({});
      setRemarks('');
      setWorkspaceTab('checklist');
      setExpandedPartSubsystems([]);
      try {
        const response = await mmsPmService.getExecutionChecklist(executionId);
        setDetail(response);
        setChecklistState(buildInitialChecklistState(response));
      } catch (error) {
        setDetail(null);
        setChecklistState({});
        toast.error(getHttpErrorMessage(error, 'Failed to load execution checklist.'), 'Error');
      } finally {
        setLoadingDetail(false);
      }

      void loadParts(executionId);
    },
    [loadParts, toast],
  );

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (selectedExecutionId == null) {
      setDetail(null);
      setChecklistState({});
      return;
    }

    void loadDetail(selectedExecutionId);
  }, [loadDetail, selectedExecutionId]);

  const toggleSubsystemChecks = useCallback(
    (items: Array<{ checklistId: number; projectSubsystemId: number }>, isChecked: boolean) => {
      const keys = items.map((item) => checklistItemKey(item.checklistId, item.projectSubsystemId));
      setChecklistState((prev) => {
        const next = { ...prev };
        for (const item of items) {
          const key = checklistItemKey(item.checklistId, item.projectSubsystemId);
          next[key] = {
            checklistId: item.checklistId,
            projectSubsystemId: item.projectSubsystemId,
            value: prev[key]?.value ?? '',
            isChecked,
          };
        }
        return next;
      });
      setFieldErrors((prev) => {
        if (keys.every((key) => !prev[key])) {
          return prev;
        }
        const next = { ...prev };
        for (const key of keys) {
          delete next[key];
        }
        return next;
      });
    },
    [],
  );

  const updateChecklistItem = useCallback((key: string, patch: Partial<PmChecklistItemState>) => {
    setChecklistState((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
    setFieldErrors((prev) => {
      if (!prev[key]) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const updatePartConsumption = useCallback((itemId: number, patch: Partial<PartConsumptionState>) => {
    setPartConsumptionState((prev) => ({
      ...prev,
      [itemId]: {
        itemId,
        consumedQty: prev[itemId]?.consumedQty ?? 0,
        returnedQty: prev[itemId]?.returnedQty ?? 0,
        ...patch,
      },
    }));
    setPartFieldErrors((prev) => {
      if (!prev[itemId]) {
        return prev;
      }
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const handleDeletePartItem = useCallback(
    async (itemId: number, partName: string) => {
      setDeletingPartItemId(itemId);
      try {
        const response = await mmsPartRequestService.deletePartRequestItem(itemId);
        if (!isApiSuccess(response)) {
          toast.error(getApiMessage(response, 'Failed to delete part item.'), 'Delete failed');
          return;
        }

        toast.success(getApiMessage(response, `Part item "${partName}" deleted.`), 'Deleted');
        setPartConsumptionState((prev) => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        setPartFieldErrors((prev) => {
          if (!prev[itemId]) {
            return prev;
          }
          const next = { ...prev };
          delete next[itemId];
          return next;
        });

        if (selectedExecutionId != null) {
          await loadParts(selectedExecutionId);
        }
      } catch (error) {
        toast.error(getHttpErrorMessage(error, 'Failed to delete part item.'), 'Error');
      } finally {
        setDeletingPartItemId(null);
      }
    },
    [loadParts, selectedExecutionId, toast],
  );

  const submitClose = useCallback(
    async (projectSubsystemId?: number | null) => {
      if (!detail || selectedExecutionId == null) {
        return;
      }

      const targetItems =
        projectSubsystemId == null
          ? flatItems
          : flatItems.filter((item) => item.projectSubsystemId === projectSubsystemId);
      const checklistErrors = getPmChecklistFieldErrors(targetItems, checklistState);
      const partsForClose =
        projectSubsystemId == null
          ? partRequests
          : partRequests.filter((request) => request.projectSubsystemId === projectSubsystemId);
      const partsErrors = getPartConsumptionFieldErrors(partsForClose, partConsumptionState);
      const hasChecklistErrors = Object.keys(checklistErrors).length > 0;
      const hasPartsErrors = Object.keys(partsErrors).length > 0;

      if (hasChecklistErrors || hasPartsErrors) {
        setFieldErrors(checklistErrors);
        setPartFieldErrors(partsErrors);
        if (hasPartsErrors && !hasChecklistErrors) {
          if (projectSubsystemId != null) {
            setWorkspaceTab('checklist');
            setExpandedPartSubsystems((current) =>
              current.includes(projectSubsystemId) ? current : [...current, projectSubsystemId],
            );
          } else {
            setWorkspaceTab('parts');
          }
          toast.warn('Enter valid consume and return quantities for allocated parts.', 'Validation');
        } else if (hasChecklistErrors && hasPartsErrors) {
          if (projectSubsystemId != null) {
            setExpandedPartSubsystems((current) =>
              current.includes(projectSubsystemId) ? current : [...current, projectSubsystemId],
            );
          }
          toast.warn('Fix checklist and parts validation issues before closing.', 'Validation');
        } else {
          setWorkspaceTab('checklist');
          toast.warn(
            projectSubsystemId == null
              ? 'Complete all mandatory checklist items before closing PM.'
              : 'Complete mandatory items for this subsystem before closing it.',
            'Validation',
          );
        }
        return;
      }

      const subsystemName =
        projectSubsystemId == null
          ? null
          : detail.subsystems.find((subsystem) => subsystem.projectSubsystemId === projectSubsystemId)?.subsystemName;

      confirmDialog({
        group: 'pm-checklist-close',
        header: projectSubsystemId == null ? 'Close PM Execution' : 'Close subsystem',
        message:
          projectSubsystemId == null
            ? `Close all remaining checklists for "${detail.scheduleCode}"?`
            : `Close checklist for ${subsystemName ?? 'this subsystem'}?`,
        icon: 'pi pi-check-circle',
        acceptLabel: projectSubsystemId == null ? 'Close PM' : 'Close',
        rejectLabel: 'Cancel',
        acceptClassName: 'p-button-success',
        accept: async () => {
          if (projectSubsystemId == null) {
            setClosing(true);
          } else {
            setClosingSubsystemId(projectSubsystemId);
          }
          setFieldErrors({});
          setPartFieldErrors({});
          try {
            const partItems = buildClosePmPartItemsPayload(partsForClose, partConsumptionState);
            const payload = buildClosePmExecutionPayload(checklistState, remarks, partItems, projectSubsystemId);
            const response = await mmsPmService.closeExecution(selectedExecutionId, payload);
            if (!isApiSuccess(response)) {
              toast.error(getApiMessage(response, 'Failed to close checklist.'), 'Close failed');
              return;
            }

            toast.success(getApiMessage(response, 'Checklist closed successfully.'), 'Success');

            if (projectSubsystemId == null || detail.subsystems.length <= 1) {
              setSelectedExecutionId(null);
              setDetail(null);
              setChecklistState({});
              setPartRequests([]);
              setPartConsumptionState({});
              setRemarks('');
              setWorkspaceTab('checklist');
              await loadQueue(false);
              return;
            }

            await loadQueue();
            await loadDetail(selectedExecutionId);
          } catch (error) {
            toast.error(getHttpErrorMessage(error, 'Failed to close checklist.'), 'Error');
          } finally {
            setClosing(false);
            setClosingSubsystemId(null);
          }
        },
      });
    },
    [
      checklistState,
      detail,
      flatItems,
      loadDetail,
      loadQueue,
      partConsumptionState,
      partRequests,
      remarks,
      selectedExecutionId,
      toast,
    ],
  );

  const handleCloseExecution = useCallback(() => {
    submitClose();
  }, [submitClose]);

  const handleCloseSubsystem = useCallback(
    (projectSubsystemId: number) => {
      submitClose(projectSubsystemId);
    },
    [submitClose],
  );

  const openPartRequestDialog = useCallback((projectSubsystemId?: number | null) => {
    setPartRequestSubsystemId(projectSubsystemId ?? null);
    setPartRequestVisible(true);
  }, []);

  const closePartRequestDialog = useCallback(() => {
    setPartRequestVisible(false);
    setPartRequestSubsystemId(null);
  }, []);

  const toggleSectionParts = useCallback((projectSubsystemId: number) => {
    setExpandedPartSubsystems((current) =>
      current.includes(projectSubsystemId)
        ? current.filter((id) => id !== projectSubsystemId)
        : [...current, projectSubsystemId],
    );
  }, []);

  return (
    <div className={embedded ? 'pm-checklist-root pm-checklist-root--embedded' : 'pm-schedule-root pm-checklist-root'}>
      <ConfirmDialog group="pm-checklist-close" />

      <section className="pm-checklist-layout">
            <aside className="pm-checklist-queue">
              <div className="pm-checklist-queue__header">
                <i className="pi pi-list" />
                <span>Assigned Schedules</span>
                <Button
                  icon="pi pi-refresh"
                  rounded
                  text
                  className="pm-checklist-queue__refresh"
                  loading={loadingQueue}
                  onClick={() => void loadQueue()}
                  aria-label="Refresh queue"
                />
              </div>

              <div className="pm-checklist-queue__search">
                <InputText
                  value={queueSearch}
                  onChange={(event) => setQueueSearch(event.target.value)}
                  placeholder="Search assigned schedules..."
                />
                <i className="pi pi-search" aria-hidden />
              </div>

              {loadingQueue ? (
                <div className="pm-checklist-queue__loading">
                  <i className="pi pi-spin pi-spinner" />
                  <span>Loading assigned schedules…</span>
                </div>
              ) : null}

              {!loadingQueue && executions.length === 0 ? (
                <div className="pm-checklist-queue__empty">
                  <i className="pi pi-info-circle" />
                  <span>No in-progress schedules assigned to you. Start execution from PM Execution.</span>
                </div>
              ) : null}

              {!loadingQueue && executions.length > 0 && displayedExecutions.length === 0 ? (
                <div className="pm-checklist-queue__empty">
                  <i className="pi pi-search" />
                  <span>No schedules match your search.</span>
                </div>
              ) : null}

              <div className="pm-checklist-queue__list">
                {displayedExecutions.map((execution) => {
                  const active = execution.id === selectedExecutionId;
                  return (
                    <button
                      key={execution.id}
                      type="button"
                      className={`pm-checklist-queue__item${active ? ' pm-checklist-queue__item--active' : ''}`}
                      onClick={() => setSelectedExecutionId(execution.id)}
                    >
                      <div className="pm-checklist-queue__item-top">
                        <strong>{execution.scheduleCode}</strong>
                        <Tag
                          value={`${execution.subsystemCount} subsystem${execution.subsystemCount === 1 ? '' : 's'}`}
                          severity="info"
                          rounded
                        />
                      </div>
                      <span className="pm-checklist-queue__item-title">{execution.title}</span>
                      <span className="pm-checklist-queue__item-meta">
                        {execution.equipmentName} · {execution.plannedDueDate}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            <main className="pm-checklist-workspace">
              {!selectedExecution ? (
                <div className="pm-checklist-workspace__empty">
                  <i className="pi pi-inbox" />
                  <span>Select an assigned schedule to complete its subsystem checklists.</span>
                </div>
              ) : null}

              {selectedExecution && loadingDetail ? (
                <div className="pm-checklist-workspace__loading">
                  <i className="pi pi-spin pi-spinner" />
                  <span>Loading checklist…</span>
                </div>
              ) : null}

              {selectedExecution && !loadingDetail && detail ? (
                <div className="pm-checklist-workspace__content">
                  <div className="pm-checklist-workspace__hero">
                    <i className="pi pi-check-square" />
                    <Tag value="In Progress" severity="warning" rounded />
                    <HighlightPill
                      label={detail.frequencyName.trim().toUpperCase()}
                      tone={getFrequencyTone(detail.frequencyName)}
                    />
                    <h2>{detail.title}</h2>
                  </div>

                  <div className="pm-checklist-workspace__tabs" role="tablist" aria-label="Execution workspace">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={workspaceTab === 'checklist'}
                      className={`pm-checklist-workspace__tab${workspaceTab === 'checklist' ? ' pm-checklist-workspace__tab--active' : ''}`}
                      onClick={() => setWorkspaceTab('checklist')}
                    >
                      <i className="pi pi-check-square" aria-hidden />
                      <span>Checklist</span>
                      <strong>{flatItems.length}</strong>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={workspaceTab === 'parts'}
                      className={`pm-checklist-workspace__tab${workspaceTab === 'parts' ? ' pm-checklist-workspace__tab--active' : ''}`}
                      onClick={() => setWorkspaceTab('parts')}
                    >
                      <i className="pi pi-box" aria-hidden />
                      <span>Parts</span>
                      <strong>{partItemCount}</strong>
                    </button>

                    <div className="pm-checklist-workspace__facts">
                      <div>
                        <span>Schedule</span>
                        <strong>{detail.executionCode}</strong>
                      </div>
                      <div>
                        <span>Due</span>
                        <strong>{detail.plannedDueDate}</strong>
                      </div>
                      <div>
                        <span>Equipment</span>
                        <button
                          type="button"
                          className="pm-equipment-link"
                          onClick={() => {
                            const match = selectedExecution;
                            if (match) {
                              setEquipmentDetailId(match.projectEquipmentId);
                              setEquipmentDetailSubsystemId(match.projectSubsystemId ?? null);
                              setEquipmentDetailVisible(true);
                            }
                          }}
                        >
                          {detail.equipmentName}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pm-checklist-workspace__panel">
                    {workspaceTab === 'checklist' ? (
                      flatItems.length === 0 ? (
                        <div className="pm-checklist-workspace__empty pm-checklist-workspace__empty--inline">
                          <i className="pi pi-exclamation-triangle" />
                          <span>No checklist items are mapped for this equipment instance.</span>
                        </div>
                      ) : (
                        <div className="pm-checklist-sections">
                          {detail.subsystems.map((subsystem) => {
                            const checkedCount = subsystem.items.filter((item) => {
                              const key = checklistItemKey(item.checklistId, item.projectSubsystemId);
                              return Boolean(checklistState[key]?.isChecked);
                            }).length;
                            const allChecked = subsystem.items.length > 0 && checkedCount === subsystem.items.length;
                            const someChecked = checkedCount > 0 && !allChecked;
                            const selectAllId = `chk-all-${subsystem.projectSubsystemId}`;
                            const subsystemRequests = partRequests.filter(
                              (request) => request.projectSubsystemId === subsystem.projectSubsystemId,
                            );
                            const subsystemHasPartErrors = subsystemRequests.some((request) =>
                              request.items.some((item) => Boolean(partFieldErrors[item.id])),
                            );

                            return (
                            <section key={subsystem.projectSubsystemId} className="pm-checklist-section">
                              <div className="pm-checklist-section__head">
                                <div className="pm-checklist-section__title">
                                  <Checkbox
                                    inputId={selectAllId}
                                    checked={allChecked}
                                    disabled={subsystem.items.length === 0}
                                    className={someChecked ? 'pm-checklist-section__select-all--mixed' : undefined}
                                    onChange={(event) => toggleSubsystemChecks(subsystem.items, !!event.checked)}
                                    aria-label={`Select all items in ${subsystem.subsystemName}`}
                                  />
                                  <label htmlFor={selectAllId} className="pm-checklist-section__name">
                                    {subsystem.subsystemName}
                                  </label>
                                  {subsystem.disciplineName ? (
                                    <Tag value={subsystem.disciplineName} severity="info" rounded />
                                  ) : null}
                                  <span className="pm-checklist-section__count">
                                    {subsystem.items.length} item{subsystem.items.length === 1 ? '' : 's'}
                                  </span>
                                </div>
                                <div className="pm-checklist-section__actions">
                                  <Button
                                    label="Request Part"
                                    icon="pi pi-shopping-cart"
                                    size="small"
                                    severity="secondary"
                                    outlined
                                    onClick={() => openPartRequestDialog(subsystem.projectSubsystemId)}
                                  />
                                  <Button
                                    label="Close"
                                    icon="pi pi-check"
                                    size="small"
                                    severity="success"
                                    loading={closingSubsystemId === subsystem.projectSubsystemId}
                                    disabled={closing || closingSubsystemId != null}
                                    onClick={() => handleCloseSubsystem(subsystem.projectSubsystemId)}
                                  />
                                </div>
                              </div>

                              <div className="pm-checklist-items">
                                {subsystem.items.map((item) => {
                                  const key = checklistItemKey(item.checklistId, item.projectSubsystemId);
                                  const entry = checklistState[key];
                                  const mandatory = item.isMandatory;
                                  const hasWhat = Boolean(item.whatToCheck?.trim());
                                  const hasHow = Boolean(item.howToCheck?.trim());
                                  const itemError = fieldErrors[key];

                                  return (
                                    <article
                                      key={key}
                                      className={`pm-checklist-item${mandatory ? ' pm-checklist-item--mandatory' : ''}${itemError ? ' pm-checklist-item--invalid' : ''}${entry?.isChecked ? ' pm-checklist-item--checked' : ''}`}
                                    >
                                      <Checkbox
                                        inputId={`chk-${key}`}
                                        checked={entry?.isChecked ?? false}
                                        onChange={(event) =>
                                          updateChecklistItem(key, { isChecked: !!event.checked })
                                        }
                                      />
                                      <label htmlFor={`chk-${key}`}>
                                        {item.name}
                                        {mandatory ? (
                                          <span className="pm-checklist-item__star" title="Mandatory">
                                            *
                                          </span>
                                        ) : null}
                                      </label>
                                      {hasWhat ? (
                                        <span className="pm-checklist-item__chip" title={item.whatToCheck ?? ''}>
                                          {item.whatToCheck}
                                        </span>
                                      ) : null}
                                      {hasHow ? (
                                        <span className="pm-checklist-item__chip" title={item.howToCheck ?? ''}>
                                          {item.howToCheck}
                                        </span>
                                      ) : null}
                                      {item.inputRequired ? (
                                        <InputText
                                          id={`val-${key}`}
                                          value={entry?.value ?? ''}
                                          onChange={(event) =>
                                            updateChecklistItem(key, { value: event.target.value })
                                          }
                                          placeholder={item.inputType?.trim() || 'Value'}
                                          className="pm-checklist-item__value-input"
                                          invalid={Boolean(itemError)}
                                        />
                                      ) : null}
                                      {itemError ? <small className="pm-checklist-item__error">{itemError}</small> : null}
                                    </article>
                                  );
                                })}
                              </div>

                              <PmChecklistSectionParts
                                projectSubsystemId={subsystem.projectSubsystemId}
                                subsystemName={subsystem.subsystemName}
                                requests={subsystemRequests}
                                expanded={expandedPartSubsystems.includes(subsystem.projectSubsystemId)}
                                hasErrors={subsystemHasPartErrors}
                                consumptionState={partConsumptionState}
                                fieldErrors={partFieldErrors}
                                deletingItemId={deletingPartItemId}
                                onToggle={toggleSectionParts}
                                onUpdateConsumption={updatePartConsumption}
                                onDeleteItem={(itemId, partName) => void handleDeletePartItem(itemId, partName)}
                              />
                            </section>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      <PmChecklistPartsPanel
                        requests={partRequests}
                        loading={loadingParts}
                        consumptionState={partConsumptionState}
                        fieldErrors={partFieldErrors}
                        deletingItemId={deletingPartItemId}
                        onUpdateConsumption={updatePartConsumption}
                        onDeleteItem={(itemId, partName) => void handleDeletePartItem(itemId, partName)}
                      />
                    )}
                  </div>

                  <div className="pm-checklist-close-panel">
                    <div className="field">
                      <InputText
                        id="pm-checklist-remarks"
                        value={remarks}
                        onChange={(event) => setRemarks(event.target.value)}
                        placeholder="Remarks (optional)"
                        className="w-full"
                      />
                    </div>
                    <div className="pm-checklist-close-panel__actions">
                      <Button
                        label="Request Part"
                        icon="pi pi-shopping-cart"
                        severity="secondary"
                        outlined
                        size="small"
                        onClick={() => openPartRequestDialog()}
                      />
                      <Button
                        label="Close All"
                        icon="pi pi-check"
                        severity="success"
                        size="small"
                        loading={closing}
                        disabled={flatItems.length === 0 || closingSubsystemId != null}
                        onClick={handleCloseExecution}
                      />
                    </div>
                  </div>
                </div>
              ) : null}
            </main>
          </section>

      <PartRequestDialog
        visible={partRequestVisible}
        context={partRequestContext}
        onHide={closePartRequestDialog}
        onSubmitted={() => {
          const lockedId = partRequestSubsystemId;
          closePartRequestDialog();
          if (selectedExecutionId != null) {
            void loadParts(selectedExecutionId);
            if (lockedId == null) {
              setWorkspaceTab('parts');
            } else {
              setExpandedPartSubsystems((current) =>
                current.includes(lockedId) ? current : [...current, lockedId],
              );
            }
          }
        }}
      />

      <PmEquipmentDetailDialog
        visible={equipmentDetailVisible}
        projectEquipmentId={equipmentDetailId}
        projectSubsystemId={equipmentDetailSubsystemId}
        onHide={() => {
          setEquipmentDetailVisible(false);
          setEquipmentDetailId(null);
          setEquipmentDetailSubsystemId(null);
        }}
      />
    </div>
  );
}
