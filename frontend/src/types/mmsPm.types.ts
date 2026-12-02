export type PmScheduleDialogMode = 'add' | 'edit';
export type PmScheduleScreenTab = 'list' | 'create';

export const PM_SCHEDULE_OPEN_STATUS = 'open';

export interface PmScheduleItem {
  id: number;
  scheduleCode: string;
  projectEquipmentId: number;
  equipmentName: string;
  equipmentPath: string;
  title: string;
  description?: string | null;
  frequencyId: number;
  frequencyName: string;
  nextDueDate: string;
  estimatedHours?: number | null;
  statusId: number;
  statusName: string;
  itemCount: number;
  assigneeCount: number;
  assignedSummary?: string | null;
  isActive: boolean;
  dueStatus: string;
}

export interface PmScheduleListResponse {
  schedules: PmScheduleItem[];
}

export interface SavePmScheduleRequest {
  projectEquipmentId: number;
  title: string;
  description?: string;
  frequencyId: number;
  nextDueDate: string;
  estimatedHours?: number | null;
  isActive: boolean;
}

export interface SavePmScheduleItemRequest {
  projectSubsystemId: number;
  assignedEmployeeId: string;
}

export interface UpdatePmScheduleRequest {
  title: string;
  description?: string;
  frequencyId: number;
  nextDueDate: string;
  estimatedHours?: number | null;
  isActive: boolean;
  items?: SavePmScheduleItemRequest[];
}

export interface SavePmScheduleItemsRequest {
  items: SavePmScheduleItemRequest[];
}

export interface PmEngineerOption {
  id: string;
  name: string;
  label: string;
}

export interface PmEngineerListResponse {
  engineers: PmEngineerOption[];
}

export interface PmAvailableSubsystem {
  projectSubsystemId: number;
  subsystemName: string;
}

export interface PmAvailableDisciplineGroup {
  disciplineId: number;
  disciplineName: string;
  subsystems: PmAvailableSubsystem[];
}

export interface PmEquipmentSubsystemGroupResponse {
  projectEquipmentId: number;
  disciplines: PmAvailableDisciplineGroup[];
}

export interface PmScheduleAssignedItem {
  id: number;
  projectSubsystemId: number;
  subsystemName: string;
  assignedEmployeeId: string;
  assignedEmployeeLabel: string;
  statusId: number;
  statusName: string;
  nextDueDate: string;
  dueStatus: string;
}

export interface PmScheduleDisciplineGroup {
  disciplineId: number;
  disciplineName: string;
  items: PmScheduleAssignedItem[];
}

export interface PmScheduleDetail {
  id: number;
  scheduleCode: string;
  projectEquipmentId: number;
  equipmentName: string;
  equipmentPath: string;
  title: string;
  description?: string | null;
  frequencyId: number;
  frequencyName: string;
  nextDueDate: string;
  estimatedHours?: number | null;
  statusId: number;
  statusName: string;
  isActive: boolean;
  dueStatus: string;
  disciplines: PmScheduleDisciplineGroup[];
}

export interface PmScheduleDeleteImpact {
  scheduleId: number;
  scheduleCode: string;
  title: string;
  executionCount: number;
  checklistHistoryCount: number;
}

export interface PmScheduleAssignmentRow {
  projectSubsystemId: number;
  subsystemName: string;
  disciplineId: number;
  disciplineName: string;
  selected: boolean;
  assignedEmployeeId: string | null;
}

export interface PmScheduleDialogState {
  mode: PmScheduleDialogMode;
  scheduleId: number | null;
  scheduleCode: string;
  projectId: number | null;
  projectFacilityId: number | null;
  projectEquipmentId: number | null;
  title: string;
  description: string;
  frequencyId: number | null;
  nextDueDate: string;
  estimatedHours: number | null;
  statusId: number | null;
  isActive: boolean;
}

export const MMS_FREQUENCY_TABLE_KEY = 'global_master_frequency';
export const MMS_STATUS_TABLE_KEY = 'global_master_status';

export function newPmScheduleDialogState(): PmScheduleDialogState {
  return {
    mode: 'add',
    scheduleId: null,
    scheduleCode: '',
    projectId: null,
    projectFacilityId: null,
    projectEquipmentId: null,
    title: '',
    description: '',
    frequencyId: null,
    nextDueDate: '',
    estimatedHours: null,
    statusId: null,
    isActive: true,
  };
}
