import type { PartRequestByParent } from '@/types/mmsPartRequest.types';
import type {
  PmAssignedSchedule,
  PmAssignedScheduleItem,
  PmScheduleExecutionHistoryItem,
  PmScheduleExecutionHistoryRecord,
  PmScheduleExecutionHistorySubsystem,
} from '@/types/mmsPmExecution.types';
import { PM_SCHEDULE_OPEN_STATUS } from '@/types/mmsPm.types';

export type { PmHighlightTone } from '@/utils/mms/pmScheduleUtils';
export {
  formatEstimatedHours,
  getDueDateHighlight,
  getDueStatusDisplayTone,
  getFrequencyTone,
  getStatusDisplayTone,
} from '@/utils/mms/pmScheduleUtils';

export type PmAssignedDisciplineGroup = {
  disciplineId: number;
  disciplineName: string;
  items: PmAssignedScheduleItem[];
};

export function isOpenPmStatus(statusName: string): boolean {
  return statusName.trim().toLowerCase() === PM_SCHEDULE_OPEN_STATUS;
}

export function isDueTodayStatus(dueStatus: string): boolean {
  return dueStatus.trim().toLowerCase() === 'due today';
}

export function isStartableDueStatus(dueStatus: string): boolean {
  const normalized = dueStatus.trim().toLowerCase();
  return normalized === 'due today' || normalized === 'overdue';
}

export function canStartAssignedItem(item: PmAssignedScheduleItem): boolean {
  return isOpenPmStatus(item.statusName) && isStartableDueStatus(item.dueStatus);
}

export function canStartAssignedSchedule(schedule: PmAssignedSchedule): boolean {
  return schedule.isActive && (schedule.items ?? []).some((item) => canStartAssignedItem(item));
}

export function groupAssignedItemsByDiscipline(items: PmAssignedScheduleItem[]): PmAssignedDisciplineGroup[] {
  const groups = new Map<number, PmAssignedDisciplineGroup>();

  for (const item of items) {
    const existing = groups.get(item.disciplineId);
    if (existing) {
      existing.items.push(item);
      continue;
    }

    groups.set(item.disciplineId, {
      disciplineId: item.disciplineId,
      disciplineName: item.disciplineName,
      items: [item],
    });
  }

  return [...groups.values()].sort((left, right) => left.disciplineName.localeCompare(right.disciplineName));
}

export function executionHistoryDayKey(closedOn: string): string {
  const value = closedOn.trim();
  if (!value) {
    return 'Unknown date';
  }

  const isoMatch = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    return isoMatch[1];
  }

  const dayFirst = value.match(/^(\d{1,2}-[A-Za-z]{3}-\d{4})/);
  if (dayFirst) {
    return dayFirst[1];
  }

  return value.split(/[ T]/)[0] || value;
}

function joinUniqueText(...values: Array<string | null | undefined>): string | null {
  const unique = [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
  return unique.length ? unique.join(' · ') : null;
}

function mergeHistoryItems(
  current: PmScheduleExecutionHistoryItem[],
  incoming: PmScheduleExecutionHistoryItem[],
): PmScheduleExecutionHistoryItem[] {
  const items = [...current];

  for (const item of incoming) {
    if (items.some((existing) => existing.checklistId === item.checklistId)) {
      continue;
    }

    items.push(item);
  }

  return items;
}

function mergeHistorySubsystems(
  current: PmScheduleExecutionHistorySubsystem[],
  incoming: PmScheduleExecutionHistorySubsystem[],
): PmScheduleExecutionHistorySubsystem[] {
  const subsystems = current.map((subsystem) => ({
    ...subsystem,
    items: [...subsystem.items],
  }));

  for (const subsystem of incoming) {
    const existing = subsystems.find((item) => item.projectSubsystemId === subsystem.projectSubsystemId);
    if (existing) {
      existing.items = mergeHistoryItems(existing.items, subsystem.items);
      continue;
    }

    subsystems.push({
      ...subsystem,
      items: [...subsystem.items],
    });
  }

  return subsystems;
}

function mergeHistoryPartRequests(
  current: PartRequestByParent[],
  incoming: PartRequestByParent[],
): PartRequestByParent[] {
  const requests = [...current];

  for (const request of incoming) {
    if (requests.some((existing) => existing.id === request.id)) {
      continue;
    }

    requests.push(request);
  }

  return requests;
}

export function groupExecutionHistoryByDay(
  records: PmScheduleExecutionHistoryRecord[],
): PmScheduleExecutionHistoryRecord[] {
  const groups = new Map<string, PmScheduleExecutionHistoryRecord>();

  for (const record of records) {
    const day = executionHistoryDayKey(record.closedOn);
    const existing = groups.get(day);

    if (!existing) {
      groups.set(day, {
        ...record,
        closedOn: day,
        subsystems: record.subsystems.map((subsystem) => ({
          ...subsystem,
          items: [...subsystem.items],
        })),
        partRequests: [...record.partRequests],
      });
      continue;
    }

    existing.closedBy = joinUniqueText(existing.closedBy, record.closedBy);
    existing.startTime = joinUniqueText(existing.startTime, record.startTime);
    existing.remarks = joinUniqueText(existing.remarks, record.remarks);
    existing.subsystems = mergeHistorySubsystems(existing.subsystems, record.subsystems);
    existing.partRequests = mergeHistoryPartRequests(existing.partRequests, record.partRequests);
  }

  return [...groups.values()];
}
