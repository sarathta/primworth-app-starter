import type { PartRequestItemRow } from '@/types/mmsPartRequest.types';
import type {
  ClosePmExecutionPartItem,
  PartConsumptionState,
  PartRequestByParent,
} from '@/types/mmsPartRequest.types';
import type { PmHighlightTone } from '@/utils/mms/pmScheduleUtils';

export type PartRequestFieldErrors = {
  items?: string;
  subsystem?: string;
  rows?: Record<string, Partial<Record<'partId' | 'requestedQty', string>>>;
};

export type PartConsumptionFieldErrors = Record<number, string>;

export function validatePartRequestItems(
  items: PartRequestItemRow[],
  projectSubsystemId?: number | null,
): PartRequestFieldErrors {
  const errors: PartRequestFieldErrors = {};

  if (!projectSubsystemId || projectSubsystemId <= 0) {
    errors.subsystem = 'Select a subsystem.';
  }

  if (items.length === 0) {
    errors.items = 'Add at least one part item.';
    return errors;
  }

  const rowErrors: Record<string, Partial<Record<'partId' | 'requestedQty', string>>> = {};
  const selectedPartIds = new Set<number>();

  for (const item of items) {
    const itemErrors: Partial<Record<'partId' | 'requestedQty', string>> = {};

    if (item.partId == null || item.partId <= 0) {
      itemErrors.partId = 'Select a part.';
    } else if (selectedPartIds.has(item.partId)) {
      itemErrors.partId = 'This part is already added.';
    } else {
      selectedPartIds.add(item.partId);
    }

    if (!Number.isFinite(item.requestedQty) || item.requestedQty <= 0) {
      itemErrors.requestedQty = 'Quantity must be greater than zero.';
    } else if (item.minStockQty != null && item.minStockQty > 0 && item.requestedQty < item.minStockQty) {
      itemErrors.requestedQty = `Minimum quantity is ${formatQty(item.minStockQty)}.`;
    } else if (item.maxStockQty != null && item.maxStockQty > 0 && item.requestedQty > item.maxStockQty) {
      itemErrors.requestedQty = `Maximum quantity is ${formatQty(item.maxStockQty)}.`;
    }

    if (Object.keys(itemErrors).length > 0) {
      rowErrors[item.rowId] = itemErrors;
    }
  }

  if (Object.keys(rowErrors).length > 0) {
    errors.rows = rowErrors;
  }

  return errors;
}

export function hasPartRequestFieldErrors(errors: PartRequestFieldErrors): boolean {
  return Boolean(errors.items) || Boolean(errors.subsystem) || Boolean(errors.rows && Object.keys(errors.rows).length > 0);
}

export function applyMasterPartToRow(part: {
  id: number;
  partCode: string;
  partName: string;
  specification?: string | null;
  uom?: string | null;
  minStockQty?: number | null;
  maxStockQty?: number | null;
}): Partial<PartRequestItemRow> {
  const minQty = part.minStockQty ?? null;
  const suggestedQty = minQty != null && minQty > 0 ? minQty : 1;

  return {
    partId: part.id,
    partName: part.partName,
    partNumber: part.partCode,
    partDescription: part.specification?.trim() ?? '',
    uom: part.uom?.trim() ?? '',
    minStockQty: minQty,
    maxStockQty: part.maxStockQty ?? null,
    requestedQty: suggestedQty,
  };
}

export function formatPartRequestSourceLabel(source: string): string {
  return source.trim().toUpperCase();
}

export function buildInitialPartConsumptionState(
  requests: PartRequestByParent[],
): Record<number, PartConsumptionState> {
  const state: Record<number, PartConsumptionState> = {};

  for (const request of requests) {
    for (const item of request.items) {
      if (item.allocatedQty > 0) {
        state[item.id] = {
          itemId: item.id,
          consumedQty: item.consumedQty,
          returnedQty: item.returnedQty,
        };
      }
    }
  }

  return state;
}

export function getPartConsumptionFieldErrors(
  requests: PartRequestByParent[],
  state: Record<number, PartConsumptionState>,
): PartConsumptionFieldErrors {
  const errors: PartConsumptionFieldErrors = {};

  for (const request of requests) {
    for (const item of request.items) {
      if (item.allocatedQty <= 0) {
        continue;
      }

      const entry = state[item.id];
      if (!entry) {
        errors[item.id] = 'Enter consume and return quantities.';
        continue;
      }

      const consumed = entry.consumedQty;
      const returned = entry.returnedQty;

      if (!Number.isFinite(consumed) || !Number.isFinite(returned) || consumed < 0 || returned < 0) {
        errors[item.id] = 'Quantities must be zero or greater.';
        continue;
      }

      if (Math.abs(consumed + returned - item.allocatedQty) > 0.0001) {
        if (consumed === 0 && returned === 0) {
          errors[item.id] = `Enter consume and return quantities totaling allocated (${formatQty(item.allocatedQty)}).`;
        } else {
          errors[item.id] = `Consume + return must equal allocated (${formatQty(item.allocatedQty)}).`;
        }
      }
    }
  }

  return errors;
}

export function buildClosePmPartItemsPayload(
  requests: PartRequestByParent[],
  state: Record<number, PartConsumptionState>,
): ClosePmExecutionPartItem[] {
  const items: ClosePmExecutionPartItem[] = [];

  for (const request of requests) {
    for (const item of request.items) {
      if (item.allocatedQty <= 0) {
        continue;
      }

      const entry = state[item.id];
      if (!entry) {
        continue;
      }

      items.push({
        itemId: item.id,
        consumedQty: entry.consumedQty,
        returnedQty: entry.returnedQty,
      });
    }
  }

  return items;
}

export function getPartRequestStatusTone(statusName: string): PmHighlightTone {
  const normalized = statusName.trim().toLowerCase();

  if (normalized.includes('open')) {
    return 'orange';
  }

  if (normalized.includes('progress') || normalized.includes('allocated') || normalized.includes('partial')) {
    return 'blue';
  }

  if (normalized.includes('complete') || normalized.includes('closed') || normalized.includes('fulfilled')) {
    return 'green';
  }

  if (normalized.includes('cancel')) {
    return 'red';
  }

  return 'neutral';
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}
