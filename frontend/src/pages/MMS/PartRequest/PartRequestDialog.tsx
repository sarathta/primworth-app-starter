import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { useAppToast } from '@/hooks/useAppToast';
import { readApiErrorMessage } from '@/services/api';
import { mmsPartRequestService } from '@/services/mmsPartRequestService';
import type { MasterPart, PartRequestDialogContext, PartRequestItemRow } from '@/types/mmsPartRequest.types';
import { newPartRequestItemRow } from '@/types/mmsPartRequest.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  applyMasterPartToRow,
  formatPartRequestSourceLabel,
  formatQty,
  hasPartRequestFieldErrors,
  validatePartRequestItems,
  type PartRequestFieldErrors,
} from '@/utils/mms/partRequestUtils';
import './PartRequest.scss';
import '../PMSchedule/PMSchedule.scss';

export interface PartRequestDialogProps {
  visible: boolean;
  context: PartRequestDialogContext | null;
  onHide: () => void;
  onSubmitted?: () => void;
}

export default function PartRequestDialog({
  visible,
  context,
  onHide,
  onSubmitted,
}: PartRequestDialogProps) {
  const toast = useAppToast();
  const [items, setItems] = useState<PartRequestItemRow[]>([]);
  const [remarks, setRemarks] = useState('');
  const [projectSubsystemId, setProjectSubsystemId] = useState<number | null>(null);
  const [masterParts, setMasterParts] = useState<MasterPart[]>([]);
  const [loadingParts, setLoadingParts] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setItems([newPartRequestItemRow()]);
    setRemarks('');
    setSubmitted(false);
    setSubmitError(null);
    const lockedId = context?.lockedProjectSubsystemId;
    if (lockedId != null && lockedId > 0) {
      setProjectSubsystemId(lockedId);
      return;
    }

    const subsystems = context?.subsystems ?? [];
    setProjectSubsystemId(subsystems.length === 1 ? subsystems[0].id : null);
  }, [context?.lockedProjectSubsystemId, context?.subsystems]);

  useEffect(() => {
    if (visible) {
      resetForm();
    }
  }, [context?.parentId, resetForm, visible]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;
    const loadParts = async () => {
      setLoadingParts(true);
      try {
        const response = await mmsPartRequestService.getMasterParts();
        if (!cancelled) {
          setMasterParts(response.parts ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          setMasterParts([]);
          toast.error(getHttpErrorMessage(error, 'Failed to load parts.'), 'Error');
        }
      } finally {
        if (!cancelled) {
          setLoadingParts(false);
        }
      }
    };

    void loadParts();
    return () => {
      cancelled = true;
    };
  }, [toast, visible]);

  const fieldErrors = useMemo(
    () => (submitted ? validatePartRequestItems(items, projectSubsystemId) : ({} as PartRequestFieldErrors)),
    [items, projectSubsystemId, submitted],
  );

  const selectedSubsystemName = useMemo(
    () => context?.subsystems.find((subsystem) => subsystem.id === projectSubsystemId)?.name ?? '',
    [context?.subsystems, projectSubsystemId],
  );
  const subsystemLocked = (context?.lockedProjectSubsystemId ?? 0) > 0;

  const addItem = useCallback(() => {
    setSubmitError(null);
    setItems((current) => [...current, newPartRequestItemRow()]);
  }, []);

  const removeItem = useCallback((rowId: string) => {
    setSubmitError(null);
    setItems((current) => (current.length <= 1 ? current : current.filter((item) => item.rowId !== rowId)));
  }, []);

  const updateItem = useCallback((rowId: string, patch: Partial<PartRequestItemRow>) => {
    setSubmitError(null);
    setItems((current) => current.map((item) => (item.rowId === rowId ? { ...item, ...patch } : item)));
  }, []);

  const selectPart = useCallback(
    (rowId: string, partId: number | null) => {
      setSubmitError(null);
      const part = masterParts.find((item) => item.id === partId);
      setItems((current) =>
        current.map((item) => {
          if (item.rowId !== rowId) {
            return item;
          }

          if (!part) {
            return { ...newPartRequestItemRow(), rowId: item.rowId };
          }

          return {
            ...item,
            ...applyMasterPartToRow(part),
            rowId: item.rowId,
          };
        }),
      );
    },
    [masterParts],
  );

  const submitRequest = useCallback(async () => {
    if (!context) {
      return;
    }

    setSubmitted(true);
    setSubmitError(null);
    const errors = validatePartRequestItems(items, projectSubsystemId);
    if (hasPartRequestFieldErrors(errors)) {
      toast.warn('Please fix the highlighted part items before submitting.', 'Validation');
      return;
    }

    setSaving(true);
    try {
      const response = await mmsPartRequestService.savePartRequest({
        requestFrom: context.requestFrom,
        parentId: context.parentId,
        projectSubsystemId: projectSubsystemId as number,
        remarks: remarks.trim() || undefined,
        items: items.map((item) => ({
          partId: item.partId as number,
          requestedQty: item.requestedQty,
        })),
      });

      if (!isApiSuccess(response)) {
        const message = getApiMessage(response, 'Failed to submit part request.');
        setSubmitError(message);
        toast.error(message, 'Request failed');
        return;
      }

      toast.success(getApiMessage(response, 'Part request submitted successfully.'), 'Success');
      onHide();
      onSubmitted?.();
    } catch (error) {
      const message = await readApiErrorMessage(error, 'Failed to submit part request.');
      setSubmitError(message);
      toast.warn(message, 'Request blocked');
    } finally {
      setSaving(false);
    }
  }, [context, items, onHide, onSubmitted, projectSubsystemId, remarks, toast]);

  const footer = (
    <div className="dialog-footer">
      <Button label="Cancel" icon="pi pi-times" severity="secondary" outlined disabled={saving} onClick={onHide} />
      <Button label="Request" icon="pi pi-send" loading={saving} onClick={() => void submitRequest()} />
    </div>
  );

  return (
    <Dialog
      header="Part Request"
      visible={visible}
      onHide={onHide}
      className="master-dialog pm-schedule-dialog part-request-dialog"
      style={{ width: 'min(64rem, 96vw)' }}
      modal
      draggable={false}
      blockScroll
      footer={footer}
    >
      {context ? (
        <div className="part-request-dialog__body">
          <div className="part-request-dialog__source">
            <span className="part-request-dialog__source-label">Request From :</span>
            <strong>{formatPartRequestSourceLabel(context.requestFrom)}</strong>
          </div>

          <div className="part-request-dialog__summary">
            <div className="part-request-dialog__summary-item">
              <span>Equipment</span>
              <strong>{context.equipmentName}</strong>
            </div>
            <div className="part-request-dialog__summary-item">
              <span>{context.requestFrom === 'PM' ? 'Schedule Code' : 'Reference Code'}</span>
              <strong>{context.parentCode}</strong>
            </div>
            <div className="part-request-dialog__summary-item">
              <span>Subsystem *</span>
              {subsystemLocked || context.subsystems.length <= 1 ? (
                <strong>{selectedSubsystemName || context.subsystems[0]?.name || '—'}</strong>
              ) : (
                <Dropdown
                  value={projectSubsystemId}
                  options={context.subsystems}
                  optionLabel="name"
                  optionValue="id"
                  placeholder="Select subsystem"
                  className={`w-full${fieldErrors.subsystem ? ' p-invalid' : ''}`}
                  onChange={(event) => {
                    setSubmitError(null);
                    setProjectSubsystemId(event.value ?? null);
                  }}
                />
              )}
              {fieldErrors.subsystem ? (
                <small className="part-request-dialog__cell-error">{fieldErrors.subsystem}</small>
              ) : null}
            </div>
          </div>

          {submitError ? (
            <div className="part-request-dialog__alert" role="alert">
              <i className="pi pi-exclamation-triangle" aria-hidden />
              <span>{submitError}</span>
            </div>
          ) : null}

          <section className="part-request-dialog__items">
            <div className="part-request-dialog__items-head">
              <h3>Requested Parts</h3>
              <Button label="Add Item" icon="pi pi-plus" size="small" outlined onClick={addItem} />
            </div>

            {fieldErrors.items ? <small className="part-request-dialog__error">{fieldErrors.items}</small> : null}

            <div className="part-request-dialog__table-wrap">
              <table className="part-request-dialog__table compact-table">
                <thead>
                  <tr>
                    <th className="col-name">Part Name *</th>
                    <th className="col-no">Part Code</th>
                    <th className="col-desc">Description</th>
                    <th className="col-uom">UOM</th>
                    <th className="col-qty">Request Qty *</th>
                    <th className="col-action" aria-label="Remove row" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const rowErrors = fieldErrors.rows?.[item.rowId];
                    const selectedIds = items
                      .filter((row) => row.rowId !== item.rowId && row.partId != null)
                      .map((row) => row.partId as number);
                    const partOptions = masterParts.filter(
                      (part) => part.id === item.partId || !selectedIds.includes(part.id),
                    );

                    return (
                      <tr key={item.rowId}>
                        <td className="col-name">
                          <Dropdown
                            value={item.partId}
                            options={partOptions}
                            optionLabel="partName"
                            optionValue="id"
                            placeholder={loadingParts ? 'Loading parts…' : 'Select part'}
                            filter
                            filterBy="partName,partCode"
                            showClear
                            disabled={loadingParts}
                            className={`w-full${rowErrors?.partId ? ' p-invalid' : ''}`}
                            onChange={(event) => selectPart(item.rowId, event.value ?? null)}
                          />
                          {rowErrors?.partId ? (
                            <small className="part-request-dialog__cell-error">{rowErrors.partId}</small>
                          ) : null}
                        </td>
                        <td className="col-no">
                          <InputText value={item.partNumber} readOnly className="w-full" placeholder="—" />
                        </td>
                        <td className="col-desc">
                          <InputText value={item.partDescription} readOnly className="w-full" placeholder="—" />
                        </td>
                        <td className="col-uom">
                          <InputText value={item.uom} readOnly className="w-full" placeholder="—" />
                        </td>
                        <td className="col-qty">
                          <InputNumber
                            value={item.requestedQty}
                            onValueChange={(event) =>
                              updateItem(item.rowId, { requestedQty: event.value ?? 0 })
                            }
                            min={0}
                            max={item.maxStockQty != null && item.maxStockQty > 0 ? item.maxStockQty : undefined}
                            minFractionDigits={0}
                            maxFractionDigits={2}
                            className={`part-request-dialog__qty-input${rowErrors?.requestedQty ? ' p-invalid' : ''}`}
                          />
                          {item.minStockQty != null || item.maxStockQty != null ? (
                            <small className="part-request-dialog__qty-hint">
                              {item.minStockQty != null && item.minStockQty > 0
                                ? `Min ${formatQty(item.minStockQty)}`
                                : null}
                              {item.minStockQty != null &&
                              item.minStockQty > 0 &&
                              item.maxStockQty != null &&
                              item.maxStockQty > 0
                                ? ' · '
                                : null}
                              {item.maxStockQty != null && item.maxStockQty > 0
                                ? `Max ${formatQty(item.maxStockQty)}`
                                : null}
                            </small>
                          ) : null}
                          {rowErrors?.requestedQty ? (
                            <small className="part-request-dialog__cell-error">{rowErrors.requestedQty}</small>
                          ) : null}
                        </td>
                        <td className="col-action part-request-dialog__remove-cell">
                          <Button
                            type="button"
                            icon="pi pi-trash"
                            rounded
                            text
                            severity="danger"
                            disabled={items.length <= 1}
                            aria-label={`Remove item ${index + 1}`}
                            onClick={() => removeItem(item.rowId)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="part-request-dialog__remarks field">
            <label htmlFor="part-request-remarks">Remarks</label>
            <InputTextarea
              id="part-request-remarks"
              value={remarks}
              onChange={(event) => {
                setSubmitError(null);
                setRemarks(event.target.value);
              }}
              placeholder="Optional remarks for this part request"
              rows={3}
              className="w-full"
            />
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
