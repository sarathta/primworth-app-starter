import type {
  IdLabelOption,
  MmsChecklistMapping,
  MmsDeleteImpact,
  MmsDeleteWarning,
  MmsFacility,
  MmsGlobalDialogContext,
  MmsGlobalMaster,
  MmsGlobalMasterItem,
  MmsHierarchyDialogContext,
  MmsHierarchyLevelKey,
  MmsHierarchyTableRow,
  MmsMasterInfo,
  MmsMasterTab,
  MmsNavGroup,
  MmsNavItem,
  MmsNavSection,
  MmsProjectDialogContext,
  MmsProjectEquipment,
  MmsProjectFacility,
  MmsProjectHierarchy,
  MmsProjectLevelKey,
  MmsProjectTableRow,
} from '@/types/mms.types';
import { normalizeMasterName } from '@/utils/kms/kmsHelpers';

/** @deprecated Use MMS_NAV_SECTIONS for navigation; kept for compatibility. */
export const MMS_MASTER_TABS: MmsMasterTab[] = [
  { key: 'hierarchy', title: 'Global Masters', kind: 'hierarchy' },
  { key: 'project', title: 'Configurations', kind: 'project' },
  { key: 'global', title: 'Global Masters', kind: 'global' },
];

export const MMS_FREQUENCY_TABLE_KEY = 'global_master_frequency';
export const MMS_SEVERITY_TABLE_KEY = 'global_master_severity';
export const MMS_STATUS_TABLE_KEY = 'global_master_status';
export const MMS_CHECKLIST_MASTER_KEY = 'mms_master_checklist';
export const MMS_DISCIPLINE_TABLE_KEY = 'global_master_disciplines';

export const MMS_GLOBAL_NAV_ITEMS: MmsNavItem[] = [
  {
    key: 'facility-definition',
    label: 'Facility Types',
    section: 'globalMasters',
    viewKind: 'hierarchy',
    hierarchyLevel: 'facility',
    icon: 'pi-building',
  },
  {
    key: 'equipment-definition',
    label: 'Equipment Types',
    section: 'globalMasters',
    viewKind: 'hierarchy',
    hierarchyLevel: 'equipment',
    icon: 'pi-cog',
  },
  {
    key: 'subsystem-definition',
    label: 'Subsystem Definition',
    section: 'globalMasters',
    viewKind: 'hierarchy',
    hierarchyLevel: 'subsystem',
    icon: 'pi-share-alt',
  },
  {
    key: 'discipline-definition',
    label: 'Discipline Definition',
    section: 'globalMasters',
    viewKind: 'globalMaster',
    globalTableKey: MMS_DISCIPLINE_TABLE_KEY,
    icon: 'pi-tags',
  },
  {
    key: 'checklist-definition',
    label: 'Checklist Definition',
    section: 'globalMasters',
    viewKind: 'globalMaster',
    globalTableKey: MMS_CHECKLIST_MASTER_KEY,
    icon: 'pi-list',
  },
  {
    key: 'checklist-by-subsystem',
    label: 'Checklist by Subsystem',
    section: 'globalMasters',
    viewKind: 'hierarchy',
    hierarchyLevel: 'checklist',
    icon: 'pi-check-square',
  },
  {
    key: 'frequency-definition',
    label: 'Frequency',
    section: 'globalMasters',
    viewKind: 'globalMaster',
    globalTableKey: MMS_FREQUENCY_TABLE_KEY,
    icon: 'pi-clock',
  },
  {
    key: 'severity-definition',
    label: 'Severity',
    section: 'globalMasters',
    viewKind: 'globalMaster',
    globalTableKey: MMS_SEVERITY_TABLE_KEY,
    icon: 'pi-exclamation-triangle',
  },
  {
    key: 'status-definition',
    label: 'Status',
    section: 'globalMasters',
    viewKind: 'globalMaster',
    globalTableKey: MMS_STATUS_TABLE_KEY,
    icon: 'pi-flag',
  },
];

export const MMS_GLOBAL_DEFINITION_NAV_ITEMS: MmsNavItem[] = [
  MMS_GLOBAL_NAV_ITEMS[0],
  MMS_GLOBAL_NAV_ITEMS[1],
  MMS_GLOBAL_NAV_ITEMS[2],
  MMS_GLOBAL_NAV_ITEMS[5],
];

export const MMS_GLOBAL_GENERAL_NAV_ITEMS: MmsNavItem[] = [
  MMS_GLOBAL_NAV_ITEMS[3],
  MMS_GLOBAL_NAV_ITEMS[4],
  MMS_GLOBAL_NAV_ITEMS[6],
  MMS_GLOBAL_NAV_ITEMS[7],
  MMS_GLOBAL_NAV_ITEMS[8],
];

export const MMS_CONFIG_NAV_ITEMS: MmsNavItem[] = [
  {
    key: 'configuration-project',
    label: 'Project',
    section: 'configurations',
    viewKind: 'configuration',
    projectLevel: 'project',
    icon: 'pi-briefcase',
  },
  {
    key: 'configuration-facility-instance',
    label: 'Facility Instance',
    section: 'configurations',
    viewKind: 'configuration',
    projectLevel: 'projectFacility',
    icon: 'pi-building',
  },
  {
    key: 'configuration-equipment-instance',
    label: 'Equipment Instance',
    section: 'configurations',
    viewKind: 'configuration',
    projectLevel: 'projectEquipment',
    icon: 'pi-cog',
  },
  {
    key: 'configuration-inherited-subsystem',
    label: 'Inherited Subsystem',
    section: 'configurations',
    viewKind: 'configuration',
    projectLevel: 'projectSubsystem',
    icon: 'pi-share-alt',
  },
];

export const MMS_GLOBAL_NAV_GROUPS: MmsNavGroup[] = [
  {
    key: 'definitions',
    title: 'Global Masters',
    variant: 'primary',
    items: MMS_GLOBAL_DEFINITION_NAV_ITEMS,
  },
  {
    key: 'general',
    title: 'General',
    variant: 'sub',
    items: MMS_GLOBAL_GENERAL_NAV_ITEMS,
  },
];

export const MMS_CONFIG_NAV_GROUPS: MmsNavGroup[] = [
  {
    key: 'configurations',
    title: 'Configurations',
    variant: 'primary',
    items: MMS_CONFIG_NAV_ITEMS,
  },
];

export const MMS_NAV_SECTIONS: MmsNavSection[] = [
  { key: 'globalMasters', title: 'Global Masters', items: MMS_GLOBAL_NAV_ITEMS },
  { key: 'configurations', title: 'Configurations', items: MMS_CONFIG_NAV_ITEMS },
];

export const MMS_ALL_NAV_ITEMS: MmsNavItem[] = [...MMS_GLOBAL_NAV_ITEMS, ...MMS_CONFIG_NAV_ITEMS];

export const MMS_DEFAULT_NAV_KEY = MMS_GLOBAL_NAV_ITEMS[0].key;

export const MMS_DEFAULT_CONFIG_NAV_KEY = MMS_CONFIG_NAV_ITEMS[0].key;

export function findMmsNavItem(navKey: string): MmsNavItem | undefined {
  return MMS_ALL_NAV_ITEMS.find((item) => item.key === navKey);
}

export const MMS_NAV_PATH_NOTES: Record<string, string> = {
  'facility-definition':
    'Define facility types once (e.g. Bar Mill). These are reused when configuring project facilities.',
  'equipment-definition':
    'Define equipment types per facility (e.g. STAND under Bar Mill). Select a facility filter to narrow the list.',
  'subsystem-definition':
    'Define subsystems per equipment type (e.g. Motor, Lubrication System). Assign a discipline to each subsystem.',
  'discipline-definition': 'Shared discipline names (Electrical, Mechanical, etc.) used when defining subsystems.',
  'checklist-definition':
    'Shared checklist item names and inspection details. Map them to subsystems under Checklist by Subsystem.',
  'checklist-by-subsystem':
    'Map checklist items to a subsystem type. These mappings are inherited when equipment instances are created.',
  'frequency-definition': 'PM frequency options (Daily, Weekly, Monthly, etc.).',
  'severity-definition': 'Equipment severity levels used on project equipment instances.',
  'status-definition': 'Operational statuses for PM schedules and executions.',
  'configuration-project': 'Create a project / plant that groups facility and equipment instances.',
  'configuration-facility-instance':
    'Create a facility instance from a facility type (e.g. BM1 of type Bar Mill).',
  'configuration-equipment-instance':
    'Create an equipment instance from an equipment type. Subsystems are inherited automatically on save.',
  'configuration-inherited-subsystem':
    'Read-only view of subsystems inherited from the equipment type (e.g. BM1-STAND1-MOTOR).',
};

export const MMS_HIERARCHY_LEVELS: { key: MmsHierarchyLevelKey; label: string }[] = [
  { key: 'facility', label: 'Facility Definition' },
  { key: 'equipment', label: 'Equipment Definition' },
  { key: 'subsystem', label: 'Subsystem Definition' },
  { key: 'checklist', label: 'Checklist by Subsystem' },
];

export const MMS_PROJECT_LEVELS: { key: MmsProjectLevelKey; label: string; readOnly?: boolean }[] = [
  { key: 'project', label: 'Project' },
  { key: 'projectFacility', label: 'Facility Instance' },
  { key: 'projectEquipment', label: 'Equipment Instance' },
  { key: 'projectSubsystem', label: 'Inherited Subsystem', readOnly: true },
];

export const MMS_HIERARCHY_TABLE_KEYS: Record<MmsHierarchyLevelKey, string> = {
  facility: 'gm_facility_type',
  equipment: 'gm_equipment_type',
  subsystem: 'mms_master_subsystem',
  checklist: 'subsystem_checklist',
};

export const MMS_PROJECT_TABLE_KEYS: Record<Exclude<MmsProjectLevelKey, 'projectSubsystem'>, string> = {
  project: 'projects',
  projectFacility: 'gm_facility_instance',
  projectEquipment: 'gm_equipment_instance',
};

export function getHierarchyMasterLabel(
  masters: MmsMasterInfo[],
  tableKey: string,
  fallback: string,
): string {
  return masters.find((master) => master.tableKey === tableKey)?.masterName ?? fallback;
}

export function getProjectMasterLabel(
  masters: MmsMasterInfo[],
  tableKey: string,
  fallback: string,
): string {
  return masters.find((master) => master.tableKey === tableKey)?.masterName ?? fallback;
}

export function needsFacility(level: MmsHierarchyLevelKey): boolean {
  return level === 'equipment' || level === 'subsystem' || level === 'checklist';
}

export function needsEquipment(level: MmsHierarchyLevelKey): boolean {
  return level === 'subsystem' || level === 'checklist';
}

export function needsSubsystem(level: MmsHierarchyLevelKey): boolean {
  return level === 'checklist';
}

export function needsDiscipline(level: MmsHierarchyLevelKey): boolean {
  return level === 'subsystem';
}

export function needsProject(level: MmsProjectLevelKey): boolean {
  return level !== 'project';
}

export function needsProjectFacility(level: MmsProjectLevelKey): boolean {
  return level === 'projectEquipment';
}

export function isProjectLevelReadOnly(level: MmsProjectLevelKey): boolean {
  return level === 'projectSubsystem';
}

export function isChecklistGlobalMaster(tableKey: string): boolean {
  return tableKey === MMS_CHECKLIST_MASTER_KEY;
}

export const CHECKLIST_INPUT_TYPE_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Temperature (°C)', value: '°C' },
  { label: 'Degree (°)', value: '°' },
  { label: 'Pressure (bar)', value: 'bar' },
  { label: 'Pressure (kg/cm²)', value: 'kg/cm²' },
  { label: 'Vibration (mm/s)', value: 'mm/s' },
  { label: 'Current (A)', value: 'A' },
  { label: 'Voltage (V)', value: 'V' },
  { label: 'Speed (rpm)', value: 'rpm' },
  { label: 'Flow (m³/h)', value: 'm³/h' },
  { label: 'Level (%)', value: '%' },
  { label: 'Thickness (mm)', value: 'mm' },
  { label: 'Gap (mm)', value: 'gap' },
  { label: 'Oil Level', value: 'oil' },
  { label: 'Noise (dB)', value: 'dB' },
  { label: 'Time (min)', value: 'min' },
  { label: 'Reading', value: 'rdg' },
  { label: 'Remarks', value: 'rmk' },
];

export function buildChecklistInputTypeOptions(currentValue?: string | null): Array<{ label: string; value: string }> {
  const value = currentValue?.trim();
  if (!value || CHECKLIST_INPUT_TYPE_OPTIONS.some((option) => option.value === value)) {
    return CHECKLIST_INPUT_TYPE_OPTIONS;
  }

  return [{ label: value, value }, ...CHECKLIST_INPUT_TYPE_OPTIONS];
}

export function itemLabel(item: MmsGlobalMasterItem): string {
  return item.name;
}

export function supportsLinkExistingHierarchyName(level: MmsHierarchyLevelKey): boolean {
  return level === 'equipment' || level === 'subsystem';
}

export function supportsLinkExistingProjectName(
  level: Exclude<MmsProjectLevelKey, 'projectSubsystem'>,
): boolean {
  return level === 'projectFacility' || level === 'projectEquipment';
}

export function newHierarchyDialog(mode: 'add' | 'edit', level: MmsHierarchyLevelKey): MmsHierarchyDialogContext {
  const levelLabel = MMS_HIERARCHY_LEVELS.find((item) => item.key === level)?.label ?? 'Facility';
  return {
    mode,
    level,
    levelLabel,
    itemId: null,
    tableKey: MMS_HIERARCHY_TABLE_KEYS[level],
    nameMode: 'new',
    name: '',
    description: '',
    isActive: true,
    facilityId: null,
    equipmentId: null,
    subsystemId: null,
    disciplineId: null,
    checklistId: null,
    checklistIds: [],
    checklistScope: 'master',
    projectId: null,
    projectFacilityId: null,
    projectEquipmentId: null,
    sequenceNo: 1,
    isMandatory: false,
  };
}

export function newGlobalDialog(
  tableKey: string,
  masterName: string,
  mode: 'add' | 'edit' = 'add',
): MmsGlobalDialogContext {
  return {
    mode,
    tableKey,
    masterName,
    itemId: null,
    name: '',
    description: '',
    whatToCheck: '',
    howToCheck: '',
    isActive: true,
    inputRequired: false,
    isMandatory: false,
    inputType: null,
  };
}

export function newProjectDialog(
  mode: 'add' | 'edit',
  level: Exclude<MmsProjectLevelKey, 'projectSubsystem'>,
): MmsProjectDialogContext {
  const levelLabel = MMS_PROJECT_LEVELS.find((item) => item.key === level)?.label ?? 'Project';
  return {
    mode,
    level,
    levelLabel,
    itemId: null,
    tableKey: MMS_PROJECT_TABLE_KEYS[level],
    nameMode: 'new',
    name: '',
    description: '',
    isActive: true,
    projectId: null,
    facilityTypeId: null,
    projectFacilityId: null,
    equipmentTypeId: null,
  };
}

export function refreshHierarchyRows(
  facilities: MmsFacility[],
  hierarchyLevel: MmsHierarchyLevelKey,
  filterFacilityId: number | null,
  filterEquipmentId: number | null,
  filterSubsystemId: number | null,
): MmsHierarchyTableRow[] {
  const rows: MmsHierarchyTableRow[] = [];

  for (const facility of facilities) {
    if (hierarchyLevel === 'facility') {
      rows.push({
        id: facility.id,
        name: facility.name,
        description: facility.description,
        level: 'facility',
        levelLabel: 'Facility',
        pathLabel: facility.name,
        facilityId: facility.id,
      });
      continue;
    }

    if (filterFacilityId != null && facility.id !== filterFacilityId) {
      continue;
    }

    for (const equipment of facility.equipments ?? []) {
      if (hierarchyLevel === 'equipment') {
      rows.push({
        id: equipment.id,
        name: equipment.name,
          description: equipment.description,
          level: 'equipment',
          levelLabel: 'Equipment',
          pathLabel: `${facility.name} / ${equipment.name}`,
          facilityId: facility.id,
          equipmentId: equipment.id,
        facilityName: facility.name,
      });
        continue;
      }

      if (filterEquipmentId != null && equipment.id !== filterEquipmentId) {
        continue;
      }

      for (const subsystem of equipment.subsystems ?? []) {
        if (hierarchyLevel === 'subsystem') {
          rows.push({
            id: subsystem.id,
            name: subsystem.name,
            description: subsystem.description,
            level: 'subsystem',
            levelLabel: 'Subsystem',
            pathLabel: `${facility.name} / ${equipment.name} / ${subsystem.name}`,
            facilityId: facility.id,
            equipmentId: equipment.id,
            subsystemId: subsystem.id,
            disciplineId: subsystem.disciplineId,
            disciplineName: subsystem.disciplineName,
            facilityName: facility.name,
            equipmentName: equipment.name,
          });
          continue;
        }

        if (filterSubsystemId != null && subsystem.id !== filterSubsystemId) {
          continue;
        }

        for (const checklist of subsystem.checklists ?? []) {
          rows.push({
            id: checklist.id,
            name: checklist.name,
            description: checklist.description,
            level: 'checklist',
            levelLabel: 'Checklist',
            pathLabel: `${facility.name} / ${equipment.name} / ${subsystem.name} / ${checklist.name}`,
            facilityId: facility.id,
            equipmentId: equipment.id,
            subsystemId: subsystem.id,
            checklistId: checklist.checklistId,
            sequenceNo: checklist.sequenceNo,
            isMandatory: checklist.isMandatory,
            facilityName: facility.name,
            equipmentName: equipment.name,
            subsystemName: subsystem.name,
            checklistName: checklist.name,
          });
        }
      }
    }
  }

  return rows;
}

export const MMS_MASTER_TABLE_ROWS = 12;
export const MMS_MASTER_TABLE_ROWS_OPTIONS = [12, 25, 50, 100];
export const MMS_MASTER_TABLE_PAGINATOR_TEMPLATE =
  'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

export function filterMasterTableRows<T extends object>(rows: T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  if (!term) {
    return rows;
  }

  return rows.filter((row) =>
    Object.values(row).some((value) => {
      if (value == null || typeof value === 'object') {
        return false;
      }

      return String(value).toLowerCase().includes(term);
    }),
  );
}

export function refreshProjectRows(
  projects: MmsProjectHierarchy[],
  projectLevel: MmsProjectLevelKey,
  filterProjectId: number | null,
  filterProjectFacilityId: number | null,
  filterProjectEquipmentId: number | null,
): MmsProjectTableRow[] {
  const rows: MmsProjectTableRow[] = [];

  for (const project of projects) {
    if (projectLevel === 'project') {
      rows.push({
        id: project.projectId,
        name: project.projectName,
        level: 'project',
        levelLabel: 'Project',
        pathLabel: project.projectName,
        projectId: project.projectId,
      });
      continue;
    }

    if (filterProjectId != null && project.projectId !== filterProjectId) {
      continue;
    }

    for (const facility of project.facilities ?? []) {
      if (projectLevel === 'projectFacility') {
        rows.push({
          id: facility.id,
          name: facility.name,
          level: 'projectFacility',
          levelLabel: 'Facility Instance',
          pathLabel: `${project.projectName} / ${facility.name}`,
          projectId: project.projectId,
          projectName: project.projectName,
          projectFacilityId: facility.id,
          facilityTypeId: facility.facilityTypeId,
          facilityTypeName: facility.facilityTypeName ?? '',
          facilityInstanceName: facility.name,
        });
        continue;
      }

      if (filterProjectFacilityId != null && facility.id !== filterProjectFacilityId) {
        continue;
      }

      for (const equipment of facility.equipments ?? []) {
        if (projectLevel === 'projectEquipment') {
          const subsystemCount = equipment.subsystems?.length ?? 0;
          rows.push({
            id: equipment.id,
            name: equipment.name,
            level: 'projectEquipment',
            levelLabel: 'Equipment Instance',
            pathLabel: `${project.projectName} / ${facility.name} / ${equipment.name}`,
            projectId: project.projectId,
            projectName: project.projectName,
            projectFacilityId: facility.id,
            facilityInstanceName: facility.name,
            equipmentTypeId: equipment.equipmentTypeId,
            equipmentTypeName: equipment.equipmentTypeName ?? '',
            equipmentInstanceName: equipment.name,
            inheritedSubsystemCount: subsystemCount,
          });
          continue;
        }

        if (filterProjectEquipmentId != null && equipment.id !== filterProjectEquipmentId) {
          continue;
        }

        for (const subsystem of equipment.subsystems ?? []) {
          rows.push({
            id: subsystem.id,
            name: subsystem.name,
            level: 'projectSubsystem',
            levelLabel: 'Inherited Subsystem',
            pathLabel: `${project.projectName} / ${facility.name} / ${equipment.name} / ${subsystem.name}`,
            projectId: project.projectId,
            projectName: project.projectName,
            projectFacilityId: facility.id,
            facilityInstanceName: facility.name,
            equipmentInstanceName: equipment.name,
            equipmentTypeName: equipment.equipmentTypeName ?? '',
            masterSubsystemName: subsystem.name,
            disciplineName: subsystem.disciplineName ?? undefined,
            sourceLabel: equipment.equipmentTypeName
              ? `Inherited from ${equipment.equipmentTypeName}`
              : 'Inherited from equipment type',
            readOnly: true,
          });
        }
      }
    }
  }

  return rows;
}

export function buildFacilityOptions(facilities: MmsFacility[]): IdLabelOption[] {
  return facilities.map((facility) => ({ label: facility.name, value: facility.id }));
}

export function buildEquipmentOptions(
  facilities: MmsFacility[],
  facilityId: number | null,
): IdLabelOption[] {
  if (facilityId == null) {
    return [];
  }

  const facility = facilities.find((item) => item.id === facilityId);
  return (facility?.equipments ?? []).map((equipment) => ({
    label: equipment.name,
    value: equipment.id,
  }));
}

export function buildSubsystemOptions(
  facilities: MmsFacility[],
  facilityId: number | null,
  equipmentId: number | null,
): IdLabelOption[] {
  if (facilityId == null || equipmentId == null) {
    return [];
  }

  const facility = facilities.find((item) => item.id === facilityId);
  const equipment = facility?.equipments.find((item) => item.id === equipmentId);
  return (equipment?.subsystems ?? []).map((subsystem) => ({
    label: subsystem.name,
    value: subsystem.id,
  }));
}

export function buildFacilityDisciplineOptions(
  facilities: MmsFacility[],
  facilityId: number | null,
): IdLabelOption[] {
  if (facilityId == null) {
    return [];
  }

  const facility = facilities.find((item) => item.id === facilityId);
  const disciplines = new Map<number, string>();

  for (const equipment of facility?.equipments ?? []) {
    for (const subsystem of equipment.subsystems ?? []) {
      if (subsystem.disciplineId && subsystem.disciplineName) {
        disciplines.set(subsystem.disciplineId, subsystem.disciplineName);
      }
    }
  }

  return [...disciplines.entries()]
    .sort((left, right) => left[1].localeCompare(right[1]))
    .map(([value, label]) => ({ label, value }));
}

export function buildDisciplineEquipmentOptions(
  facilities: MmsFacility[],
  facilityId: number | null,
  disciplineId: number | null,
): IdLabelOption[] {
  if (facilityId == null || disciplineId == null) {
    return [];
  }

  const facility = facilities.find((item) => item.id === facilityId);
  return (facility?.equipments ?? [])
    .filter((equipment) =>
      (equipment.subsystems ?? []).some((subsystem) => subsystem.disciplineId === disciplineId),
    )
    .map((equipment) => ({
      label: equipment.name,
      value: equipment.id,
    }));
}

export function buildDisciplineSubsystemOptions(
  facilities: MmsFacility[],
  facilityId: number | null,
  equipmentId: number | null,
  disciplineId: number | null,
): IdLabelOption[] {
  if (facilityId == null || equipmentId == null || disciplineId == null) {
    return [];
  }

  const facility = facilities.find((item) => item.id === facilityId);
  const equipment = facility?.equipments.find((item) => item.id === equipmentId);

  return (equipment?.subsystems ?? [])
    .filter((subsystem) => subsystem.disciplineId === disciplineId)
    .map((subsystem) => ({
      label: subsystem.name,
      value: subsystem.id,
    }));
}

export function buildProjectFacilityDisciplineOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
): IdLabelOption[] {
  if (projectId == null || projectFacilityId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  const facility = project?.facilities.find((item) => item.id === projectFacilityId);
  const disciplines = new Map<number, string>();

  for (const equipment of facility?.equipments ?? []) {
    for (const subsystem of equipment.subsystems ?? []) {
      if (subsystem.disciplineId && subsystem.disciplineName) {
        disciplines.set(subsystem.disciplineId, subsystem.disciplineName);
      }
    }
  }

  return [...disciplines.entries()]
    .sort((left, right) => left[1].localeCompare(right[1]))
    .map(([value, label]) => ({ label, value }));
}

export function buildProjectDisciplineEquipmentOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
  disciplineId: number | null,
): IdLabelOption[] {
  if (projectId == null || projectFacilityId == null || disciplineId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  const facility = project?.facilities.find((item) => item.id === projectFacilityId);

  return (facility?.equipments ?? [])
    .filter((equipment) =>
      (equipment.subsystems ?? []).some((subsystem) => subsystem.disciplineId === disciplineId),
    )
    .map((equipment) => ({
      label: equipment.name,
      value: equipment.id,
    }));
}

export function buildProjectOptions(projects: MmsProjectHierarchy[]): IdLabelOption[] {
  return projects.map((project) => ({ label: project.projectName, value: project.projectId }));
}

export function buildProjectFacilityOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
): IdLabelOption[] {
  if (projectId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  return (project?.facilities ?? []).map((facility) => ({
    label: facility.name,
    value: facility.id,
  }));
}

export function buildProjectEquipmentOptions(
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
    label: equipment.name,
    value: equipment.id,
  }));
}

export function buildProjectChecklistSubsystemOptions(
  projects: MmsProjectHierarchy[],
  projectId: number | null,
  projectFacilityId: number | null,
  projectEquipmentId: number | null,
  disciplineId: number | null,
): IdLabelOption[] {
  if (projectId == null || projectFacilityId == null || projectEquipmentId == null || disciplineId == null) {
    return [];
  }

  const project = projects.find((item) => item.projectId === projectId);
  const facility = project?.facilities.find((item) => item.id === projectFacilityId);
  const equipment = facility?.equipments.find((item) => item.id === projectEquipmentId);

  return (equipment?.subsystems ?? [])
    .filter((subsystem) => subsystem.disciplineId === disciplineId)
    .map((subsystem) => ({
      label: subsystem.name,
      value: subsystem.subsystemTypeId,
    }));
}

export function getMasterSubsystemPathLabel(
  facilities: MmsFacility[],
  subsystemId: number | null,
): string | null {
  if (subsystemId == null) {
    return null;
  }

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        if (subsystem.id === subsystemId) {
          return `${facility.name} / ${equipment.name} / ${subsystem.name}`;
        }
      }
    }
  }

  return null;
}

export function buildGlobalMasterOptions(items: MmsGlobalMasterItem[]): IdLabelOption[] {
  return items.map((item) => ({
    label: item.name,
    value: item.id,
  }));
}

export function getSubsystemChecklistMappings(
  facilities: MmsFacility[],
  subsystemId: number | null,
): MmsChecklistMapping[] {
  if (subsystemId == null) {
    return [];
  }

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        if (subsystem.id === subsystemId) {
          return subsystem.checklists ?? [];
        }
      }
    }
  }

  return [];
}

export function getMappedChecklistIds(facilities: MmsFacility[], subsystemId: number | null): number[] {
  return getSubsystemChecklistMappings(facilities, subsystemId).map((checklist) => checklist.checklistId);
}

export function resolveChecklistMappingChanges(
  facilities: MmsFacility[],
  subsystemId: number | null,
  selectedChecklistIds: number[],
): { toAdd: number[]; toRemove: MmsChecklistMapping[] } {
  const mappings = getSubsystemChecklistMappings(facilities, subsystemId);
  const mappedIds = mappings.map((mapping) => mapping.checklistId);
  const selectedIds = [...new Set(selectedChecklistIds.filter((id) => id > 0))];

  return {
    toAdd: selectedIds.filter((id) => !mappedIds.includes(id)),
    toRemove: mappings.filter((mapping) => !selectedIds.includes(mapping.checklistId)),
  };
}

export function countChecklistMappingsCreated(data: unknown): number | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const created = (data as { Created?: unknown }).Created;
  return typeof created === 'number' ? created : null;
}

export function findGlobalMaster(
  masters: MmsGlobalMaster[],
  tableKey: string,
): MmsGlobalMaster | undefined {
  return masters.find((master) => master.tableKey === tableKey);
}

function collectAllHierarchyNamesAtLevel(
  facilities: MmsFacility[],
  level: Extract<MmsHierarchyLevelKey, 'facility' | 'equipment' | 'subsystem'>,
): string[] {
  const names = new Set<string>();

  if (level === 'facility') {
    for (const facility of facilities) {
      names.add(facility.name);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      if (level === 'equipment') {
        names.add(equipment.name);
        continue;
      }

      for (const subsystem of equipment.subsystems ?? []) {
        names.add(subsystem.name);
      }
    }
  }

  return [...names].sort((a, b) => a.localeCompare(b));
}

function collectHierarchySiblingItems(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): { id: number; name: string }[] {
  if (dialog.level === 'facility') {
    return facilities.map((item) => ({ id: item.id, name: item.name }));
  }

  if (dialog.level === 'equipment' && dialog.facilityId != null) {
    const facility = facilities.find((item) => item.id === dialog.facilityId);
    return (facility?.equipments ?? []).map((item) => ({ id: item.id, name: item.name }));
  }

  if (dialog.level === 'subsystem' && dialog.equipmentId != null) {
    for (const facility of facilities) {
      const equipment = facility.equipments?.find((item) => item.id === dialog.equipmentId);
      if (equipment) {
        return (equipment.subsystems ?? []).map((item) => ({ id: item.id, name: item.name }));
      }
    }
  }

  return [];
}

export function getAvailableHierarchyNames(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): string[] {
  if (!supportsLinkExistingHierarchyName(dialog.level)) {
    return [];
  }

  const level = dialog.level as Extract<MmsHierarchyLevelKey, 'equipment' | 'subsystem'>;
  const usedByOthers = collectHierarchySiblingItems(facilities, dialog).map((item) => item.name);

  return collectAllHierarchyNamesAtLevel(facilities, level).filter(
    (name) =>
      !usedByOthers.some((usedName) => normalizeMasterName(usedName) === normalizeMasterName(name)),
  );
}

export function getDefaultHierarchyNameMode(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): 'existing' | 'new' {
  return getAvailableHierarchyNames(facilities, dialog).length > 0 ? 'existing' : 'new';
}

function findConflictingHierarchySiblingName(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): { name: string } | null {
  const name = dialog.name.trim();
  if (!name || dialog.level === 'checklist') {
    return null;
  }

  const normalizedInput = normalizeMasterName(name);
  const excludeId = dialog.mode === 'edit' ? dialog.itemId : undefined;

  for (const sibling of collectHierarchySiblingItems(facilities, dialog)) {
    if (excludeId != null && sibling.id === excludeId) {
      continue;
    }

    const normalizedSibling = normalizeMasterName(sibling.name);
    if (normalizedInput === normalizedSibling) {
      return { name: sibling.name };
    }
  }

  return null;
}

export function getHierarchyDuplicateNameMessage(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): string | null {
  if (!dialog.name.trim() || dialog.level === 'checklist') {
    return null;
  }

  const conflict = findConflictingHierarchySiblingName(facilities, dialog);
  if (!conflict) {
    return null;
  }

  return `Name already exists under this parent as "${conflict.name}".`;
}

function collectAllProjectNamesAtLevel(
  projects: MmsProjectHierarchy[],
  level: Extract<MmsProjectLevelKey, 'project' | 'projectFacility' | 'projectEquipment'>,
): string[] {
  const names = new Set<string>();

  if (level === 'project') {
    for (const project of projects) {
      names.add(project.projectName);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      if (level === 'projectFacility') {
        names.add(facility.name);
        continue;
      }

      for (const equipment of facility.equipments ?? []) {
        names.add(equipment.name);
      }
    }
  }

  return [...names].sort((a, b) => a.localeCompare(b));
}

function collectAllProjectEquipmentNames(
  projects: MmsProjectHierarchy[],
  equipmentTypeId: number | null,
): string[] {
  const names = new Set<string>();

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        if (equipmentTypeId == null || equipment.equipmentTypeId === equipmentTypeId) {
          names.add(equipment.name);
        }
      }
    }
  }

  return [...names].sort((a, b) => a.localeCompare(b));
}

function collectProjectSiblingItems(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): { id: number; name: string }[] {
  if (dialog.level === 'project') {
    return projects.map((item) => ({ id: item.projectId, name: item.projectName }));
  }

  if (dialog.level === 'projectFacility' && dialog.projectId != null) {
    const project = projects.find((item) => item.projectId === dialog.projectId);
    return (project?.facilities ?? []).map((item) => ({ id: item.id, name: item.name }));
  }

  if (dialog.level === 'projectEquipment' && dialog.projectFacilityId != null) {
    for (const project of projects) {
      const facility = project.facilities?.find((item) => item.id === dialog.projectFacilityId);
      if (facility) {
        return (facility.equipments ?? [])
          .filter(
            (item) => dialog.equipmentTypeId == null || item.equipmentTypeId === dialog.equipmentTypeId,
          )
          .map((item) => ({ id: item.id, name: item.name }));
      }
    }
  }

  return [];
}

export function getAvailableProjectNames(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): string[] {
  if (!supportsLinkExistingProjectName(dialog.level)) {
    return [];
  }

  const usedByOthers = collectProjectSiblingItems(projects, dialog).map((item) => item.name);
  const allNames =
    dialog.level === 'projectEquipment'
      ? collectAllProjectEquipmentNames(projects, dialog.equipmentTypeId)
      : collectAllProjectNamesAtLevel(
          projects,
          dialog.level as Extract<MmsProjectLevelKey, 'projectFacility'>,
        );

  return allNames.filter(
    (name) =>
      !usedByOthers.some((usedName) => normalizeMasterName(usedName) === normalizeMasterName(name)),
  );
}

export function getDefaultProjectNameMode(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): 'existing' | 'new' {
  if (!supportsLinkExistingProjectName(dialog.level)) {
    return 'new';
  }

  return getAvailableProjectNames(projects, dialog).length > 0 ? 'existing' : 'new';
}

export function refreshProjectDialogAfterParentChange(
  projects: MmsProjectHierarchy[],
  prev: MmsProjectDialogContext,
  patch: Partial<MmsProjectDialogContext>,
): MmsProjectDialogContext {
  const next: MmsProjectDialogContext = {
    ...prev,
    ...patch,
    name: '',
  };

  if (prev.mode === 'add') {
    next.nameMode = getDefaultProjectNameMode(projects, next);
  }

  return next;
}

export function refreshHierarchyDialogAfterParentChange(
  facilities: MmsFacility[],
  prev: MmsHierarchyDialogContext,
  patch: Partial<MmsHierarchyDialogContext>,
): MmsHierarchyDialogContext {
  const next: MmsHierarchyDialogContext = {
    ...prev,
    ...patch,
    name: '',
  };

  if (prev.mode === 'add') {
    next.nameMode = getDefaultHierarchyNameMode(facilities, next);
  }

  return next;
}

function findConflictingProjectSiblingName(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): { name: string } | null {
  const name = dialog.name.trim();
  if (!name) {
    return null;
  }

  const normalizedInput = normalizeMasterName(name);
  const excludeId = dialog.mode === 'edit' ? dialog.itemId : undefined;

  for (const sibling of collectProjectSiblingItems(projects, dialog)) {
    if (excludeId != null && sibling.id === excludeId) {
      continue;
    }

    const normalizedSibling = normalizeMasterName(sibling.name);
    if (normalizedInput === normalizedSibling) {
      return { name: sibling.name };
    }
  }

  return null;
}

export function getProjectDuplicateNameMessage(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): string | null {
  if (!dialog.name.trim()) {
    return null;
  }

  const conflict = findConflictingProjectSiblingName(projects, dialog);
  if (!conflict) {
    return null;
  }

  return `Name already exists under this parent as "${conflict.name}".`;
}

export function validateHierarchyDialog(
  facilities: MmsFacility[],
  dialog: MmsHierarchyDialogContext,
): boolean {
  if (dialog.level !== 'checklist' && !dialog.name.trim()) {
    return false;
  }

  if (needsFacility(dialog.level)) {
    const usesProjectChecklistScope =
      dialog.level === 'checklist' && dialog.mode === 'add' && dialog.checklistScope === 'project';

    if (!usesProjectChecklistScope && dialog.facilityId == null) {
      return false;
    }
  }

  if (needsEquipment(dialog.level)) {
    const usesProjectChecklistScope =
      dialog.level === 'checklist' && dialog.mode === 'add' && dialog.checklistScope === 'project';

    if (!usesProjectChecklistScope && dialog.equipmentId == null) {
      return false;
    }
  }

  if (needsDiscipline(dialog.level) && dialog.disciplineId == null) {
    return false;
  }

  if (needsSubsystem(dialog.level)) {
    if (dialog.subsystemId == null) {
      return false;
    }

    if (dialog.level === 'checklist' && dialog.mode === 'add') {
      if (dialog.checklistScope === 'project') {
        return (
          dialog.projectId != null &&
          dialog.projectFacilityId != null &&
          dialog.disciplineId != null &&
          dialog.projectEquipmentId != null
        );
      }

      return dialog.disciplineId != null;
    }

    if (dialog.checklistId == null) {
      return false;
    }
  }

  if (getHierarchyDuplicateNameMessage(facilities, dialog)) {
    return false;
  }

  return true;
}

export function validateGlobalDialog(dialog: MmsGlobalDialogContext): boolean {
  if (!dialog.name.trim()) {
    return false;
  }

  if (isChecklistGlobalMaster(dialog.tableKey) && dialog.inputRequired && !dialog.inputType?.trim()) {
    return false;
  }

  return true;
}

export function validateProjectDialog(
  projects: MmsProjectHierarchy[],
  dialog: MmsProjectDialogContext,
): boolean {
  if (!dialog.name.trim()) {
    return false;
  }

  if (dialog.level === 'projectFacility') {
    return dialog.projectId != null && dialog.facilityTypeId != null;
  }

  if (dialog.level === 'projectEquipment') {
    return dialog.projectId != null && dialog.projectFacilityId != null && dialog.equipmentTypeId != null;
  }

  if (getProjectDuplicateNameMessage(projects, dialog)) {
    return false;
  }

  return true;
}

export function activeStatusLabel(isActive: boolean | undefined): string {
  return isActive === false ? 'Inactive' : 'Active';
}

export function findFacilityName(facilities: MmsFacility[], facilityId: number | undefined): string {
  if (facilityId == null) return '';
  return facilities.find((item) => item.id === facilityId)?.name ?? '';
}

export function findEquipmentName(facilities: MmsFacility[], equipmentId: number | undefined): string {
  if (equipmentId == null) return '';
  for (const facility of facilities) {
    const equipment = facility.equipments?.find((item) => item.id === equipmentId);
    if (equipment) return equipment.name;
  }
  return '';
}

export function findSubsystemName(facilities: MmsFacility[], subsystemId: number | undefined): string {
  if (subsystemId == null) return '';
  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      const subsystem = equipment.subsystems?.find((item) => item.id === subsystemId);
      if (subsystem) return subsystem.name;
    }
  }
  return '';
}

export function countProjectSubsystemsCreated(data: unknown): number | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const record = data as Record<string, unknown>;
  if (typeof record.subsystemsCreated === 'number') {
    return record.subsystemsCreated;
  }

  return null;
}

export function countProjectSubsystemsPropagated(data: unknown): number | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const record = data as Record<string, unknown>;
  if (typeof record.subsystemsPropagated === 'number') {
    return record.subsystemsPropagated;
  }

  return null;
}

function pushDeleteImpact(
  impacts: MmsDeleteImpact[],
  count: number,
  singular: string,
  plural: string,
): void {
  if (count > 0) {
    impacts.push({
      label: count === 1 ? singular : plural,
      count,
    });
  }
}

function countHierarchyUnderFacility(facility: MmsFacility): {
  equipments: number;
  subsystems: number;
  checklistMappings: number;
} {
  let equipments = 0;
  let subsystems = 0;
  let checklistMappings = 0;

  for (const equipment of facility.equipments ?? []) {
    equipments += 1;
    for (const subsystem of equipment.subsystems ?? []) {
      subsystems += 1;
      checklistMappings += subsystem.checklists?.length ?? 0;
    }
  }

  return { equipments, subsystems, checklistMappings };
}

function countProjectFacilitiesForMasterFacility(
  projects: MmsProjectHierarchy[],
  facilityId: number,
): number {
  let count = 0;

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      if (facility.facilityTypeId === facilityId) {
        count += 1;
      }
    }
  }

  return count;
}

function countProjectEquipmentsForMasterEquipment(
  projects: MmsProjectHierarchy[],
  equipmentId: number,
): number {
  let count = 0;

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        if (equipment.equipmentTypeId === equipmentId) {
          count += 1;
        }
      }
    }
  }

  return count;
}

function countProjectSubsystemsForMasterSubsystem(
  projects: MmsProjectHierarchy[],
  subsystemId: number,
): number {
  let count = 0;

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        for (const subsystem of equipment.subsystems ?? []) {
          if (subsystem.subsystemTypeId === subsystemId) {
            count += 1;
          }
        }
      }
    }
  }

  return count;
}

function countMasterSubsystemsForDiscipline(facilities: MmsFacility[], disciplineId: number): number {
  let count = 0;

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        if (subsystem.disciplineId === disciplineId) {
          count += 1;
        }
      }
    }
  }

  return count;
}

function countProjectSubsystemsForDiscipline(projects: MmsProjectHierarchy[], disciplineId: number): number {
  let count = 0;

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        for (const subsystem of equipment.subsystems ?? []) {
          if (subsystem.disciplineId === disciplineId) {
            count += 1;
          }
        }
      }
    }
  }

  return count;
}

function countChecklistMappingsForChecklist(facilities: MmsFacility[], checklistId: number): number {
  let count = 0;

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        for (const mapping of subsystem.checklists ?? []) {
          if (mapping.checklistId === checklistId) {
            count += 1;
          }
        }
      }
    }
  }

  return count;
}

function countProjectHierarchy(
  project: MmsProjectHierarchy,
): { facilities: number; equipments: number; subsystems: number } {
  let facilities = 0;
  let equipments = 0;
  let subsystems = 0;

  for (const facility of project.facilities ?? []) {
    facilities += 1;
    for (const equipment of facility.equipments ?? []) {
      equipments += 1;
      subsystems += equipment.subsystems?.length ?? 0;
    }
  }

  return { facilities, equipments, subsystems };
}

function findProjectFacility(
  projects: MmsProjectHierarchy[],
  projectFacilityId: number,
): MmsProjectFacility | undefined {
  for (const project of projects) {
    const facility = project.facilities?.find((item) => item.id === projectFacilityId);
    if (facility) {
      return facility;
    }
  }

  return undefined;
}

function findProjectEquipment(
  projects: MmsProjectHierarchy[],
  projectEquipmentId: number,
): MmsProjectEquipment | undefined {
  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      const equipment = facility.equipments?.find((item) => item.id === projectEquipmentId);
      if (equipment) {
        return equipment;
      }
    }
  }

  return undefined;
}

export function buildHierarchyDeleteWarning(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  row: MmsHierarchyTableRow,
): MmsDeleteWarning {
  const impacts: MmsDeleteImpact[] = [];

  if (row.level === 'facility') {
    const facility = facilities.find((item) => item.id === row.id);
    if (facility) {
      const hierarchy = countHierarchyUnderFacility(facility);
      pushDeleteImpact(impacts, hierarchy.equipments, 'Equipment', 'Equipment');
      pushDeleteImpact(impacts, hierarchy.subsystems, 'Subsystem', 'Subsystems');
      pushDeleteImpact(impacts, hierarchy.checklistMappings, 'Checklist Mapping', 'Checklist Mappings');
    }

    pushDeleteImpact(
      impacts,
      countProjectFacilitiesForMasterFacility(projects, row.id),
      'Project Facility',
      'Project Facilities',
    );
  }

  if (row.level === 'equipment' && row.facilityId != null) {
    const facility = facilities.find((item) => item.id === row.facilityId);
    const equipment = facility?.equipments?.find((item) => item.id === row.id);
    if (equipment) {
      let subsystems = 0;
      let checklistMappings = 0;

      for (const subsystem of equipment.subsystems ?? []) {
        subsystems += 1;
        checklistMappings += subsystem.checklists?.length ?? 0;
      }

      pushDeleteImpact(impacts, subsystems, 'Subsystem', 'Subsystems');
      pushDeleteImpact(impacts, checklistMappings, 'Checklist Mapping', 'Checklist Mappings');
    }

    pushDeleteImpact(
      impacts,
      countProjectEquipmentsForMasterEquipment(projects, row.id),
      'Project Equipment',
      'Project Equipment',
    );
  }

  if (row.level === 'subsystem' && row.equipmentId != null) {
    const facility = facilities.find((item) =>
      item.equipments?.some((equipment) => equipment.id === row.equipmentId),
    );
    const equipment = facility?.equipments?.find((item) => item.id === row.equipmentId);
    const subsystem = equipment?.subsystems?.find((item) => item.id === row.id);

    pushDeleteImpact(impacts, subsystem?.checklists?.length ?? 0, 'Checklist Mapping', 'Checklist Mappings');
    pushDeleteImpact(
      impacts,
      countProjectSubsystemsForMasterSubsystem(projects, row.id),
      'Project Subsystem',
      'Project Subsystems',
    );
  }

  return {
    levelLabel: row.levelLabel,
    name: row.name,
    hasLinkedRecords: impacts.length > 0,
    impacts,
  };
}

export function buildGlobalDeleteWarning(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  tableKey: string,
  masterName: string,
  item: MmsGlobalMasterItem,
): MmsDeleteWarning {
  const impacts: MmsDeleteImpact[] = [];

  if (tableKey === MMS_DISCIPLINE_TABLE_KEY) {
    pushDeleteImpact(
      impacts,
      countMasterSubsystemsForDiscipline(facilities, item.id),
      'Subsystem',
      'Subsystems',
    );
    pushDeleteImpact(
      impacts,
      countProjectSubsystemsForDiscipline(projects, item.id),
      'Project Subsystem',
      'Project Subsystems',
    );
  } else if (tableKey === MMS_CHECKLIST_MASTER_KEY) {
    pushDeleteImpact(
      impacts,
      countChecklistMappingsForChecklist(facilities, item.id),
      'Checklist Mapping',
      'Checklist Mappings',
    );
  } else if (tableKey === 'global_master_frequency') {
    impacts.push({ label: 'PM Schedules and executions', count: 0 });
  } else if (tableKey === 'global_master_severity') {
    impacts.push({ label: 'Breakdown logs and resolutions', count: 0 });
  } else if (tableKey === 'global_master_status') {
    impacts.push({ label: 'PM schedules, executions, and breakdown logs', count: 0 });
  }

  return {
    levelLabel: masterName,
    name: item.name,
    hasLinkedRecords: impacts.length > 0,
    impacts,
  };
}

export function buildProjectDeleteWarning(
  projects: MmsProjectHierarchy[],
  row: MmsProjectTableRow,
): MmsDeleteWarning {
  const impacts: MmsDeleteImpact[] = [];

  if (row.level === 'project') {
    const project = projects.find((item) => item.projectId === row.id);
    if (project) {
      const counts = countProjectHierarchy(project);
      pushDeleteImpact(impacts, counts.facilities, 'Project Facility', 'Project Facilities');
      pushDeleteImpact(impacts, counts.equipments, 'Project Equipment', 'Project Equipment');
      pushDeleteImpact(impacts, counts.subsystems, 'Project Subsystem', 'Project Subsystems');
    }
    impacts.push({ label: 'PM schedules, executions, and breakdown logs', count: 0 });
  }

  if (row.level === 'projectFacility' && row.projectFacilityId != null) {
    const facility = findProjectFacility(projects, row.projectFacilityId);
    if (facility) {
      let equipments = 0;
      let subsystems = 0;

      for (const equipment of facility.equipments ?? []) {
        equipments += 1;
        subsystems += equipment.subsystems?.length ?? 0;
      }

      pushDeleteImpact(impacts, equipments, 'Project Equipment', 'Project Equipment');
      pushDeleteImpact(impacts, subsystems, 'Project Subsystem', 'Project Subsystems');
    }
    impacts.push({ label: 'PM schedules, executions, and breakdown logs', count: 0 });
  }

  if (row.level === 'projectEquipment') {
    const equipment = findProjectEquipment(projects, row.id);
    pushDeleteImpact(impacts, equipment?.subsystems?.length ?? 0, 'Project Subsystem', 'Project Subsystems');
    impacts.push({ label: 'PM schedules, executions, and breakdown logs', count: 0 });
  }

  return {
    levelLabel: row.levelLabel,
    name: row.name,
    hasLinkedRecords: impacts.length > 0,
    impacts,
  };
}
