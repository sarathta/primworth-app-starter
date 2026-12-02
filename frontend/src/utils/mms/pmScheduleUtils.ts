import type { IdLabelOption, MmsProjectHierarchy } from '@/types/mms.types';
import type {
  PmAvailableDisciplineGroup,
  PmScheduleAssignedItem,
  PmScheduleAssignmentRow,
  PmScheduleDialogMode,
  PmScheduleDialogState,
  PmScheduleDisciplineGroup,
  PmScheduleItem,
} from '@/types/mmsPm.types';
import { PM_SCHEDULE_OPEN_STATUS } from '@/types/mmsPm.types';
import {
  buildProjectFacilityOptions,
} from '@/utils/mms/masterdataUtils';

export type PmHighlightTone = 'blue' | 'purple' | 'teal' | 'red' | 'orange' | 'green' | 'neutral';

export interface PmDueDateHighlight {
  tone: PmHighlightTone;
  label: string;
  showWarning: boolean;
}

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

function parseDateOnly(value: string): Date | null {
  if (!value?.trim()) {
    return null;
  }

  const trimmed = value.trim();

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year && month && day) {
      return new Date(year, month - 1, day);
    }
  }

  const displayMatch = /^(\d{1,2})[- ]([A-Za-z]{3,9})[- ](\d{4})$/.exec(trimmed);
  if (displayMatch) {
    const day = Number(displayMatch[1]);
    const monthKey = displayMatch[2].slice(0, 3).toLowerCase();
    const month = DISPLAY_MONTHS[monthKey];
    const year = Number(displayMatch[3]);
    if (year && month != null && day) {
      return new Date(year, month, day);
    }
  }

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (year && month && day) {
      return new Date(year, month - 1, day);
    }
  }

  return null;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDateInputValue(referenceDate = new Date()): string {
  return formatDateInputValue(startOfDay(referenceDate));
}

export function toDateInputValue(value: string): string {
  const parsed = parseDateOnly(value);
  return parsed ? formatDateInputValue(parsed) : '';
}

function isPastDateInput(value: string, referenceDate = new Date()): boolean {
  const parsed = parseDateOnly(value);
  if (!parsed) {
    return false;
  }

  return startOfDay(parsed).getTime() < startOfDay(referenceDate).getTime();
}

function daysUntil(target: Date, reference = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((startOfDay(target).getTime() - startOfDay(reference).getTime()) / msPerDay);
}

export function buildAllProjectEquipmentOptions(projects: MmsProjectHierarchy[]): IdLabelOption[] {
  const options: IdLabelOption[] = [];

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        options.push({
          label: `${project.projectName} / ${facility.name} / ${equipment.name}`,
          value: equipment.id,
        });
      }
    }
  }

  return options.sort((left, right) => left.label.localeCompare(right.label));
}

export function buildPmScheduleFacilityOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
): IdLabelOption[] {
  return buildProjectFacilityOptions(projects, projectId).map((option) => {
    const project = projects.find((item) => item.projectId === projectId);
    const facility = project?.facilities.find((item) => item.id === option.value);

    if (!facility?.facilityTypeName?.trim()) {
      return option;
    }

    return {
      label: `${facility.name} (${facility.facilityTypeName})`,
      value: option.value,
    };
  });
}

export function buildPmScheduleEquipmentOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
): IdLabelOption[] {
  if (projectId == null || projectFacilityId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  const facility = project?.facilities.find((item) => item.id === projectFacilityId);

  return (facility?.equipments ?? []).map((equipment) => ({
    label: equipment.equipmentTypeName?.trim()
      ? `${equipment.name} — ${equipment.equipmentTypeName}`
      : equipment.name,
    value: equipment.id,
  }));
}

export function buildPmScheduleSubsystemOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
  projectEquipmentId: number | null,
): IdLabelOption[] {
  if (projectId == null || projectFacilityId == null || projectEquipmentId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  const facility = project?.facilities.find((item) => item.id === projectFacilityId);
  const equipment = facility?.equipments.find((item) => item.id === projectEquipmentId);

  return (equipment?.subsystems ?? []).map((subsystem) => ({
    label: subsystem.disciplineName?.trim()
      ? `${subsystem.name} (${subsystem.disciplineName})`
      : subsystem.name,
    value: subsystem.id,
  }));
}

export function getDefaultProjectSubsystemId(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
  projectEquipmentId: number | null,
): number | null {
  const options = buildPmScheduleSubsystemOptions(
    projects,
    projectId,
    projectFacilityId,
    projectEquipmentId,
  );
  return options.length === 1 ? options[0].value : null;
}

export function getDefaultProjectFacilityId(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
): number | null {
  const facilities = buildProjectFacilityOptions(projects, projectId);
  return facilities.length === 1 ? facilities[0].value : null;
}

export function projectHasMultipleFacilities(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
): boolean {
  return buildProjectFacilityOptions(projects, projectId).length > 1;
}

export type PmScheduleFieldKey =
  | 'projectId'
  | 'projectFacilityId'
  | 'projectEquipmentId'
  | 'title'
  | 'frequencyId'
  | 'nextDueDate';

export type PmScheduleFieldErrors = Partial<Record<PmScheduleFieldKey, string>>;

export interface PmScheduleLabelOption {
  label: string;
  value: string;
}

export function buildPmScheduleUniqueEquipmentOptions(schedules: PmScheduleItem[]): PmScheduleLabelOption[] {
  const names = [...new Set(schedules.map((schedule) => schedule.equipmentName.trim()).filter(Boolean))];
  return names.sort((left, right) => left.localeCompare(right)).map((name) => ({ label: name, value: name }));
}

export const PM_SCHEDULE_DUE_STATUS_FILTER_OPTIONS: PmScheduleLabelOption[] = [
  { label: 'Closed', value: 'Closed' },
  { label: 'Cancelled', value: 'Cancelled' },
  { label: 'Completed', value: 'Completed' },
  { label: 'Inactive', value: 'Inactive' },
  { label: 'Planned', value: 'Planned' },
  { label: 'Upcoming', value: 'Upcoming' },
  { label: 'Due Today', value: 'Due Today' },
  { label: 'Overdue', value: 'Overdue' },
];

export type PmScheduleDueBucket = 'Due Today' | 'Overdue' | 'Upcoming';

export const PM_SCHEDULE_DUE_BUCKETS: PmScheduleDueBucket[] = ['Due Today', 'Overdue', 'Upcoming'];

export function countPmSchedulesByDueBucket(schedules: PmScheduleItem[]): Record<PmScheduleDueBucket, number> {
  const counts: Record<PmScheduleDueBucket, number> = {
    'Due Today': 0,
    Overdue: 0,
    Upcoming: 0,
  };

  for (const schedule of schedules) {
    const dueStatus = schedule.dueStatus.trim() as PmScheduleDueBucket;
    if (dueStatus in counts) {
      counts[dueStatus] += 1;
    }
  }

  return counts;
}

export function filterPmSchedules(
  schedules: PmScheduleItem[],
  globalSearch: string,
  frequencyFilter: string | null,
  statusFilter: string | null,
  equipmentFilter: string | null,
  dueStatusFilter: string | null,
): PmScheduleItem[] {
  const query = globalSearch.trim().toLowerCase();

  return schedules.filter((schedule) => {
    if (frequencyFilter && schedule.frequencyName !== frequencyFilter) {
      return false;
    }

    if (statusFilter && schedule.statusName !== statusFilter) {
      return false;
    }

    if (equipmentFilter && schedule.equipmentName !== equipmentFilter) {
      return false;
    }

    if (dueStatusFilter && schedule.dueStatus !== dueStatusFilter) {
      return false;
    }

    if (!query) {
      return true;
    }

    const haystack = [
      schedule.scheduleCode,
      schedule.title,
      schedule.equipmentName,
      schedule.equipmentPath,
      schedule.frequencyName,
      schedule.statusName,
      schedule.dueStatus,
      schedule.assignedSummary ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function isPmScheduleOpenStatus(statusName: string): boolean {
  return statusName.trim().toLowerCase() === PM_SCHEDULE_OPEN_STATUS;
}

export function canStartPmScheduleExecution(row: PmScheduleItem): boolean {
  if (!row.isActive || !isPmScheduleOpenStatus(row.statusName)) {
    return false;
  }

  const dueStatus = row.dueStatus.trim().toLowerCase();
  return dueStatus === 'due today' || dueStatus === 'overdue';
}

export function findOpenStatusLabel(statusOptions: IdLabelOption[]): string {
  return statusOptions.find((option) => option.label.trim().toLowerCase() === PM_SCHEDULE_OPEN_STATUS)?.label ?? 'Open';
}

export function findProjectHierarchyForEquipment(
  projects: MmsProjectHierarchy[],
  projectEquipmentId: number | null | undefined,
): { projectId: number; projectFacilityId: number } | null {
  if (projectEquipmentId == null) {
    return null;
  }

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      if (facility.equipments?.some((equipment) => equipment.id === projectEquipmentId)) {
        return {
          projectId: project.projectId,
          projectFacilityId: facility.id,
        };
      }
    }
  }

  return null;
}

export function buildPmScheduleEditDialogState(
  row: PmScheduleItem,
  projects: MmsProjectHierarchy[],
): PmScheduleDialogState {
  const hierarchy = findProjectHierarchyForEquipment(projects, row.projectEquipmentId);

  return {
    mode: 'edit',
    scheduleId: row.id,
    scheduleCode: row.scheduleCode,
    projectId: hierarchy?.projectId ?? null,
    projectFacilityId: hierarchy?.projectFacilityId ?? null,
    projectEquipmentId: row.projectEquipmentId ?? null,
    title: row.title,
    description: row.description ?? '',
    frequencyId: row.frequencyId,
    nextDueDate: toDateInputValue(row.nextDueDate),
    estimatedHours: row.estimatedHours ?? null,
    statusId: row.statusId,
    isActive: row.isActive,
  };
}

export function getPmScheduleFieldErrors(
  dialog: PmScheduleDialogState,
  mode: PmScheduleDialogMode = dialog.mode,
): PmScheduleFieldErrors {
  const errors: PmScheduleFieldErrors = {};

  if (mode === 'add') {
    if (dialog.projectId == null) {
      errors.projectId = 'Project is required.';
    }

    if (dialog.projectFacilityId == null) {
      errors.projectFacilityId = 'Facility is required.';
    }

    if (dialog.projectEquipmentId == null) {
      errors.projectEquipmentId = 'Equipment instance is required.';
    }
  }

  if (!dialog.title.trim()) {
    errors.title = 'Title is required.';
  }

  if (dialog.frequencyId == null) {
    errors.frequencyId = 'Frequency is required.';
  }

  if (!dialog.nextDueDate.trim()) {
    errors.nextDueDate = 'Next due date is required.';
  } else if (mode === 'add' && isPastDateInput(dialog.nextDueDate)) {
    errors.nextDueDate = 'Next due date cannot be in the past.';
  }

  return errors;
}

export function hasPmScheduleFieldErrors(errors: PmScheduleFieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function validatePmScheduleDialog(dialog: PmScheduleDialogState): string | null {
  const errors = getPmScheduleFieldErrors(dialog);
  const firstError = Object.values(errors)[0];
  return firstError ?? null;
}

export function activeStatusLabel(isActive: boolean): string {
  return isActive ? 'Active' : 'Inactive';
}

export function getFrequencyTone(frequencyName: string): PmHighlightTone {
  const normalized = frequencyName.trim().toLowerCase();

  if (normalized.includes('week')) {
    return 'blue';
  }

  if (normalized.includes('month')) {
    return 'purple';
  }

  if (normalized.includes('quarter')) {
    return 'teal';
  }

  if (normalized.includes('year') || normalized.includes('annual')) {
    return 'green';
  }

  if (normalized.includes('daily') || normalized.includes('day')) {
    return 'orange';
  }

  return 'neutral';
}

export function getStatusDisplayTone(statusName: string, nextDueDate = ''): PmHighlightTone {
  const normalized = statusName.trim().toLowerCase();

  if (normalized === PM_SCHEDULE_OPEN_STATUS) {
    return 'blue';
  }

  if (normalized.includes('overdue')) {
    return 'red';
  }

  if (normalized.includes('due today') || normalized === 'today') {
    return 'orange';
  }

  if (normalized.includes('in progress') || normalized.includes('progress')) {
    return 'purple';
  }

  if (normalized.includes('planned')) {
    return 'green';
  }

  if (normalized.includes('upcoming')) {
    const dueDate = parseDateOnly(nextDueDate);
    if (!dueDate) {
      return 'teal';
    }

    return daysUntil(dueDate) <= 7 ? 'orange' : 'teal';
  }

  if (normalized.includes('complete') || normalized.includes('closed')) {
    return 'green';
  }

  if (normalized.includes('cancel') || normalized.includes('reject')) {
    return 'red';
  }

  if (normalized.includes('hold') || normalized.includes('pause') || normalized.includes('pending')) {
    return 'orange';
  }

  if (normalized.includes('active') || normalized.includes('scheduled')) {
    return 'teal';
  }

  return 'neutral';
}

export function getDueStatusDisplayTone(dueStatus: string): PmHighlightTone {
  const normalized = dueStatus.trim().toLowerCase();

  if (normalized.includes('overdue')) {
    return 'red';
  }

  if (normalized.includes('due today')) {
    return 'orange';
  }

  if (normalized.includes('upcoming')) {
    return 'orange';
  }

  if (normalized.includes('planned')) {
    return 'teal';
  }

  if (normalized.includes('completed') || normalized.includes('closed')) {
    return 'green';
  }

  if (normalized.includes('cancel')) {
    return 'red';
  }

  if (normalized.includes('inactive')) {
    return 'neutral';
  }

  return 'neutral';
}

export function getDueDateHighlight(
  nextDueDate: string,
  referenceDate = new Date(),
  dueStatus = '',
): PmDueDateHighlight {
  const label = nextDueDate?.trim() || '—';
  const dueDate = parseDateOnly(nextDueDate);
  const status = dueStatus.trim().toLowerCase();

  if (status.includes('overdue')) {
    return { tone: 'red', label, showWarning: true };
  }

  if (status.includes('due today')) {
    return { tone: 'orange', label, showWarning: false };
  }

  if (!dueDate) {
    if (status.includes('upcoming')) {
      return { tone: 'orange', label, showWarning: false };
    }

    return { tone: 'neutral', label, showWarning: false };
  }

  const dayDiff = daysUntil(dueDate, referenceDate);

  if (dayDiff < 0) {
    return { tone: 'red', label, showWarning: true };
  }

  if (dayDiff === 0) {
    return { tone: 'orange', label, showWarning: false };
  }

  if (dayDiff <= 7) {
    return { tone: 'orange', label, showWarning: false };
  }

  return { tone: 'neutral', label, showWarning: false };
}

export function formatEstimatedHours(value?: number | null): string {
  if (value == null) {
    return '—';
  }

  return Number(value).toFixed(1);
}

export function readSavedScheduleId(data: unknown): number | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const record = data as Record<string, unknown>;
  const raw = record.id ?? record.Id;
  const id = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export function buildAssignmentRows(
  disciplines: PmAvailableDisciplineGroup[],
  assignedItems: PmScheduleAssignedItem[] = [],
): PmScheduleAssignmentRow[] {
  const assignedLookup = new Map(assignedItems.map((item) => [item.projectSubsystemId, item]));

  return disciplines.flatMap((group) =>
    (group.subsystems ?? []).map((subsystem) => {
      const assigned = assignedLookup.get(subsystem.projectSubsystemId);
      return {
        projectSubsystemId: subsystem.projectSubsystemId,
        subsystemName: subsystem.subsystemName,
        disciplineId: group.disciplineId,
        disciplineName: group.disciplineName,
        selected: Boolean(assigned),
        assignedEmployeeId: assigned?.assignedEmployeeId ?? null,
      };
    }),
  );
}

export function flattenAssignedItems(disciplines: PmScheduleDisciplineGroup[] = []): PmScheduleAssignedItem[] {
  return disciplines.flatMap((group) => group.items ?? []);
}

export function groupAssignmentRows(rows: PmScheduleAssignmentRow[]) {
  const groups: Array<{ disciplineId: number; disciplineName: string; rows: PmScheduleAssignmentRow[] }> = [];
  const indexByDiscipline = new Map<number, number>();

  for (const row of rows) {
    const existingIndex = indexByDiscipline.get(row.disciplineId);
    if (existingIndex == null) {
      indexByDiscipline.set(row.disciplineId, groups.length);
      groups.push({
        disciplineId: row.disciplineId,
        disciplineName: row.disciplineName,
        rows: [row],
      });
    } else {
      groups[existingIndex].rows.push(row);
    }
  }

  return groups;
}

export function getAssignmentSaveItems(rows: PmScheduleAssignmentRow[]) {
  return rows
    .filter((row) => row.selected)
    .map((row) => ({
      projectSubsystemId: row.projectSubsystemId,
      assignedEmployeeId: (row.assignedEmployeeId ?? '').trim(),
    }));
}

export function getAssignmentError(rows: PmScheduleAssignmentRow[]): string | null {
  const groups = groupAssignmentRows(rows);
  const selectedGroups = groups.filter((group) => group.rows.some((row) => row.selected));

  if (selectedGroups.length === 0) {
    return 'Select at least one subsystem to save.';
  }

  for (const group of selectedGroups) {
    const engineerId = group.rows.find((row) => row.assignedEmployeeId?.trim())?.assignedEmployeeId?.trim();
    if (!engineerId) {
      return `Select an engineer for ${group.disciplineName}.`;
    }
  }

  return null;
}

