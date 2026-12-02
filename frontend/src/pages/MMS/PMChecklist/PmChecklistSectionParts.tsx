import { countPartRequestItems } from '@/types/mmsPartRequest.types';
import type { PartConsumptionState, PartRequestByParent } from '@/types/mmsPartRequest.types';
import type { PartConsumptionFieldErrors } from '@/utils/mms/partRequestUtils';
import PmChecklistPartsTable from './PmChecklistPartsTable';

export interface PmChecklistSectionPartsProps {
  projectSubsystemId: number;
  subsystemName: string;
  requests: PartRequestByParent[];
  expanded: boolean;
  hasErrors: boolean;
  consumptionState: Record<number, PartConsumptionState>;
  fieldErrors: PartConsumptionFieldErrors;
  deletingItemId: number | null;
  onToggle: (projectSubsystemId: number) => void;
  onUpdateConsumption: (itemId: number, patch: Partial<PartConsumptionState>) => void;
  onDeleteItem: (itemId: number, partName: string) => void;
}

export default function PmChecklistSectionParts({
  projectSubsystemId,
  subsystemName,
  requests,
  expanded,
  hasErrors,
  consumptionState,
  fieldErrors,
  deletingItemId,
  onToggle,
  onUpdateConsumption,
  onDeleteItem,
}: PmChecklistSectionPartsProps) {
  const itemCount = countPartRequestItems(requests);
  const requestCodes = requests
    .map((request) => request.code)
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={`pm-checklist-section-parts${expanded ? ' pm-checklist-section-parts--open' : ''}${hasErrors ? ' pm-checklist-section-parts--invalid' : ''}`}>
      <button
        type="button"
        className="pm-checklist-section-parts__toggle"
        onClick={() => onToggle(projectSubsystemId)}
        aria-expanded={expanded}
      >
        <i className={`pi ${expanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} aria-hidden />
        <span>Parts</span>
        <span className="pm-checklist-section-parts__count">
          {itemCount} item{itemCount === 1 ? '' : 's'}
        </span>
        {hasErrors ? <span className="pm-checklist-section-parts__hint">Enter consume / return qty</span> : null}
        {requestCodes ? <span className="pm-checklist-section-parts__code">{requestCodes}</span> : null}
      </button>

      {expanded ? (
        itemCount === 0 ? (
          <div className="pm-checklist-section-parts__empty">No parts requested for {subsystemName}.</div>
        ) : (
          <PmChecklistPartsTable
            requests={requests}
            consumptionState={consumptionState}
            fieldErrors={fieldErrors}
            deletingItemId={deletingItemId}
            onUpdateConsumption={onUpdateConsumption}
            onDeleteItem={onDeleteItem}
            confirmGroup={`pm-checklist-section-part-delete-${projectSubsystemId}`}
          />
        )
      ) : null}
    </div>
  );
}
