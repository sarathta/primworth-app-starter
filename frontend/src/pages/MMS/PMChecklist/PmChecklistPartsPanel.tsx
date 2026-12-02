import type { PartConsumptionState, PartRequestByParent } from '@/types/mmsPartRequest.types';
import { countPartRequestItems } from '@/types/mmsPartRequest.types';
import {
  getPartRequestStatusTone,
  type PartConsumptionFieldErrors,
} from '@/utils/mms/partRequestUtils';
import type { PmHighlightTone } from '@/utils/mms/pmScheduleUtils';
import PmChecklistPartsTable from './PmChecklistPartsTable';

function StatusPill({ label, tone }: { label: string; tone: PmHighlightTone }) {
  return <span className={`pm-pill pm-pill--${tone}`}>{label}</span>;
}

export interface PmChecklistPartsPanelProps {
  requests: PartRequestByParent[];
  loading: boolean;
  consumptionState: Record<number, PartConsumptionState>;
  fieldErrors: PartConsumptionFieldErrors;
  deletingItemId: number | null;
  onUpdateConsumption: (itemId: number, patch: Partial<PartConsumptionState>) => void;
  onDeleteItem: (itemId: number, partName: string) => void;
  allowConsumption?: boolean;
  allowDelete?: boolean;
  emptyHint?: string;
  introHint?: string;
}

export default function PmChecklistPartsPanel({
  requests,
  loading,
  consumptionState,
  fieldErrors,
  deletingItemId,
  onUpdateConsumption,
  onDeleteItem,
  allowConsumption = true,
  allowDelete = true,
  emptyHint = 'Use Request Part to submit parts for this execution.',
  introHint = 'Review allocation status and enter consume / return quantities before closing PM.',
}: PmChecklistPartsPanelProps) {
  const itemCount = countPartRequestItems(requests);

  if (loading) {
    return (
      <div className="pm-checklist-parts__loading">
        <i className="pi pi-spin pi-spinner" />
        <span>Loading part requests…</span>
      </div>
    );
  }

  if (itemCount === 0) {
    return (
      <div className="pm-checklist-parts__empty">
        <i className="pi pi-box" />
        <div>
          <strong>No part requests yet</strong>
          <p>{emptyHint}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pm-checklist-parts">
      <div className="pm-checklist-parts__intro">
        <div>
          <h3>Requested Parts</h3>
          <p>{introHint}</p>
        </div>
        <div className="pm-checklist-parts__summary">
          <span>
            <strong>{requests.length}</strong> request{requests.length === 1 ? '' : 's'}
          </span>
          <span>
            <strong>{itemCount}</strong> item{itemCount === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {requests.map((request) => {
        const tone = getPartRequestStatusTone(request.statusName);

        return (
          <section key={request.id} className="pm-checklist-parts__group">
            <header className="pm-checklist-parts__group-head">
              <div className="pm-checklist-parts__group-title">
                <i className="pi pi-sitemap" aria-hidden />
                <h4>{request.subsystemName || 'Subsystem'}</h4>
              </div>
              <div className="pm-checklist-parts__group-meta">
                <span className="pm-checklist-parts__group-code">{request.code}</span>
                <StatusPill label={request.statusName} tone={tone} />
                <span className="pm-checklist-parts__group-date">{request.requestedOn}</span>
                <span className="pm-checklist-parts__request-count">
                  {request.items.length} item{request.items.length === 1 ? '' : 's'}
                </span>
              </div>
            </header>

            <PmChecklistPartsTable
              requests={[request]}
              consumptionState={consumptionState}
              fieldErrors={fieldErrors}
              deletingItemId={deletingItemId}
              onUpdateConsumption={onUpdateConsumption}
              onDeleteItem={onDeleteItem}
              allowConsumption={allowConsumption}
              allowDelete={allowDelete}
              confirmGroup={`pm-checklist-part-delete-${request.id}`}
            />
          </section>
        );
      })}
    </div>
  );
}
