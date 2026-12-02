export type MmsEquipmentNodeType =
  | 'facility'
  | 'discipline'
  | 'master-equipment'
  | 'project'
  | 'project-facility'
  | 'project-discipline'
  | 'project-equipment';

export interface MmsEquipmentTreeNode {
  key: string;
  nodeType: MmsEquipmentNodeType;
  id: number;
  name: string;
  count: number;
  children?: MmsEquipmentTreeNode[];
}

export interface MmsEquipmentHierarchyResponse {
  masterHierarchy: MmsEquipmentTreeNode[];
  projectHierarchy: MmsEquipmentTreeNode[];
  totalMasterEquipments: number;
  totalProjectEquipments: number;
}

export interface MmsEquipmentChecklistItem {
  id: number;
  checklistId: number;
  name: string;
  sequenceNo: number;
  isMandatory: boolean;
}

export interface MmsEquipmentSubsystemItem {
  id: number;
  name: string;
  disciplineName?: string | null;
  isActive: boolean;
  checklistCount: number;
  checklists: MmsEquipmentChecklistItem[];
}

export interface MmsMasterEquipmentDetail {
  id: number;
  name: string;
  description?: string | null;
  isActive: boolean;
  facilityName: string;
  path: string;
  subsystemCount: number;
  subsystems: MmsEquipmentSubsystemItem[];
}

export interface MmsProjectEquipmentDetail {
  id: number;
  name: string;
  description?: string | null;
  isActive: boolean;
  projectName: string;
  facilityName: string;
  equipmentTypeName: string;
  model?: string | null;
  manufacturer?: string | null;
  serialNumber?: string | null;
  installationDate?: string | null;
  severityName?: string | null;
  path: string;
  subsystemCount: number;
  subsystems: MmsEquipmentSubsystemItem[];
}

export interface MmsProjectSubsystemDetail {
  id: number;
  name: string;
  masterSubsystemName: string;
  disciplineName?: string | null;
  isActive: boolean;
  projectName: string;
  facilityName: string;
  equipmentInstanceName: string;
  equipmentTypeName: string;
  path: string;
  checklists: MmsEquipmentChecklistItem[];
}

export type MmsEquipmentDetail =
  | ({ source: 'master' } & MmsMasterEquipmentDetail)
  | ({ source: 'project' } & MmsProjectEquipmentDetail);

export interface MmsEquipmentSelection {
  key: string;
  nodeType: MmsEquipmentNodeType;
  id: number;
  name: string;
  count: number;
}

export interface MmsEquipmentListItem {
  key: string;
  id: number;
  name: string;
  source: 'master' | 'project';
  nodeType: 'master-equipment' | 'project-equipment';
  path: string;
  subsystemCount: number;
}
