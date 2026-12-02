export interface IdLabelOption {
  label: string;
  value: number;
}

export interface MmsApiResponse {
  message?: string;
  tableKey?: string;
  data?: unknown;
  success?: boolean;
  isSuccess?: boolean;
}

export type MmsMasterTabKind = 'hierarchy' | 'global' | 'project';

export interface MmsMasterTab {
  key: string;
  title: string;
  kind: MmsMasterTabKind;
}

export type MmsNavSectionKey = 'globalMasters' | 'configurations';

export type MmsNavViewKind = 'hierarchy' | 'globalMaster' | 'configuration';

export interface MmsNavItem {
  key: string;
  label: string;
  section: MmsNavSectionKey;
  viewKind: MmsNavViewKind;
  icon: string;
  hierarchyLevel?: MmsHierarchyLevelKey;
  globalTableKey?: string;
  projectLevel?: MmsProjectLevelKey;
}

export interface MmsNavSection {
  key: MmsNavSectionKey;
  title: string;
  items: MmsNavItem[];
}

export interface MmsNavGroup {
  key: string;
  title: string;
  items: MmsNavItem[];
  variant?: 'primary' | 'sub';
}

export interface MmsMasterInfo {
  masterName: string;
  tableKey: string;
  level: number;
}

// ── Hierarchy load ────────────────────────────────────────────────────────────

export interface MmsChecklistMapping {
  id: number;
  checklistId: number;
  name: string;
  description?: string;
  sequenceNo: number;
  isMandatory: boolean;
}

export interface MmsSubsystem {
  id: number;
  equipmentId: number;
  disciplineId: number;
  disciplineName?: string;
  name: string;
  description?: string;
  checklists: MmsChecklistMapping[];
}

export interface MmsEquipment {
  id: number;
  facilityId: number;
  name: string;
  description?: string;
  subsystems: MmsSubsystem[];
}

export interface MmsFacility {
  id: number;
  name: string;
  description?: string;
  equipments: MmsEquipment[];
}

export interface MmsHierarchyMastersResponse {
  masters: MmsMasterInfo[];
  facilities: MmsFacility[];
}

export type MmsHierarchyLevelKey = 'facility' | 'equipment' | 'subsystem' | 'checklist';

export type MmsChecklistMappingScope = 'master' | 'project';

export interface MmsHierarchyTableRow {
  id: number;
  name: string;
  level: MmsHierarchyLevelKey;
  levelLabel: string;
  pathLabel: string;
  facilityId?: number;
  equipmentId?: number;
  subsystemId?: number;
  disciplineId?: number;
  disciplineName?: string;
  checklistId?: number;
  sequenceNo?: number;
  isMandatory?: boolean;
  isActive?: boolean;
  description?: string;
  facilityName?: string;
  equipmentName?: string;
  subsystemName?: string;
  checklistName?: string;
}

export interface MmsHierarchyDialogContext {
  mode: 'add' | 'edit';
  level: MmsHierarchyLevelKey;
  levelLabel: string;
  itemId: number | null;
  tableKey: string;
  nameMode: 'existing' | 'new';
  name: string;
  description: string;
  isActive: boolean;
  facilityId: number | null;
  equipmentId: number | null;
  subsystemId: number | null;
  disciplineId: number | null;
  checklistId: number | null;
  checklistIds: number[];
  checklistScope: MmsChecklistMappingScope;
  projectId: number | null;
  projectFacilityId: number | null;
  projectEquipmentId: number | null;
  sequenceNo: number;
  isMandatory: boolean;
}

export interface MmsSaveHierarchyMasterRequest {
  id?: number;
  tableKey: string;
  name: string;
  description?: string;
  isActive: boolean;
  facilityId?: number | null;
  equipmentId?: number | null;
  disciplineId?: number | null;
  subsystemId?: number | null;
  checklistId?: number | null;
  checklistIds?: number[];
  sequenceNo?: number | null;
  isMandatory?: boolean;
}

// ── Global masters ──────────────────────────────────────────────────────────

export interface MmsGlobalMasterItem {
  id: number;
  name: string;
  description?: string | null;
  whatToCheck?: string | null;
  howToCheck?: string | null;
  isActive: boolean;
  inputRequired?: boolean;
  isMandatory?: boolean;
  inputType?: string | null;
}

export interface MmsGlobalMaster {
  masterName: string;
  tableKey: string;
  data: MmsGlobalMasterItem[];
}

export interface MmsGlobalMastersResponse {
  masters: MmsGlobalMaster[];
}

export interface MmsGlobalDialogContext {
  mode: 'add' | 'edit';
  tableKey: string;
  masterName: string;
  itemId: number | null;
  name: string;
  description: string;
  whatToCheck: string;
  howToCheck: string;
  isActive: boolean;
  inputRequired: boolean;
  isMandatory: boolean;
  inputType: string | null;
}

export interface MmsSaveGlobalMasterRequest {
  id?: number;
  tableKey: string;
  name: string;
  description?: string;
  whatToCheck?: string;
  howToCheck?: string;
  isActive: boolean;
  inputRequired?: boolean;
  isMandatory?: boolean;
  inputType?: string;
}

// ── Project masters ─────────────────────────────────────────────────────────

export interface MmsProjectSubsystem {
  id: number;
  subsystemTypeId: number;
  disciplineId?: number | null;
  disciplineName?: string | null;
  name: string;
}

export interface MmsProjectEquipment {
  id: number;
  equipmentTypeId: number;
  equipmentTypeName?: string;
  name: string;
  model?: string | null;
  manufacturer?: string | null;
  description?: string | null;
  subsystems: MmsProjectSubsystem[];
}

export interface MmsProjectFacility {
  id: number;
  facilityTypeId: number;
  facilityTypeName?: string;
  name: string;
  description?: string | null;
  equipments: MmsProjectEquipment[];
}

export interface MmsProjectHierarchy {
  projectId: number;
  projectName: string;
  description?: string | null;
  facilities: MmsProjectFacility[];
}

export interface MmsProjectMastersResponse {
  masters: MmsMasterInfo[];
  projects: MmsProjectHierarchy[];
}

export type MmsProjectLevelKey = 'project' | 'projectFacility' | 'projectEquipment' | 'projectSubsystem';

export interface MmsProjectTableRow {
  id: number;
  name: string;
  level: MmsProjectLevelKey;
  levelLabel: string;
  pathLabel: string;
  projectId?: number;
  projectName?: string;
  projectFacilityId?: number;
  facilityTypeId?: number;
  facilityTypeName?: string;
  facilityInstanceName?: string;
  equipmentTypeId?: number;
  equipmentTypeName?: string;
  equipmentInstanceName?: string;
  masterSubsystemName?: string;
  inheritedSubsystemCount?: number;
  sourceLabel?: string;
  disciplineName?: string;
  readOnly?: boolean;
}

export interface MmsProjectDialogContext {
  mode: 'add' | 'edit';
  level: Exclude<MmsProjectLevelKey, 'projectSubsystem'>;
  levelLabel: string;
  itemId: number | null;
  tableKey: string;
  nameMode: 'existing' | 'new';
  name: string;
  description: string;
  isActive: boolean;
  projectId: number | null;
  facilityTypeId: number | null;
  projectFacilityId: number | null;
  equipmentTypeId: number | null;
}

export interface MmsSaveProjectMasterRequest {
  id?: number;
  tableKey: string;
  name: string;
  description?: string;
  isActive: boolean;
  projectId?: number | null;
  facilityId?: number | null;
  projectFacilityId?: number | null;
  equipmentId?: number | null;
  model?: string;
  manufacturer?: string;
  serialNumber?: string;
  installationDate?: string;
  severityId?: number | null;
}

export interface MmsDeleteImpact {
  label: string;
  count: number;
}

export interface MmsDeleteWarning {
  levelLabel: string;
  name: string;
  hasLinkedRecords: boolean;
  impacts: MmsDeleteImpact[];
}
