import { useCallback, useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsPartRequestService } from '@/services/mmsPartRequestService';
import type { BreakdownItem } from '@/types/mmsBreakdown.types';
import type { PartConsumptionState, PartRequestByParent } from '@/types/mmsPartRequest.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import { isBreakdownClosedStatus, formatLabourDuration } from '@/utils/mms/breakdownUtils';
import { buildInitialPartConsumptionState } from '@/utils/mms/partRequestUtils';
import PmChecklistPartsPanel from '../PMChecklist/PmChecklistPartsPanel';
import '../PMChecklist/PMChecklist.scss';

function displayValue(value?: string | number | null) {
  if (value == null) {
    return '—';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '—';
  }

  const trimmed = value.trim();
  return trimmed || '—';
}

function ReadField({
  icon,
  label,
  value,
  multiline = false,
}: {
  icon: string;
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className={`icon-field${multiline ? ' icon-field--textarea' : ''}`}>
        <span className="icon-field__icon">
          <i className={icon} />
        </span>
        <div
          className={`breakdown-resolution-dialog__value${multiline ? ' breakdown-resolution-dialog__value--multiline' : ''}`}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

export interface BreakdownPartsDialogProps {
  visible: boolean;
  breakdown: BreakdownItem | null;
  partsRefreshKey: number;
  canRequest: boolean;
  onHide: () => void;
  onRequestPart: () => void;
}

export default function BreakdownPartsDialog({
  visible,
  breakdown,
  partsRefreshKey,
  canRequest,
  onHide,
  onRequestPart,
}: BreakdownPartsDialogProps) {
  const toast = useAppToast();
  const [partRequests, setPartRequests] = useState<PartRequestByParent[]>([]);
  const [partConsumptionState, setPartConsumptionState] = useState<Record<number, PartConsumptionState>>({});
  const [loadingParts, setLoadingParts] = useState(false);
  const [deletingPartItemId, setDeletingPartItemId] = useState<number | null>(null);

  const isClosed = breakdown != null && isBreakdownClosedStatus(breakdown.statusName);
  const resolution = isClosed ? breakdown?.resolution : null;

  const loadParts = useCallback(async () => {
    if (breakdown == null) {
      setPartRequests([]);
      setPartConsumptionState({});
      return;
    }

    setLoadingParts(true);
    try {
      const response = await mmsPartRequestService.getPartRequestsByParent(
        'BREAKDOWN',
        breakdown.id,
        undefined,
        isBreakdownClosedStatus(breakdown.statusName),
      );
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

    void loadParts();
  }, [loadParts, partsRefreshKey, visible]);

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

  return (
    <Dialog
      header={
        breakdown
          ? isClosed
            ? `Breakdown Details · ${breakdown.breakdownCode}`
            : `Requested Parts · ${breakdown.breakdownCode}`
          : 'Requested Parts'
      }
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
          {canRequest ? (
            <Button
              label="Request Part"
              icon="pi pi-shopping-cart"
              severity="secondary"
              outlined
              onClick={onRequestPart}
            />
          ) : null}
          <Button label="Close" icon="pi pi-times" severity="secondary" outlined onClick={onHide} />
        </div>
      }
    >
      <div className="dialog-form breakdown-dialog__form breakdown-close-dialog__form">
        <p className="field-hint field-hint--block">
          {isClosed
            ? breakdown
              ? `Resolution and part request history for ${breakdown.equipmentName}.`
              : 'Resolution and part request history for this breakdown.'
            : breakdown
              ? `Open part requests for ${breakdown.equipmentName}. Consume and return quantities are entered when closing the breakdown.`
              : 'Open part requests for this breakdown.'}
        </p>

        {isClosed ? (
          !resolution ? (
            <div className="pm-checklist-parts__empty">
              <i className="pi pi-info-circle" />
              <div>
                <strong>No resolution recorded</strong>
                <p>This breakdown is closed, but resolution details were not found.</p>
              </div>
            </div>
          ) : (
            <>
              <ReadField icon="pi pi-search" label="Root Cause" value={displayValue(resolution.rootCause)} multiline />
              <ReadField
                icon="pi pi-wrench"
                label="Corrective Action"
                value={displayValue(resolution.correctiveAction)}
                multiline
              />
              <ReadField
                icon="pi pi-align-left"
                label="Resolution Details"
                value={displayValue(resolution.resolutionDetails)}
                multiline
              />
              <ReadField
                icon="pi pi-shield"
                label="Preventive Suggestion"
                value={displayValue(resolution.preventiveSuggestion)}
                multiline
              />
              <div className="breakdown-close-dialog__grid">
                <ReadField icon="pi pi-clock" label="Labour Hours" value={formatLabourDuration(resolution.labourHours)} />
                <ReadField icon="pi pi-wallet" label="Labour Cost" value={displayValue(resolution.labourCost)} />
              </div>
              <div className="breakdown-close-dialog__grid">
                <ReadField icon="pi pi-calendar" label="Occurred On" value={displayValue(breakdown?.occurredOn)} />
                <ReadField icon="pi pi-calendar" label="Actual Start" value={displayValue(breakdown?.actualStartTime)} />
              </div>
              <div className="breakdown-close-dialog__grid">
                <ReadField icon="pi pi-calendar" label="Actual End" value={displayValue(breakdown?.actualEndTime)} />
                <ReadField icon="pi pi-calendar" label="Closed On" value={displayValue(resolution.closedOn)} />
              </div>
              <ReadField icon="pi pi-user" label="Closed By" value={displayValue(resolution.closedBy)} />
              <ReadField icon="pi pi-comment" label="Remarks" value={displayValue(resolution.remarks)} />
            </>
          )
        ) : null}

        <section className="breakdown-close-dialog__parts pm-checklist-root">
          <PmChecklistPartsPanel
            requests={partRequests}
            loading={loadingParts}
            consumptionState={partConsumptionState}
            fieldErrors={{}}
            deletingItemId={deletingPartItemId}
            allowConsumption={false}
            allowDelete={canRequest}
            emptyHint={
              isClosed
                ? 'No part requests were recorded for this breakdown.'
                : 'Use Request Part to add parts for this breakdown.'
            }
            introHint={
              isClosed
                ? 'Parts requested, allocated, consumed, and returned for this breakdown.'
                : 'Review requested and allocated quantities. Consume / return is captured on Close.'
            }
            onUpdateConsumption={() => undefined}
            onDeleteItem={(itemId, partName) => void handleDeletePartItem(itemId, partName)}
          />
        </section>
      </div>
    </Dialog>
  );
}
