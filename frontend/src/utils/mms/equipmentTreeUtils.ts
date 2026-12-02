import type { TreeNode } from 'primereact/treenode';
import type { MmsChecklistMapping, MmsFacility, MmsProjectHierarchy } from '@/types/mms.types';

export type EquipmentTreeNodeKind =
  | 'project'
  | 'facility-type'
  | 'project-facility'
  | 'equipment-type'
  | 'project-equipment'
  | 'discipline'
  | 'project-subsystem'
  | 'checklist';

export interface EquipmentTreeNodeData {
  kind: EquipmentTreeNodeKind;
  id: number;
  name: string;
  badge?: string;
  extra?: number;
}

export interface EquipmentTreeSelection {
  kind: EquipmentTreeNodeKind;
  id: number;
  extra?: number;
}

export interface EquipmentTreeDetailLink {
  kind: EquipmentTreeNodeKind;
  id: number;
  extra?: number;
  label: string;
  meta?: string;
}

export interface EquipmentTreeDetailView {
  eyebrow: string;
  title: string;
  rows: [string, string][];
  sections: { title: string; links: EquipmentTreeDetailLink[] }[];
}

function treeKey(kind: EquipmentTreeNodeKind, id: number, extra?: number): string {
  return `${kind}:${id}${extra != null ? `:${extra}` : ''}`;
}

function findMasterEquipment(facilities: MmsFacility[], equipmentTypeId: number) {
  for (const facility of facilities) {
    const equipment = facility.equipments?.find((item) => item.id === equipmentTypeId);
    if (equipment) {
      return { facility, equipment };
    }
  }
  return null;
}

function findMasterSubsystem(facilities: MmsFacility[], subsystemTypeId: number) {
  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      const subsystem = equipment.subsystems?.find((item) => item.id === subsystemTypeId);
      if (subsystem) {
        return subsystem;
      }
    }
  }
  return undefined;
}

function mapsForMasterSubsystem(facilities: MmsFacility[], subsystemTypeId: number): MmsChecklistMapping[] {
  const subsystem = findMasterSubsystem(facilities, subsystemTypeId);
  return (subsystem?.checklists ?? []).slice().sort((a, b) => a.sequenceNo - b.sequenceNo || a.name.localeCompare(b.name));
}

function collectDisciplineOrder(facilities: MmsFacility[], projects: MmsProjectHierarchy[]): number[] {
  const order: number[] = [];
  const seen = new Set<number>();

  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        if (subsystem.disciplineId != null && !seen.has(subsystem.disciplineId)) {
          seen.add(subsystem.disciplineId);
          order.push(subsystem.disciplineId);
        }
      }
    }
  }

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        for (const subsystem of equipment.subsystems ?? []) {
          if (subsystem.disciplineId != null && !seen.has(subsystem.disciplineId)) {
            seen.add(subsystem.disciplineId);
            order.push(subsystem.disciplineId);
          }
        }
      }
    }
  }

  return order;
}

function disciplineName(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  disciplineId: number,
): string {
  for (const facility of facilities) {
    for (const equipment of facility.equipments ?? []) {
      for (const subsystem of equipment.subsystems ?? []) {
        if (subsystem.disciplineId === disciplineId && subsystem.disciplineName) {
          return subsystem.disciplineName;
        }
      }
    }
  }

  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        for (const subsystem of equipment.subsystems ?? []) {
          if (subsystem.disciplineId === disciplineId && subsystem.disciplineName) {
            return subsystem.disciplineName;
          }
        }
      }
    }
  }

  return 'Discipline';
}

function toTreeNode(item: EquipmentTreeNodeData, children?: TreeNode[]): TreeNode {
  const childNodes = children?.length ? children : undefined;

  return {
    key: treeKey(item.kind, item.id, item.extra),
    label: item.name,
    data: item,
    children: childNodes,
    leaf: !childNodes?.length,
  };
}

function buildProjectSubsystemNodes(
  facilities: MmsFacility[],
  disciplineId: number,
  subsystems: MmsProjectHierarchy['facilities'][number]['equipments'][number]['subsystems'],
): TreeNode[] {
  return subsystems
    .filter((subsystem) => subsystem.disciplineId === disciplineId)
    .map((subsystem) => {
      const masterSubsystem = findMasterSubsystem(facilities, subsystem.subsystemTypeId);
      const checklistCount = mapsForMasterSubsystem(facilities, subsystem.subsystemTypeId).length;

      return toTreeNode({
        kind: 'project-subsystem',
        id: subsystem.id,
        name: subsystem.name,
        badge: checklistCount ? `${checklistCount} chk` : masterSubsystem?.name ?? 'Subsystem',
      });
    });
}

function buildDisciplineNodes(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  projectEquipment: MmsProjectHierarchy['facilities'][number]['equipments'][number],
): TreeNode[] {
  const groups = new Map<number, MmsProjectHierarchy['facilities'][number]['equipments'][number]['subsystems']>();

  for (const subsystem of projectEquipment.subsystems ?? []) {
    const disciplineId = subsystem.disciplineId ?? 0;
    const list = groups.get(disciplineId) ?? [];
    list.push(subsystem);
    groups.set(disciplineId, list);
  }

  const order = collectDisciplineOrder(facilities, projects).filter((id) => groups.has(id));
  if (groups.has(0)) {
    order.push(0);
  }

  return order.map((disciplineId) => {
    const subsystems = groups.get(disciplineId) ?? [];
    const label = disciplineId === 0 ? 'No discipline' : disciplineName(facilities, projects, disciplineId);

    return toTreeNode(
      {
        kind: 'discipline',
        id: disciplineId,
        name: label,
        badge: `${subsystems.length} sub`,
        extra: projectEquipment.id,
      },
      buildProjectSubsystemNodes(facilities, disciplineId, subsystems),
    );
  });
}

function buildProjectEquipmentNodes(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  equipmentTypeId: number,
  equipments: MmsProjectHierarchy['facilities'][number]['equipments'],
): TreeNode[] {
  return equipments
    .filter((item) => item.equipmentTypeId === equipmentTypeId)
    .map((equipment) => {
      const subsystemCount = equipment.subsystems?.length ?? 0;
      return toTreeNode(
        {
          kind: 'project-equipment',
          id: equipment.id,
          name: equipment.name,
          badge: subsystemCount ? `${subsystemCount} sub` : undefined,
        },
        buildDisciplineNodes(facilities, projects, equipment),
      );
    });
}

function buildEquipmentTypeNodes(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  projectFacility: MmsProjectHierarchy['facilities'][number],
): TreeNode[] {
  const typeMap = new Map<number, string>();

  const masterFacility = facilities.find((item) => item.id === projectFacility.facilityTypeId);
  for (const equipment of masterFacility?.equipments ?? []) {
    typeMap.set(equipment.id, equipment.name);
  }

  for (const instance of projectFacility.equipments ?? []) {
    if (!typeMap.has(instance.equipmentTypeId)) {
      typeMap.set(instance.equipmentTypeId, instance.equipmentTypeName ?? `Type ${instance.equipmentTypeId}`);
    }
  }

  return [...typeMap.entries()].map(([equipmentTypeId, name]) => {
    const instances = (projectFacility.equipments ?? []).filter((item) => item.equipmentTypeId === equipmentTypeId);
    return toTreeNode(
      {
        kind: 'equipment-type',
        id: equipmentTypeId,
        name,
        badge: instances.length ? `${instances.length} inst` : 'from master',
        extra: projectFacility.id,
      },
      buildProjectEquipmentNodes(facilities, projects, equipmentTypeId, projectFacility.equipments ?? []),
    );
  });
}

function buildProjectFacilityInstanceNodes(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  projectFacilities: MmsProjectHierarchy['facilities'],
): TreeNode[] {
  return projectFacilities.map((facility) => {
    const equipmentCount = facility.equipments?.length ?? 0;

    return toTreeNode(
      {
        kind: 'project-facility',
        id: facility.id,
        name: facility.name,
        badge: equipmentCount ? `${equipmentCount} eq` : undefined,
      },
      buildEquipmentTypeNodes(facilities, projects, facility),
    );
  });
}

function buildFacilityTypeNodes(
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
  project: MmsProjectHierarchy,
): TreeNode[] {
  const groups = new Map<number, MmsProjectHierarchy['facilities']>();

  for (const facility of project.facilities ?? []) {
    const list = groups.get(facility.facilityTypeId) ?? [];
    list.push(facility);
    groups.set(facility.facilityTypeId, list);
  }

  return [...groups.entries()].map(([facilityTypeId, instances]) => {
    const masterFacility = facilities.find((item) => item.id === facilityTypeId);
    const name = instances[0]?.facilityTypeName ?? masterFacility?.name ?? `Type ${facilityTypeId}`;

    return toTreeNode(
      {
        kind: 'facility-type',
        id: facilityTypeId,
        name,
        badge: instances.length ? `${instances.length} fac` : undefined,
        extra: project.projectId,
      },
      buildProjectFacilityInstanceNodes(facilities, projects, instances),
    );
  });
}

export function buildProjectEquipmentTree(facilities: MmsFacility[], projects: MmsProjectHierarchy[]): TreeNode[] {
  return projects.map((project) => {
    const facilityTypeCount = new Set((project.facilities ?? []).map((item) => item.facilityTypeId)).size;
    return toTreeNode(
      {
        kind: 'project',
        id: project.projectId,
        name: project.projectName,
        badge: facilityTypeCount ? `${facilityTypeCount} types` : undefined,
      },
      buildFacilityTypeNodes(facilities, projects, project),
    );
  });
}

export function countProjectEquipmentInstances(projects: MmsProjectHierarchy[]): number {
  return projects.reduce(
    (sum, project) =>
      sum + (project.facilities ?? []).reduce((facilitySum, facility) => facilitySum + (facility.equipments?.length ?? 0), 0),
    0,
  );
}

export function selectionFromEquipmentTreeNode(node: TreeNode | null | undefined): EquipmentTreeSelection | null {
  if (!node?.data) {
    return null;
  }

  const data = node.data as EquipmentTreeNodeData;
  return {
    kind: data.kind,
    id: data.id,
    extra: data.extra,
  };
}

export function isProjectEquipmentTreeNode(nodeType: EquipmentTreeNodeKind): boolean {
  return nodeType === 'project-equipment';
}

function findProjectFacility(projects: MmsProjectHierarchy[], projectFacilityId: number) {
  for (const project of projects) {
    const facility = project.facilities?.find((item) => item.id === projectFacilityId);
    if (facility) {
      return { project, facility };
    }
  }
  return null;
}

function findProjectEquipment(projects: MmsProjectHierarchy[], projectEquipmentId: number) {
  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      const equipment = facility.equipments?.find((item) => item.id === projectEquipmentId);
      if (equipment) {
        return { project, facility, equipment };
      }
    }
  }
  return null;
}

function findProjectSubsystem(projects: MmsProjectHierarchy[], projectSubsystemId: number) {
  for (const project of projects) {
    for (const facility of project.facilities ?? []) {
      for (const equipment of facility.equipments ?? []) {
        const subsystem = equipment.subsystems?.find((item) => item.id === projectSubsystemId);
        if (subsystem) {
          return { project, facility, equipment, subsystem };
        }
      }
    }
  }
  return null;
}

function detailSection(title: string, links: EquipmentTreeDetailLink[]): { title: string; links: EquipmentTreeDetailLink[] } {
  return { title, links };
}

export function buildEquipmentTreeDetail(
  selection: EquipmentTreeSelection,
  facilities: MmsFacility[],
  projects: MmsProjectHierarchy[],
): EquipmentTreeDetailView | null {
  if (selection.kind === 'project') {
    const project = projects.find((item) => item.projectId === selection.id);
    if (!project) {
      return null;
    }

    const projectFacilities = project.facilities ?? [];
    const typeLinks: EquipmentTreeDetailLink[] = [];
    const seen = new Set<number>();

    for (const facility of projectFacilities) {
      if (seen.has(facility.facilityTypeId)) {
        continue;
      }
      seen.add(facility.facilityTypeId);
      const count = projectFacilities.filter((item) => item.facilityTypeId === facility.facilityTypeId).length;
      typeLinks.push({
        kind: 'facility-type',
        id: facility.facilityTypeId,
        extra: project.projectId,
        label: facility.facilityTypeName ?? `Type ${facility.facilityTypeId}`,
        meta: `${count} instance${count === 1 ? '' : 's'}`,
      });
    }

    return {
      eyebrow: 'Project',
      title: project.projectName,
      rows: [
        ['Facility types', String(typeLinks.length)],
        ['Facility instances', String(projectFacilities.length)],
      ],
      sections: [
        detailSection('Facility types', typeLinks),
        detailSection(
          'Facility instances',
          projectFacilities.map((facility) => ({
            kind: 'project-facility',
            id: facility.id,
            label: facility.name,
            meta: facility.facilityTypeName ?? '—',
          })),
        ),
      ],
    };
  }

  if (selection.kind === 'facility-type') {
    const project = projects.find((item) => item.projectId === selection.extra);
    if (!project) {
      return null;
    }

    const instances = (project.facilities ?? []).filter((item) => item.facilityTypeId === selection.id);
    const masterFacility = facilities.find((item) => item.id === selection.id);
    const title = masterFacility?.name ?? instances[0]?.facilityTypeName ?? 'Facility type';

    return {
      eyebrow: 'Facility type',
      title,
      rows: [
        ['Project', project.projectName],
        ['Facility type', title],
        ['Facility instances', String(instances.length)],
      ],
      sections: [
        detailSection(
          'Facility instances',
          instances.map((facility) => ({
            kind: 'project-facility',
            id: facility.id,
            label: facility.name,
          })),
        ),
      ],
    };
  }

  if (selection.kind === 'project-facility') {
    const match = findProjectFacility(projects, selection.id);
    if (!match) {
      return null;
    }

    const { project, facility } = match;
    const equipments = facility.equipments ?? [];
    const typeLinks: EquipmentTreeDetailLink[] = [];
    const seen = new Set<number>();

    for (const equipment of equipments) {
      if (seen.has(equipment.equipmentTypeId)) {
        continue;
      }
      seen.add(equipment.equipmentTypeId);
      const count = equipments.filter((item) => item.equipmentTypeId === equipment.equipmentTypeId).length;
      typeLinks.push({
        kind: 'equipment-type',
        id: equipment.equipmentTypeId,
        extra: facility.id,
        label: equipment.equipmentTypeName ?? `Type ${equipment.equipmentTypeId}`,
        meta: `${count} instance${count === 1 ? '' : 's'}`,
      });
    }

    return {
      eyebrow: 'Facility instance',
      title: facility.name,
      rows: [
        ['Project', project.projectName],
        ['Facility type', facility.facilityTypeName ?? '—'],
        ['Equipment types', String(typeLinks.length)],
        ['Equipment instances', String(equipments.length)],
      ],
      sections: [
        detailSection('Equipment types', typeLinks),
        detailSection(
          'Equipment instances',
          equipments.map((equipment) => ({
            kind: 'project-equipment',
            id: equipment.id,
            label: equipment.name,
            meta: equipment.equipmentTypeName,
          })),
        ),
      ],
    };
  }

  if (selection.kind === 'equipment-type') {
    const match = findProjectFacility(projects, selection.extra ?? -1);
    if (!match) {
      return null;
    }

    const masterMatch = findMasterEquipment(facilities, selection.id);
    const instances = (match.facility.equipments ?? []).filter((item) => item.equipmentTypeId === selection.id);

    return {
      eyebrow: 'Equipment type',
      title: masterMatch?.equipment.name ?? instances[0]?.equipmentTypeName ?? 'Equipment type',
      rows: [
        ['Facility instance', match.facility.name],
        ['Equipment type', masterMatch?.equipment.name ?? instances[0]?.equipmentTypeName ?? '—'],
        ['Instances', String(instances.length)],
      ],
      sections: [
        detailSection(
          'Equipment instances',
          instances.map((equipment) => ({
            kind: 'project-equipment',
            id: equipment.id,
            label: equipment.name,
          })),
        ),
      ],
    };
  }

  if (selection.kind === 'discipline') {
    const equipmentMatch = findProjectEquipment(projects, selection.extra ?? -1);
    if (!equipmentMatch) {
      return null;
    }

    const { facility, equipment } = equipmentMatch;
    const disciplineLabel =
      selection.id === 0 ? 'No discipline' : disciplineName(facilities, projects, selection.id);
    const subsystems = (equipment.subsystems ?? []).filter((item) => (item.disciplineId ?? 0) === selection.id);

    return {
      eyebrow: 'Discipline',
      title: disciplineLabel,
      rows: [
        ['Facility instance', facility.name],
        ['Equipment instance', equipment.name],
        ['Discipline', disciplineLabel],
        ['Subsystems', String(subsystems.length)],
      ],
      sections: [
        detailSection(
          'Inherited subsystems',
          subsystems.map((subsystem) => ({
            kind: 'project-subsystem',
            id: subsystem.id,
            label: subsystem.name,
            meta: subsystem.disciplineName ?? undefined,
          })),
        ),
      ],
    };
  }

  if (selection.kind === 'project-subsystem') {
    const match = findProjectSubsystem(projects, selection.id);
    if (!match) {
      return null;
    }

    const { facility, equipment, subsystem } = match;
    const masterSubsystem = findMasterSubsystem(facilities, subsystem.subsystemTypeId);
    const checklists = mapsForMasterSubsystem(facilities, subsystem.subsystemTypeId);

    return {
      eyebrow: 'Inherited subsystem',
      title: subsystem.name,
      rows: [
        ['Facility instance', facility.name],
        ['Equipment instance', equipment.name],
        ['Subsystem', masterSubsystem?.name ?? subsystem.name],
        ['Discipline', subsystem.disciplineName ?? masterSubsystem?.disciplineName ?? '—'],
        ['Checklists', String(checklists.length)],
      ],
      sections: [],
    };
  }

  return null;
}

export function collectDefaultExpandedKeys(nodes: TreeNode[]): Record<string, boolean> {
  const keys: Record<string, boolean> = {};

  const walk = (nodeList: TreeNode[]) => {
    for (const node of nodeList) {
      if (node.children?.length) {
        keys[String(node.key)] = true;
        walk(node.children);
      }
    }
  };

  walk(nodes);
  return keys;
}

export function isProjectSubsystemTreeNode(nodeType: EquipmentTreeNodeKind): boolean {
  return nodeType === 'project-subsystem';
}

export function findTreeNodeBySelection(nodes: TreeNode[], selection: EquipmentTreeSelection): TreeNode | null {
  for (const node of nodes) {
    const data = node.data as EquipmentTreeNodeData | undefined;
    if (
      data &&
      data.kind === selection.kind &&
      data.id === selection.id &&
      (data.extra ?? undefined) === (selection.extra ?? undefined)
    ) {
      return node;
    }

    const childMatch = findTreeNodeBySelection(node.children ?? [], selection);
    if (childMatch) {
      return childMatch;
    }
  }

  return null;
}
