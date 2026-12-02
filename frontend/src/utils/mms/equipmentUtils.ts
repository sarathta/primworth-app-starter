import type { TreeNode } from 'primereact/treenode';
import type {
  MmsChecklistMapping,
  MmsFacility,
  MmsProjectHierarchy,
} from '@/types/mms.types';
import type {
  MmsEquipmentChecklistItem,
  MmsEquipmentDetail,
  MmsEquipmentListItem,
  MmsEquipmentSelection,
  MmsEquipmentSubsystemItem,
  MmsEquipmentTreeNode,
  MmsMasterEquipmentDetail,
  MmsProjectEquipmentDetail,
} from '@/types/mmsEquipment.types';

export function toEquipmentTreeNode(item: MmsEquipmentTreeNode): TreeNode {
  const children = (item.children ?? []).map((child) => toEquipmentTreeNode(child));

  return {
    key: item.key,
    label: item.name,
    data: item,
    children: children.length ? children : undefined,
    leaf: !children.length,
  };
}

export function selectionFromTreeNode(node: TreeNode | null | undefined): MmsEquipmentSelection | null {
  if (!node?.data) {
    return null;
  }

  const item = node.data as MmsEquipmentTreeNode;
  return {
    key: item.key,
    nodeType: item.nodeType,
    id: item.id,
    name: item.name,
    count: item.count,
  };
}

export function isEquipmentNodeType(nodeType: string): boolean {
  return nodeType === 'master-equipment' || nodeType === 'project-equipment';
}

export function isEquipmentSelectable(nodeType: string): boolean {
  return isEquipmentNodeType(nodeType);
}

export function collectEquipmentsFromNode(node: TreeNode, parentPath: string[] = []): MmsEquipmentListItem[] {
  const data = node.data as MmsEquipmentTreeNode;
  const pathParts = [...parentPath, data.name];

  if (isEquipmentNodeType(data.nodeType)) {
    return [
      {
        key: data.key,
        id: data.id,
        name: data.name,
        source: data.nodeType === 'master-equipment' ? 'master' : 'project',
        nodeType: data.nodeType as MmsEquipmentListItem['nodeType'],
        path: pathParts.join(' / '),
        subsystemCount: data.count,
      },
    ];
  }

  const items: MmsEquipmentListItem[] = [];
  for (const child of node.children ?? []) {
    items.push(...collectEquipmentsFromNode(child, pathParts));
  }
  return items;
}

export function activeStatusLabel(isActive: boolean): string {
  return isActive ? 'Active' : 'Inactive';
}

export function equipmentDetailTitle(source: 'master' | 'project'): string {
  return source === 'master' ? 'Master Equipment Details' : 'Project Equipment Details';
}

export function equipmentSourceLabel(source: 'master' | 'project'): string {
  return source === 'master' ? 'Master' : 'Project';
}

function readRecordValue<T>(raw: Record<string, unknown>, camelKey: string, pascalKey: string): T | undefined {
  if (raw[camelKey] !== undefined) {
    return raw[camelKey] as T;
  }

  if (raw[pascalKey] !== undefined) {
    return raw[pascalKey] as T;
  }

  return undefined;
}

function normalizeChecklistItem(raw: Partial<MmsEquipmentChecklistItem> | Record<string, unknown>): MmsEquipmentChecklistItem {
  const record = raw as Record<string, unknown>;

  return {
    id: readRecordValue<number>(record, 'id', 'Id') ?? 0,
    checklistId: readRecordValue<number>(record, 'checklistId', 'ChecklistId') ?? 0,
    name: String(readRecordValue<string>(record, 'name', 'Name') ?? '—'),
    sequenceNo: readRecordValue<number>(record, 'sequenceNo', 'SequenceNo') ?? 0,
    isMandatory: readRecordValue<boolean>(record, 'isMandatory', 'IsMandatory') ?? false,
  };
}

function mapChecklistItems(items: MmsChecklistMapping[]): MmsEquipmentChecklistItem[] {
  return items.map((item) => normalizeChecklistItem(item));
}

export function equipmentDetailHasChecklists(detail: MmsEquipmentDetail): boolean {
  return detail.subsystems.some((subsystem) => (subsystem.checklists?.length ?? 0) > 0);
}

export function buildMasterSubsystemChecklistMap(facilities: MmsFacility[]): Map<number, MmsEquipmentChecklistItem[]> {
  const map = new Map<number, MmsEquipmentChecklistItem[]>();

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        map.set(subsystem.id, mapChecklistItems(subsystem.checklists ?? []));
      }
    }
  }

  return map;
}

export function enrichMasterEquipmentChecklists(
  detail: MmsMasterEquipmentDetail,
  facilities: MmsFacility[],
): MmsMasterEquipmentDetail {
  const equipment = facilities.flatMap((facility) => facility.equipments ?? []).find((item) => item.id === detail.id);
  if (!equipment) {
    return detail;
  }

  const checklistBySubsystemId = new Map(
    (equipment.subsystems ?? []).map((subsystem) => [
      subsystem.id,
      mapChecklistItems(subsystem.checklists ?? []),
    ]),
  );

  const subsystems = detail.subsystems.map((subsystem) => {
    const checklists = checklistBySubsystemId.get(subsystem.id) ?? subsystem.checklists ?? [];

    return normalizeEquipmentSubsystem({
      ...subsystem,
      checklists,
      checklistCount: checklists.length,
    });
  });

  return {
    ...detail,
    subsystems,
  };
}

export function enrichProjectEquipmentChecklists(
  detail: MmsProjectEquipmentDetail,
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
): MmsProjectEquipmentDetail {
  const masterChecklistMap = buildMasterSubsystemChecklistMap(facilities);
  const projectEquipment = projects
    .flatMap((project) => project.facilities ?? [])
    .flatMap((facility) => facility.equipments ?? [])
    .find((item) => item.id === detail.id);

  if (!projectEquipment) {
    return detail;
  }

  const subsystemTypeByProjectSubsystemId = new Map(
    (projectEquipment.subsystems ?? []).map((subsystem) => [subsystem.id, subsystem.subsystemTypeId]),
  );

  const subsystems = detail.subsystems.map((subsystem) => {
    const masterSubsystemId = subsystemTypeByProjectSubsystemId.get(subsystem.id);
    const checklists =
      masterSubsystemId != null
        ? masterChecklistMap.get(masterSubsystemId) ?? []
        : subsystem.checklists ?? [];

    return normalizeEquipmentSubsystem({
      ...subsystem,
      checklists,
      checklistCount: checklists.length,
    });
  });

  return {
    ...detail,
    subsystems,
  };
}

export function normalizeEquipmentSubsystem(
  raw: Partial<MmsEquipmentSubsystemItem> & Pick<MmsEquipmentSubsystemItem, 'id' | 'name' | 'isActive'>,
): MmsEquipmentSubsystemItem {
  const record = raw as Record<string, unknown>;
  const rawChecklists =
    readRecordValue<Partial<MmsEquipmentChecklistItem>[]>(record, 'checklists', 'Checklists') ?? [];
  const checklists = rawChecklists.map((item) => normalizeChecklistItem(item));
  const checklistCount = readRecordValue<number>(record, 'checklistCount', 'ChecklistCount') ?? checklists.length;

  return {
    id: raw.id,
    name: raw.name,
    disciplineName: readRecordValue<string | null>(record, 'disciplineName', 'DisciplineName') ?? raw.disciplineName ?? null,
    isActive: readRecordValue<boolean>(record, 'isActive', 'IsActive') ?? raw.isActive,
    checklistCount,
    checklists,
  };
}

export function normalizeMasterEquipmentDetail(raw: MmsMasterEquipmentDetail): MmsMasterEquipmentDetail {
  const subsystems = (raw.subsystems ?? []).map((item) => normalizeEquipmentSubsystem(item));

  return {
    ...raw,
    subsystemCount: raw.subsystemCount ?? subsystems.length,
    subsystems,
  };
}

export function normalizeProjectEquipmentDetail(raw: MmsProjectEquipmentDetail): MmsProjectEquipmentDetail {
  const subsystems = (raw.subsystems ?? []).map((item) => normalizeEquipmentSubsystem(item));

  return {
    ...raw,
    subsystemCount: raw.subsystemCount ?? subsystems.length,
    subsystems,
  };
}

export function normalizeEquipmentDetail(
  source: 'master' | 'project',
  raw: MmsMasterEquipmentDetail | MmsProjectEquipmentDetail,
): MmsEquipmentDetail {
  if (source === 'master') {
    return { source: 'master', ...normalizeMasterEquipmentDetail(raw as MmsMasterEquipmentDetail) };
  }

  return { source: 'project', ...normalizeProjectEquipmentDetail(raw as MmsProjectEquipmentDetail) };
}
