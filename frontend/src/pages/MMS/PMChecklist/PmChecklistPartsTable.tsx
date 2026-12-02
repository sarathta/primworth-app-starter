import { Button } from 'primereact/button';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { InputNumber } from 'primereact/inputnumber';
import type { PartConsumptionState, PartRequestByParent } from '@/types/mmsPartRequest.types';
import {
  formatQty,
  type PartConsumptionFieldErrors,
} from '@/utils/mms/partRequestUtils';

export interface PmChecklistPartsTableProps {
  requests: PartRequestByParent[];
  consumptionState: Record<number, PartConsumptionState>;
  fieldErrors: PartConsumptionFieldErrors;
  deletingItemId: number | null;
  onUpdateConsumption: (itemId: number, patch: Partial<PartConsumptionState>) => void;
  onDeleteItem: (itemId: number, partName: string) => void;
  confirmGroup?: string;
  allowConsumption?: boolean;
  allowDelete?: boolean;
}

export default function PmChecklistPartsTable({
  requests,
  consumptionState,
  fieldErrors,
  deletingItemId,
  onUpdateConsumption,
  onDeleteItem,
  confirmGroup = 'pm-checklist-part-delete',
  allowConsumption = true,
  allowDelete = true,
}: PmChecklistPartsTableProps) {
  const confirmDeleteItem = (itemId: number, partName: string) => {
    confirmDialog({
      group: confirmGroup,
      header: 'Delete Part Item',
      message: `Remove "${partName}" from this part request? This action cannot be undone.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: () => onDeleteItem(itemId, partName),
    });
  };

  return (
    <>
      <ConfirmDialog group={confirmGroup} />
      {requests.map((request) => (
        <div key={request.id} className="pm-checklist-parts__table-wrap">
          <table className="pm-checklist-parts__table compact-table">
            <thead>
              <tr>
                <th className="col-name">Part Name</th>
                <th className="col-no">Part Code</th>
                <th className="col-desc">Description</th>
                <th className="col-qty">UOM</th>
                <th className="col-qty">Requested</th>
                <th className="col-qty">Allocated</th>
                <th className="col-qty">Consume</th>
                <th className="col-qty">Return</th>
                {allowDelete ? <th className="col-action">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {request.items.map((item) => {
                const allocated = item.allocatedQty > 0;
                const entry = consumptionState[item.id];
                const itemError = fieldErrors[item.id];
                const canDelete = allowDelete && !allocated;

                return (
                  <tr
                    key={item.id}
                    className={`pm-checklist-parts__row${allocated ? ' pm-checklist-parts__row--allocated' : ''}${itemError ? ' pm-checklist-parts__row--invalid' : ''}`}
                  >
                    <td className="col-name">{item.partName}</td>
                    <td className="col-no">{item.partNumber?.trim() || '—'}</td>
                    <td className="col-desc">{item.partDescription?.trim() || '—'}</td>
                    <td className="col-qty pm-checklist-parts__qty-read">{item.uom?.trim() || '—'}</td>
                    <td className="col-qty pm-checklist-parts__qty-read">{formatQty(item.requestedQty)}</td>
                    <td className="col-qty pm-checklist-parts__qty-read">{formatQty(item.allocatedQty)}</td>
                    <td className="col-qty pm-checklist-parts__qty-cell">
                      {allocated && allowConsumption ? (
                        <InputNumber
                          value={entry?.consumedQty ?? 0}
                          onValueChange={(event) =>
                            onUpdateConsumption(item.id, { consumedQty: event.value ?? 0 })
                          }
                          min={0}
                          max={item.allocatedQty}
                          minFractionDigits={0}
                          maxFractionDigits={2}
                          title={itemError ?? undefined}
                          className={`pm-checklist-parts__qty-input${itemError ? ' p-invalid' : ''}`}
                        />
                      ) : (
                        <span className="pm-checklist-parts__qty-muted">
                          {allocated ? formatQty(item.consumedQty) : '—'}
                        </span>
                      )}
                    </td>
                    <td className="col-qty pm-checklist-parts__qty-cell">
                      {allocated && allowConsumption ? (
                        <InputNumber
                          value={entry?.returnedQty ?? 0}
                          onValueChange={(event) =>
                            onUpdateConsumption(item.id, { returnedQty: event.value ?? 0 })
                          }
                          min={0}
                          max={item.allocatedQty}
                          minFractionDigits={0}
                          maxFractionDigits={2}
                          title={itemError ?? undefined}
                          className={`pm-checklist-parts__qty-input${itemError ? ' p-invalid' : ''}`}
                        />
                      ) : (
                        <span className="pm-checklist-parts__qty-muted">
                          {allocated ? formatQty(item.returnedQty) : '—'}
                        </span>
                      )}
                    </td>
                    {allowDelete ? (
                      <td className="col-action pm-checklist-parts__action-cell">
                        {canDelete ? (
                          <Button
                            type="button"
                            icon="pi pi-trash"
                            rounded
                            text
                            severity="danger"
                            loading={deletingItemId === item.id}
                            aria-label={`Delete ${item.partName}`}
                            onClick={() => confirmDeleteItem(item.id, item.partName)}
                          />
                        ) : (
                          <span className="pm-checklist-parts__qty-muted">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
