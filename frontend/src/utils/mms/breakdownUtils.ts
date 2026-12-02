import type { BreakdownDialogState, BreakdownItem, BreakdownResolutionForm } from '@/types/mmsBreakdown.types';
import { BREAKDOWN_OPEN_STATUS, type BreakdownDialogMode } from '@/types/mmsBreakdown.types';
import type { IdLabelOption, MmsProjectHierarchy } from '@/types/mms.types';
import type { PmAvailableDisciplineGroup } from '@/types/mmsPm.types';
import { findProjectHierarchyForEquipment } from '@/utils/mms/pmScheduleUtils';
import type { PmHighlightTone } from '@/utils/mms/pmScheduleUtils';

export type BreakdownFieldKey =
  | 'projectId'
  | 'projectFacilityId'
  | 'projectEquipmentId'
  | 'projectSubsystemIds'
  | 'severityId'
  | 'failureDescription'
  | 'occurredOn'
  | 'rootCause'
  | 'labourHours'
  | 'labourCost'
  | 'actualStartTime'
  | 'actualEndTime';

export type BreakdownFieldErrors = Partial<Record<BreakdownFieldKey, string>>;

const DISPLAY_MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseReportedOnDate(reportedOn: string): Date | null {
  if (!reportedOn?.trim() || reportedOn.trim() === '—') {
    return null;
  }

  const datePart = reportedOn.trim().split(/\s+/)[0] ?? '';
  const displayMatch = /^(\d{1,2})-([A-Za-z]{3,4})-(\d{4})$/.exec(datePart);
  if (!displayMatch) {
    return null;
  }

  const day = Number(displayMatch[1]);
  const monthKey = displayMatch[2].slice(0, 3).toLowerCase();
  const month = DISPLAY_MONTHS[monthKey];
  const year = Number(displayMatch[3]);

  if (!year || month == null || !day) {
    return null;
  }

  return new Date(year, month, day);
}

export function toBreakdownDateTimePayload(value: Date | null): string | undefined {
  if (!value || Number.isNaN(value.getTime())) {
    return undefined;
  }

  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}:00`;
}

export function parseBreakdownDateTime(value?: string | null): Date | null {
  if (!value?.trim() || value.trim() === '—') {
    return null;
  }

  const text = value.trim();
  const displayMatch = /^(\d{1,2})-([A-Za-z]{3,4})-(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(text);
  if (displayMatch) {
    const day = Number(displayMatch[1]);
    const monthKey = displayMatch[2].slice(0, 3).toLowerCase();
    const month = DISPLAY_MONTHS[monthKey];
    const year = Number(displayMatch[3]);
    const hours = displayMatch[4] != null ? Number(displayMatch[4]) : 0;
    const minutes = displayMatch[5] != null ? Number(displayMatch[5]) : 0;
    if (!year || month == null || !day) {
      return null;
    }

    return new Date(year, month, day, hours, minutes, 0, 0);
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(text);
  if (!isoMatch) {
    return null;
  }

  return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), Number(isoMatch[4]), Number(isoMatch[5]), 0, 0);
}

export function isFutureBreakdownDateTime(value: Date, now = new Date()): boolean {
  return value.getTime() > now.getTime() + 60_000;
}

function daysUntil(target: Date, reference = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((startOfDay(target).getTime() - startOfDay(reference).getTime()) / msPerDay);
}

export function computeBreakdownDueStatus(reportedOn: string, statusName: string): string {
  const normalizedStatus = statusName.trim().toLowerCase();

  if (normalizedStatus.includes('complete')) {
    return 'Completed';
  }

  if (normalizedStatus.includes('cancel')) {
    return 'Cancelled';
  }

  if (normalizedStatus.includes('closed') || normalizedStatus.includes('resolve')) {
    return 'Closed';
  }

  const reportedDate = parseReportedOnDate(reportedOn);
  if (!reportedDate) {
    return '—';
  }

  const dayDiff = daysUntil(reportedDate);

  if (dayDiff < 0) {
    return 'Overdue';
  }

  if (dayDiff === 0) {
    return 'Due Today';
  }

  if (dayDiff <= 7) {
    return 'Upcoming';
  }

  return 'Planned';
}

export type BreakdownDueBucket = 'Due Today' | 'Overdue' | 'Closed';

export const BREAKDOWN_DUE_BUCKETS: BreakdownDueBucket[] = ['Due Today', 'Overdue', 'Closed'];

export function attachBreakdownDueStatus<T extends Omit<BreakdownItem, 'dueStatus'>>(
  breakdowns: T[],
): Array<T & { dueStatus: string }> {
  return breakdowns.map((item) => ({
    ...item,
    dueStatus: computeBreakdownDueStatus(item.reportedOn, item.statusName),
  }));
}

export function countBreakdownsByDueBucket(breakdowns: BreakdownItem[]): Record<BreakdownDueBucket, number> {
  const counts: Record<BreakdownDueBucket, number> = {
    'Due Today': 0,
    Overdue: 0,
    Closed: 0,
  };

  for (const breakdown of breakdowns) {
    const dueStatus = breakdown.dueStatus?.trim() as BreakdownDueBucket;
    if (dueStatus && dueStatus in counts) {
      counts[dueStatus] += 1;
    }
  }

  return counts;
}

export function buildBreakdownSubsystemOptions(disciplines: PmAvailableDisciplineGroup[]): IdLabelOption[] {
  return disciplines.flatMap((group) =>
    (group.subsystems ?? []).map((subsystem) => ({
      value: subsystem.projectSubsystemId,
      label: group.disciplineName?.trim()
        ? `${group.disciplineName.trim()} / ${subsystem.subsystemName}`
        : subsystem.subsystemName,
    })),
  );
}

export function isBreakdownOpenStatus(statusName: string): boolean {
  return statusName.trim().toLowerCase() === BREAKDOWN_OPEN_STATUS;
}

export function isBreakdownInProgressStatus(statusName: string): boolean {
  return statusName.trim().toLowerCase() === 'in progress';
}

export function isBreakdownClosedStatus(statusName: string): boolean {
  return statusName.trim().toLowerCase() === 'closed';
}

export function canRequestBreakdownParts(statusName: string): boolean {
  return isBreakdownOpenStatus(statusName) || isBreakdownInProgressStatus(statusName);
}

export function buildBreakdownEditDialogState(
  row: BreakdownItem,
  projects: MmsProjectHierarchy[],
): BreakdownDialogState {
  const hierarchy = findProjectHierarchyForEquipment(projects, row.projectEquipmentId);

  return {
    mode: 'edit',
    breakdownId: row.id,
    breakdownCode: row.breakdownCode,
    projectId: hierarchy?.projectId ?? null,
    projectFacilityId: hierarchy?.projectFacilityId ?? null,
    projectEquipmentId: row.projectEquipmentId,
    projectSubsystemIds: (row.subsystems ?? []).map((item) => item.projectSubsystemId),
    severityId: row.severityId,
    occurredOn: parseBreakdownDateTime(row.occurredOn),
    failureDescription: row.failureDescription,
    assignedTo: row.assignedTo ?? '',
    remarks: row.remarks ?? '',
  };
}

export function getBreakdownFieldErrors(
  dialog: BreakdownDialogState,
  mode: BreakdownDialogMode = dialog.mode,
): BreakdownFieldErrors {
  const errors: BreakdownFieldErrors = {};

  if (mode === 'edit') {
    if (dialog.projectSubsystemIds.length === 0) {
      errors.projectSubsystemIds = 'Select at least one subsystem.';
    }

    if (dialog.severityId == null) {
      errors.severityId = 'Severity is required.';
    }

    if (!dialog.failureDescription.trim()) {
      errors.failureDescription = 'Failure description is required.';
    }

    assignOccurredOnError(dialog, errors);
    return errors;
  }

  if (dialog.projectId == null) {
    errors.projectId = 'Project is required.';
  }

  if (dialog.projectFacilityId == null) {
    errors.projectFacilityId = 'Facility instance is required.';
  }

  if (dialog.projectEquipmentId == null) {
    errors.projectEquipmentId = 'Equipment instance is required.';
  }

  if (dialog.projectSubsystemIds.length === 0) {
    errors.projectSubsystemIds = 'Select at least one subsystem.';
  }

  if (dialog.severityId == null) {
    errors.severityId = 'Severity is required.';
  }

  if (!dialog.failureDescription.trim()) {
    errors.failureDescription = 'Failure description is required.';
  }

  assignOccurredOnError(dialog, errors);
  return errors;
}

function assignOccurredOnError(dialog: BreakdownDialogState, errors: BreakdownFieldErrors) {
  if (dialog.occurredOn == null || Number.isNaN(dialog.occurredOn.getTime())) {
    errors.occurredOn = 'Breakdown occurred time is required.';
    return;
  }

  if (isFutureBreakdownDateTime(dialog.occurredOn)) {
    errors.occurredOn = 'Breakdown occurred time cannot be in the future.';
  }
}

export const BREAKDOWN_LABOUR_HOUR_OPTIONS = Array.from({ length: 25 }, (_, index) => ({
  label: String(index),
  value: index,
}));

export const BREAKDOWN_LABOUR_MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((minute) => ({
  label: String(minute).padStart(2, '0'),
  value: minute,
}));

export function toLabourHoursDecimal(hours: number | null, minutes: number): number | null {
  if (hours == null) {
    return null;
  }

  return Number((hours + minutes / 60).toFixed(2));
}

export function formatLabourDuration(value?: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) {
    return '—';
  }

  const totalMinutes = Math.round(Number(value) * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

export function getBreakdownResolutionFieldErrors(form: BreakdownResolutionForm): BreakdownFieldErrors {
  const errors: BreakdownFieldErrors = {};

  if (!form.rootCause.trim()) {
    errors.rootCause = 'Root cause is required.';
  }

  if (form.labourHours == null) {
    errors.labourHours = 'Labour hours are required.';
  } else if (form.labourHours < 0 || form.labourHours > 24) {
    errors.labourHours = 'Select labour hours from 0 to 24.';
  } else if (form.labourHours === 0 && form.labourMinutes === 0) {
    errors.labourHours = 'Enter labour time in hours or minutes.';
  }

  if (form.labourCost != null && form.labourCost < 0) {
    errors.labourCost = 'Labour cost cannot be negative.';
  }

  if (form.actualStartTime == null || Number.isNaN(form.actualStartTime.getTime())) {
    errors.actualStartTime = 'Actual start time is required.';
  } else if (isFutureBreakdownDateTime(form.actualStartTime)) {
    errors.actualStartTime = 'Actual start time cannot be in the future.';
  }

  if (form.actualEndTime == null || Number.isNaN(form.actualEndTime.getTime())) {
    errors.actualEndTime = 'Actual end time is required.';
  } else if (isFutureBreakdownDateTime(form.actualEndTime)) {
    errors.actualEndTime = 'Actual end time cannot be in the future.';
  } else if (
    form.actualStartTime != null
    && !Number.isNaN(form.actualStartTime.getTime())
    && form.actualEndTime.getTime() < form.actualStartTime.getTime()
  ) {
    errors.actualEndTime = 'Actual end time must be on or after the actual start time.';
  }

  return errors;
}

export function hasBreakdownFieldErrors(errors: BreakdownFieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function findOpenStatusLabel(statusOptions: IdLabelOption[]): string {
  return (
    statusOptions.find((option) => option.label.trim().toLowerCase() === BREAKDOWN_OPEN_STATUS)?.label ?? 'Open'
  );
}

export function filterBreakdowns(
  breakdowns: BreakdownItem[],
  dueBucketTab: BreakdownDueBucket | null = null,
): BreakdownItem[] {
  if (!dueBucketTab) {
    return breakdowns;
  }

  return breakdowns.filter((item) => item.dueStatus?.trim() === dueBucketTab);
}

export function getBreakdownStatusTone(statusName: string): PmHighlightTone {
  const normalized = statusName.trim().toLowerCase();

  if (normalized.includes('open')) {
    return 'orange';
  }

  if (normalized.includes('progress')) {
    return 'blue';
  }

  if (normalized.includes('close') || normalized.includes('complete') || normalized.includes('resolve')) {
    return 'green';
  }

  if (normalized.includes('cancel')) {
    return 'neutral';
  }

  return 'teal';
}

export function getSeverityTone(severityName: string): PmHighlightTone {
  const normalized = severityName.trim().toLowerCase();

  if (normalized.includes('critical') || normalized.includes('high')) {
    return 'red';
  }

  if (normalized.includes('medium') || normalized.includes('moderate')) {
    return 'orange';
  }

  if (normalized.includes('low') || normalized.includes('minor')) {
    return 'green';
  }

  return 'purple';
}

export function truncateText(value: string, maxLength = 80): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  return `${trimmed.slice(0, maxLength - 1)}…`;
}
