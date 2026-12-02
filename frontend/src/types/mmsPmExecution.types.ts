import { getUserData } from '@/auth';
import type { PartRequestByParent } from '@/types/mmsPartRequest.types';

/** Employee id of the user who is signed in. Read on each call so it follows the session. */
export function currentEngineerId(): string {
  const data = getUserData();
  const id = data?.id ?? data?.user_id ?? data?.employee_id ?? data?.employeeId;
  return id == null ? '' : String(id);
}

export interface PmAssignedScheduleItem {
  id: number;
  projectSubsystemId: number;
  subsystemName: string;
  disciplineId: number;
  disciplineName: string;
  statusId: number;
  statusName: string;
  nextDueDate: string;
  dueStatus: string;
}

export interface PmAssignedSchedule {
  id: number;
  scheduleCode: string;
  projectEquipmentId: number;
  equipmentName: string;
  equipmentPath: string;
  title: string;
  frequencyId: number;
  frequencyName: string;
  nextDueDate: string;
  estimatedHours?: number | null;
  statusId: number;
  statusName: string;
  isActive: boolean;
  dueStatus: string;
  itemCount: number;
  items: PmAssignedScheduleItem[];
}

export interface PmAssignedScheduleListResponse {
  schedules: PmAssignedSchedule[];
}

export interface StartAssignedPmExecutionRequest {
  employeeId: string;
}

export const PM_EXECUTION_HISTORY_TAKE = 5;

export interface PmScheduleExecutionHistoryItem {
  checklistId: number;
  name: string;
  whatToCheck?: string | null;
  howToCheck?: string | null;
  isMandatory: boolean;
  isChecked: boolean;
  value?: string | null;
}

export interface PmScheduleExecutionHistorySubsystem {
  projectSubsystemId: number;
  subsystemName: string;
  items: PmScheduleExecutionHistoryItem[];
}

export interface PmScheduleExecutionHistoryRecord {
  closedOn: string;
  closedBy?: string | null;
  startTime?: string | null;
  remarks?: string | null;
  subsystems: PmScheduleExecutionHistorySubsystem[];
  partRequests: PartRequestByParent[];
}

export interface PmScheduleExecutionHistoryResponse {
  scheduleId: number;
  scheduleCode: string;
  title: string;
  equipmentName: string;
  records: PmScheduleExecutionHistoryRecord[];
}
