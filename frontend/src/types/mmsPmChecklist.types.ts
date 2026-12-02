import type { ClosePmExecutionPartItem } from '@/types/mmsPartRequest.types';
import { currentEngineerId } from '@/types/mmsPmExecution.types';

export interface PmInProgressExecutionItem {
  id: number;
  executionCode: string;
  pmScheduleId: number;
  scheduleCode: string;
  projectEquipmentId: number;
  projectSubsystemId?: number | null;
  subsystemName?: string | null;
  equipmentName: string;
  equipmentPath: string;
  title: string;
  frequencyName: string;
  plannedDueDate: string;
  startTime?: string | null;
  assignedTo?: string | null;
  checklistItemCount: number;
  subsystemCount: number;
}

export interface PmInProgressExecutionListResponse {
  executions: PmInProgressExecutionItem[];
}

export interface PmExecutionChecklistItem {
  checklistId: number;
  projectSubsystemId: number;
  name: string;
  whatToCheck?: string | null;
  howToCheck?: string | null;
  sequenceNo: number;
  isMandatory: boolean;
  inputRequired: boolean;
  inputType?: string | null;
}

export interface PmExecutionChecklistSubsystem {
  projectSubsystemId: number;
  subsystemName: string;
  disciplineName?: string | null;
  items: PmExecutionChecklistItem[];
}

export interface PmExecutionChecklistResponse {
  executionId: number;
  executionCode: string;
  pmScheduleId: number;
  scheduleCode: string;
  equipmentName: string;
  equipmentPath: string;
  title: string;
  frequencyName: string;
  plannedDueDate: string;
  startTime?: string | null;
  assignedTo?: string | null;
  subsystems: PmExecutionChecklistSubsystem[];
}

export interface PmChecklistItemState {
  checklistId: number;
  projectSubsystemId: number;
  isChecked: boolean;
  value: string;
}

export interface ClosePmExecutionRequest {
  employeeId?: string;
  projectSubsystemId?: number | null;
  remarks?: string;
  items: Array<{
    checklistId: number;
    projectSubsystemId: number;
    isChecked: boolean;
    value?: string;
  }>;
  partItems?: Array<{
    itemId: number;
    consumedQty: number;
    returnedQty: number;
  }>;
}

export function checklistItemKey(checklistId: number, projectSubsystemId: number): string {
  return `${projectSubsystemId}-${checklistId}`;
}

export function flattenChecklistItems(detail: PmExecutionChecklistResponse | null): PmExecutionChecklistItem[] {
  return detail?.subsystems.flatMap((subsystem) => subsystem.items) ?? [];
}

export function buildInitialChecklistState(detail: PmExecutionChecklistResponse | null): Record<string, PmChecklistItemState> {
  const state: Record<string, PmChecklistItemState> = {};

  for (const item of flattenChecklistItems(detail)) {
    const key = checklistItemKey(item.checklistId, item.projectSubsystemId);
    state[key] = {
      checklistId: item.checklistId,
      projectSubsystemId: item.projectSubsystemId,
      isChecked: false,
      value: '',
    };
  }

  return state;
}

export function getPmChecklistFieldErrors(
  items: PmExecutionChecklistItem[],
  state: Record<string, PmChecklistItemState>,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const item of items) {
    const key = checklistItemKey(item.checklistId, item.projectSubsystemId);
    const entry = state[key];

    if (!entry) {
      errors[key] = 'Missing response for this item.';
      continue;
    }

    if (item.isMandatory && !entry.isChecked) {
      errors[key] = 'Mandatory item must be checked.';
      continue;
    }

    if (item.inputRequired && entry.isChecked && !entry.value.trim()) {
      errors[key] = 'Enter a value for this item.';
    }
  }

  return errors;
}

export function validatePmChecklistClose(
  items: PmExecutionChecklistItem[],
  state: Record<string, PmChecklistItemState>,
): string | null {
  const errors = getPmChecklistFieldErrors(items, state);
  return Object.values(errors)[0] ?? null;
}

export function buildClosePmExecutionPayload(
  state: Record<string, PmChecklistItemState>,
  remarks: string,
  partItems?: ClosePmExecutionPartItem[],
  projectSubsystemId?: number | null,
): ClosePmExecutionRequest {
  const items = Object.values(state).filter(
    (entry) => projectSubsystemId == null || entry.projectSubsystemId === projectSubsystemId,
  );

  return {
    employeeId: currentEngineerId(),
    projectSubsystemId: projectSubsystemId ?? undefined,
    remarks: remarks.trim() || undefined,
    items: items.map((entry) => ({
      checklistId: entry.checklistId,
      projectSubsystemId: entry.projectSubsystemId,
      isChecked: entry.isChecked,
      value: entry.value.trim() || undefined,
    })),
    partItems: partItems && partItems.length > 0 ? partItems : undefined,
  };
}
