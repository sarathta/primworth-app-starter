export type BreakdownDialogMode = 'add' | 'edit';

export const BREAKDOWN_OPEN_STATUS = 'open';

export interface BreakdownSubsystemItem {
  projectSubsystemId: number;
  subsystemName: string;
}

export interface BreakdownItem {
  id: number;
  breakdownCode: string;
  projectEquipmentId: number;
  equipmentName: string;
  equipmentPath: string;
  severityId: number;
  severityName: string;
  reportedOn: string;
  occurredOn?: string | null;
  dueStatus?: string;
  startTime?: string | null;
  endTime?: string | null;
  actualStartTime?: string | null;
  actualEndTime?: string | null;
  failureDescription: string;
  assignedTo?: string | null;
  statusId: number;
  statusName: string;
  remarks?: string | null;
  subsystemCount: number;
  subsystemSummary: string;
  subsystems: BreakdownSubsystemItem[];
  resolution?: BreakdownResolutionDetails | null;
}

export interface BreakdownListResponse {
  breakdowns: BreakdownItem[];
}

export interface SaveBreakdownRequest {
  projectEquipmentId: number;
  severityId: number;
  failureDescription: string;
  assignedTo?: string;
  remarks?: string;
  occurredOn: string;
  projectSubsystemIds: number[];
}

export interface UpdateBreakdownRequest {
  severityId: number;
  failureDescription: string;
  assignedTo?: string;
  remarks?: string;
  occurredOn: string;
  projectSubsystemIds: number[];
}

export interface BreakdownDialogState {
  mode: BreakdownDialogMode;
  breakdownId: number | null;
  breakdownCode: string;
  projectId: number | null;
  projectFacilityId: number | null;
  projectEquipmentId: number | null;
  projectSubsystemIds: number[];
  severityId: number | null;
  occurredOn: Date | null;
  failureDescription: string;
  assignedTo: string;
  remarks: string;
}

export interface CloseBreakdownPartItem {
  itemId: number;
  consumedQty: number;
  returnedQty: number;
}

export interface CloseBreakdownRequest {
  rootCause: string;
  correctiveAction?: string;
  resolutionDetails?: string;
  preventiveSuggestion?: string;
  remarks?: string;
  labourHours?: number | null;
  labourCost?: number | null;
  actualStartTime: string;
  actualEndTime: string;
  partItems?: CloseBreakdownPartItem[];
}

export interface BreakdownResolutionDetails {
  rootCause: string;
  correctiveAction?: string | null;
  resolutionDetails?: string | null;
  preventiveSuggestion?: string | null;
  remarks?: string | null;
  labourHours?: number | null;
  labourCost?: number | null;
  closedOn?: string | null;
  closedBy?: string | null;
}

export interface BreakdownResolutionForm {
  rootCause: string;
  correctiveAction: string;
  resolutionDetails: string;
  preventiveSuggestion: string;
  remarks: string;
  labourHours: number | null;
  labourMinutes: number;
  labourCost: number | null;
  actualStartTime: Date | null;
  actualEndTime: Date | null;
}

export function newBreakdownResolutionForm(): BreakdownResolutionForm {
  return {
    rootCause: '',
    correctiveAction: '',
    resolutionDetails: '',
    preventiveSuggestion: '',
    remarks: '',
    labourHours: null,
    labourMinutes: 0,
    labourCost: null,
    actualStartTime: null,
    actualEndTime: null,
  };
}

export function newBreakdownDialogState(): BreakdownDialogState {
  return {
    mode: 'add',
    breakdownId: null,
    breakdownCode: '',
    projectId: null,
    projectFacilityId: null,
    projectEquipmentId: null,
    projectSubsystemIds: [],
    severityId: null,
    occurredOn: new Date(),
    failureDescription: '',
    assignedTo: '',
    remarks: '',
  };
}
