import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsPartRequestService } from '@/services/mmsPartRequestService';
import type { BreakdownItem, BreakdownResolutionForm, CloseBreakdownRequest } from '@/types/mmsBreakdown.types';
import { newBreakdownResolutionForm } from '@/types/mmsBreakdown.types';
import type { PartConsumptionState, PartRequestByParent } from '@/types/mmsPartRequest.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  BREAKDOWN_LABOUR_HOUR_OPTIONS,
  BREAKDOWN_LABOUR_MINUTE_OPTIONS,
  getBreakdownResolutionFieldErrors,
  hasBreakdownFieldErrors,
  parseBreakdownDateTime,
  toBreakdownDateTimePayload,
  toLabourHoursDecimal,
} from '@/utils/mms/breakdownUtils';
import {
  buildClosePmPartItemsPayload,
  buildInitialPartConsumptionState,
  getPartConsumptionFieldErrors,
} from '@/utils/mms/partRequestUtils';
import PmChecklistPartsPanel from '../PMChecklist/PmChecklistPartsPanel';
import '../PMChecklist/PMChecklist.scss';

function DialogIconField({
  icon,
  invalid = false,
  textarea = false,
  children,
}: {
  icon: string;
  invalid?: boolean;
  textarea?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`icon-field${textarea ? ' icon-field--textarea' : ''}${invalid ? ' icon-field--invalid' : ''}`}>
      <span className="icon-field__icon">
        <i className={icon} />
      </span>
      {children}
    </div>
  );
}

export interface BreakdownCloseDialogProps {
  visible: boolean;
  breakdown: BreakdownItem | null;
  saving: boolean;
  partsRefreshKey: number;
  onHide: () => void;
  onRequestPart: () => void;
  onSubmit: (payload: CloseBreakdownRequest) => Promise<boolean>;
}

export default function BreakdownCloseDialog({
  visible,
  breakdown,
  saving,
  partsRefreshKey,
  onHide,
  onRequestPart,
  onSubmit,
}: BreakdownCloseDialogProps) {
  const toast = useAppToast();
  const [form, setForm] = useState<BreakdownResolutionForm>(newBreakdownResolutionForm());
  const [submitted, setSubmitted] = useState(false);
  const [partRequests, setPartRequests] = useState<PartRequestByParent[]>([]);
  const [partConsumptionState, setPartConsumptionState] = useState<Record<number, PartConsumptionState>>({});
  const [partFieldErrors, setPartFieldErrors] = useState<Record<number, string>>({});
  const [loadingParts, setLoadingParts] = useState(false);
  const [deletingPartItemId, setDeletingPartItemId] = useState<number | null>(null);

  const fieldErrors = useMemo(
    () => (submitted ? getBreakdownResolutionFieldErrors(form) : {}),
    [form, submitted],
  );

  const loadParts = useCallback(async () => {
    if (breakdown == null) {
      setPartRequests([]);
      setPartConsumptionState({});
      return;
    }

    setLoadingParts(true);
    setPartFieldErrors({});
    try {
      const response = await mmsPartRequestService.getPartRequestsByParent('BREAKDOWN', breakdown.id);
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
  }, [breakdown, toast]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const actualStartTime =
      parseBreakdownDateTime(breakdown?.startTime) ?? parseBreakdownDateTime(breakdown?.occurredOn) ?? new Date();
    setForm({
      ...newBreakdownResolutionForm(),
      actualStartTime,
      actualEndTime: new Date(),
    });
    setSubmitted(false);
    setPartFieldErrors({});
  }, [breakdown?.id, breakdown?.occurredOn, breakdown?.startTime, visible]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    void loadParts();
  }, [loadParts, partsRefreshKey, visible]);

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
        await loadParts();
      } catch (error) {
        toast.error(getHttpErrorMessage(error, 'Failed to delete part item.'), 'Error');
      } finally {
        setDeletingPartItemId(null);
      }
    },
    [loadParts, toast],
  );

  const handleSubmit = useCallback(async () => {
    setSubmitted(true);
    const resolutionErrors = getBreakdownResolutionFieldErrors(form);
    const partsErrors = getPartConsumptionFieldErrors(partRequests, partConsumptionState);
    const hasPartsErrors = Object.keys(partsErrors).length > 0;

    if (hasBreakdownFieldErrors(resolutionErrors) || hasPartsErrors) {
      setPartFieldErrors(partsErrors);
      toast.warn(
        hasPartsErrors && !hasBreakdownFieldErrors(resolutionErrors)
          ? 'Enter valid consume and return quantities for allocated parts.'
          : hasPartsErrors
            ? 'Fix resolution and parts validation issues before closing.'
            : 'Please fill all mandatory resolution fields.',
        'Validation',
      );
      return;
    }

    const actualStartTime = toBreakdownDateTimePayload(form.actualStartTime);
    const actualEndTime = toBreakdownDateTimePayload(form.actualEndTime);
    if (!actualStartTime || !actualEndTime) {
      toast.warn('Please fill all mandatory resolution fields.', 'Validation');
      return;
    }

    const partItems = buildClosePmPartItemsPayload(partRequests, partConsumptionState);
    const closed = await onSubmit({
      rootCause: form.rootCause.trim(),
      correctiveAction: form.correctiveAction.trim() || undefined,
      resolutionDetails: form.resolutionDetails.trim() || undefined,
      preventiveSuggestion: form.preventiveSuggestion.trim() || undefined,
      remarks: form.remarks.trim() || undefined,
      labourHours: toLabourHoursDecimal(form.labourHours, form.labourMinutes),
      labourCost: form.labourCost,
      actualStartTime,
      actualEndTime,
      partItems: partItems.length > 0 ? partItems : undefined,
    });

    if (closed) {
      setSubmitted(false);
    }
  }, [form, onSubmit, partConsumptionState, partRequests, toast]);

  return (
    <Dialog
      header={breakdown ? `Close Breakdown · ${breakdown.breakdownCode}` : 'Close Breakdown'}
      visible={visible}
      onHide={onHide}
      className="master-dialog pm-schedule-dialog breakdown-dialog breakdown-close-dialog"
      style={{ width: 'min(920px, 96vw)' }}
      contentStyle={{ overflow: 'hidden' }}
      modal
      draggable={false}
      blockScroll
      footer={
        <div className="dialog-footer">
          <Button label="Request Part" icon="pi pi-shopping-cart" severity="secondary" outlined disabled={saving} onClick={onRequestPart} />
          <Button label="Cancel" icon="pi pi-times" severity="secondary" outlined disabled={saving} onClick={onHide} />
          <Button label="Close Breakdown" icon="pi pi-check" severity="danger" loading={saving} onClick={() => void handleSubmit()} />
        </div>
      }
    >
      <div className="dialog-form breakdown-dialog__form breakdown-close-dialog__form">
        <p className="field-hint field-hint--block">
          Capture the resolution and consume allocated parts before closing this breakdown. The system start and end times stay as they are.
        </p>

        <div className="breakdown-close-dialog__grid">
          <div className="field">
            <label>
              Actual Start <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-calendar" invalid={!!fieldErrors.actualStartTime}>
              <Calendar
                value={form.actualStartTime}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    actualStartTime: event.value instanceof Date ? event.value : null,
                  }))
                }
                showTime
                hourFormat="24"
                dateFormat="dd M yy"
                placeholder="Select start"
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.actualStartTime ? <small className="field-error">{fieldErrors.actualStartTime}</small> : null}
          </div>
          <div className="field">
            <label>
              Actual End <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-calendar" invalid={!!fieldErrors.actualEndTime}>
              <Calendar
                value={form.actualEndTime}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    actualEndTime: event.value instanceof Date ? event.value : null,
                  }))
                }
                showTime
                hourFormat="24"
                dateFormat="dd M yy"
                placeholder="Select end"
                appendTo={document.body}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.actualEndTime ? <small className="field-error">{fieldErrors.actualEndTime}</small> : null}
          </div>
        </div>

        <div className="field">
          <label>
            Root Cause <span className="required">*</span>
          </label>
          <DialogIconField icon="pi pi-search" textarea invalid={!!fieldErrors.rootCause}>
            <InputTextarea
              value={form.rootCause}
              onChange={(event) => setForm((prev) => ({ ...prev, rootCause: event.target.value }))}
              placeholder="Describe the root cause"
              rows={3}
              className="w-full"
            />
          </DialogIconField>
          {fieldErrors.rootCause ? <small className="field-error">{fieldErrors.rootCause}</small> : null}
        </div>

        <div className="field">
          <label>Corrective Action</label>
          <DialogIconField icon="pi pi-wrench" textarea>
            <InputTextarea
              value={form.correctiveAction}
              onChange={(event) => setForm((prev) => ({ ...prev, correctiveAction: event.target.value }))}
              placeholder="Action taken to restore the equipment"
              rows={3}
              className="w-full"
            />
          </DialogIconField>
        </div>

        <div className="field">
          <label>Resolution Details</label>
          <DialogIconField icon="pi pi-align-left" textarea>
            <InputTextarea
              value={form.resolutionDetails}
              onChange={(event) => setForm((prev) => ({ ...prev, resolutionDetails: event.target.value }))}
              placeholder="Work performed, findings, or notes"
              rows={3}
              className="w-full"
            />
          </DialogIconField>
        </div>

        <div className="field">
          <label>Preventive Suggestion</label>
          <DialogIconField icon="pi pi-shield" textarea>
            <InputTextarea
              value={form.preventiveSuggestion}
              onChange={(event) => setForm((prev) => ({ ...prev, preventiveSuggestion: event.target.value }))}
              placeholder="Suggested preventive action"
              rows={2}
              className="w-full"
            />
          </DialogIconField>
        </div>

        <div className="breakdown-close-dialog__grid">
          <div className="field">
            <label>
              Labour Hours <span className="required">*</span>
            </label>
            <DialogIconField icon="pi pi-clock" invalid={!!fieldErrors.labourHours}>
              <div className="breakdown-close-dialog__duration">
                <Dropdown
                  value={form.labourHours}
                  options={BREAKDOWN_LABOUR_HOUR_OPTIONS}
                  onChange={(event) => setForm((prev) => ({ ...prev, labourHours: event.value ?? null }))}
                  placeholder="Hrs"
                  className="w-full"
                />
                <span className="breakdown-close-dialog__duration-sep">:</span>
                <Dropdown
                  value={form.labourMinutes}
                  options={BREAKDOWN_LABOUR_MINUTE_OPTIONS}
                  onChange={(event) => setForm((prev) => ({ ...prev, labourMinutes: event.value ?? 0 }))}
                  placeholder="Min"
                  className="w-full"
                />
              </div>
            </DialogIconField>
            {fieldErrors.labourHours ? <small className="field-error">{fieldErrors.labourHours}</small> : null}
          </div>
          <div className="field">
            <label>Labour Cost</label>
            <DialogIconField icon="pi pi-wallet" invalid={!!fieldErrors.labourCost}>
              <InputNumber
                value={form.labourCost}
                onValueChange={(event) => setForm((prev) => ({ ...prev, labourCost: event.value ?? null }))}
                min={0}
                minFractionDigits={0}
                maxFractionDigits={2}
                className="w-full"
              />
            </DialogIconField>
            {fieldErrors.labourCost ? <small className="field-error">{fieldErrors.labourCost}</small> : null}
          </div>
        </div>

        <div className="field">
          <label>Remarks</label>
          <DialogIconField icon="pi pi-comment">
            <InputText
              value={form.remarks}
              onChange={(event) => setForm((prev) => ({ ...prev, remarks: event.target.value }))}
              placeholder="Optional remarks"
              className="w-full"
            />
          </DialogIconField>
        </div>

        <section className="breakdown-close-dialog__parts pm-checklist-root">
          <PmChecklistPartsPanel
            requests={partRequests}
            loading={loadingParts}
            consumptionState={partConsumptionState}
            fieldErrors={partFieldErrors}
            deletingItemId={deletingPartItemId}
            onUpdateConsumption={updatePartConsumption}
            onDeleteItem={(itemId, partName) => void handleDeletePartItem(itemId, partName)}
          />
        </section>
      </div>
    </Dialog>
  );
}
