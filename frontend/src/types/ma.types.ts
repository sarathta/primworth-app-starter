export const EQUIPMENT_NODE_TYPES = [
  'Equipment',
  'Subsystem',
  'Issue',
  'Root Cause',
  'Check',
  'Recommendation',
  'Step',
] as const;

export type EquipmentNodeType = (typeof EQUIPMENT_NODE_TYPES)[number];

export const NODE_PREFIX: Record<EquipmentNodeType, string> = {
  Equipment: 'EQP',
  Subsystem: 'SUB',
  Issue: 'ISS',
  'Root Cause': 'RC',
  Check: 'CHK',
  Recommendation: 'REC',
  Step: 'ACT',
};

/** Allowed child types. Root Cause is the only type that may nest under itself. */
export const ALLOWED_CHILDREN: Record<EquipmentNodeType, readonly EquipmentNodeType[]> = {
  Equipment: ['Subsystem'],
  Subsystem: ['Issue'],
  Issue: ['Root Cause'],
  'Root Cause': ['Root Cause', 'Check'],
  Check: ['Recommendation'],
  Recommendation: ['Step'],
  Step: [],
};

/** Primary child type for the default Add action (first allowed child). */
export const ALLOWED_CHILD: Record<EquipmentNodeType, EquipmentNodeType | null> = {
  Equipment: 'Subsystem',
  Subsystem: 'Issue',
  Issue: 'Root Cause',
  'Root Cause': 'Root Cause',
  Check: 'Recommendation',
  Recommendation: 'Step',
  Step: null,
};

export interface EquipmentAttribute {
  id: string;
  name: string;
  value: string;
}

/** Persisted node shape: derived `depth` and `path` are omitted. */
export interface StoredEquipmentNode {
  id: string;
  parentId: string | null;
  nodeType: EquipmentNodeType;
  name: string;
  description: string;
  sortOrder: number;
  attributes?: EquipmentAttribute[];
}

export interface EquipmentNode extends StoredEquipmentNode {
  depth: number;
  path: string;
  attributes: EquipmentAttribute[];
}

export interface EquipmentDefinition {
  nodes: StoredEquipmentNode[];
}

export interface EquipmentTreeListItem {
  equipmentId: string;
  equipmentName: string;
  revision: number;
  updatedAt: string;
  nodeCount: number;
  definition?: EquipmentDefinition;
}

export interface EquipmentTreeListResponse {
  items: EquipmentTreeListItem[];
  sequences: Record<string, number>;
}

export interface EquipmentTreeDetail {
  id: number;
  equipmentId: string;
  equipmentName: string;
  revision: number;
  updatedAt: string;
  definition: EquipmentDefinition;
}

export interface SaveEquipmentTreeRequest {
  equipmentId: string;
  equipmentName: string;
  definition: EquipmentDefinition;
}

export interface ChatbotEquipmentItem {
  equipmentId: string;
  equipmentName: string;
  revision: number;
  updatedAt: string;
  nodeCount: number;
}

export interface ChatbotEquipmentListResponse {
  items: ChatbotEquipmentItem[];
}

export interface ChatbotEquipmentDetail {
  equipmentId: string;
  equipmentName: string;
  revision: number;
  updatedAt: string;
  definition: EquipmentDefinition;
}

export interface ChatbotChoice {
  id: string;
  name: string;
  nodeType: EquipmentNodeType;
}

export interface ChatbotMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  choices?: ChatbotChoice[];
  revealedCount?: number;
  showActions?: boolean;
  details?: {
    description: string;
    attributes: EquipmentAttribute[];
  };
}
