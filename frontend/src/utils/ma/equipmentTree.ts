import {
  ALLOWED_CHILD,
  ALLOWED_CHILDREN,
  EQUIPMENT_NODE_TYPES,
  NODE_PREFIX,
  type EquipmentAttribute,
  type EquipmentDefinition,
  type EquipmentNode,
  type EquipmentNodeType,
  type StoredEquipmentNode,
} from '@/types/ma.types';

const NO_ATTRIBUTES: EquipmentAttribute[] = [];

const ID_PATTERN = /^(EQP|SUB|ISS|RC|CHK|REC|ACT)-(\d+)$/i;

export function canonicalNodeId(id: string): string {
  return id.trim();
}

export function storedNodeId(id: string): string {
  const separator = id.lastIndexOf('/');
  return separator === -1 ? id : id.slice(separator + 1);
}

export function qualifyNodes(equipmentId: string, nodes: EquipmentNode[]): EquipmentNode[] {
  const rootId = canonicalNodeId(equipmentId);
  return nodes.map((node) => {
    const id = canonicalNodeId(node.id);
    const parentId = node.parentId == null || node.parentId === '' ? null : canonicalNodeId(node.parentId);
    const isRoot = node.nodeType === 'Equipment' && parentId == null;
    return {
      ...node,
      id: isRoot ? id : `${rootId}/${storedNodeId(id)}`,
      parentId:
        parentId == null
          ? null
          : /^EQP-\d+$/i.test(parentId)
            ? parentId
            : `${rootId}/${storedNodeId(parentId)}`,
    };
  });
}

export function isNodeType(value: string): value is EquipmentNodeType {
  return (EQUIPMENT_NODE_TYPES as readonly string[]).includes(value);
}

export function normalizeNodeType(value: string): EquipmentNodeType | null {
  if (isNodeType(value)) {
    return value;
  }

  const compact = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (compact === 'rootcause') {
    return 'Root Cause';
  }
  if (compact === 'actionstep') {
    return 'Step';
  }
  if (compact === 'equipment') {
    return 'Equipment';
  }
  if (compact === 'subsystem') {
    return 'Subsystem';
  }
  if (compact === 'issue') {
    return 'Issue';
  }
  if (compact === 'check') {
    return 'Check';
  }
  if (compact === 'recommendation') {
    return 'Recommendation';
  }
  if (compact === 'step') {
    return 'Step';
  }
  return null;
}

export function childTypeOf(nodeType: EquipmentNodeType): EquipmentNodeType | null {
  return ALLOWED_CHILD[nodeType];
}

export function childTypesOf(nodeType: EquipmentNodeType): readonly EquipmentNodeType[] {
  return ALLOWED_CHILDREN[nodeType];
}

export function isAllowedChild(parentType: EquipmentNodeType, childType: EquipmentNodeType): boolean {
  return ALLOWED_CHILDREN[parentType].includes(childType);
}

export function formatNodeId(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(2, '0')}`;
}

/** Next equipment id after the highest EQP number already stored or shown. */
export function nextEquipmentId(existingIds: string[], sequenceFloor = 0): string {
  let highest = sequenceFloor;
  for (const id of existingIds) {
    const match = storedNodeId(id).match(/^EQP-(\d+)$/i);
    if (match) {
      highest = Math.max(highest, Number(match[1]));
    }
  }
  return formatNodeId('EQP', highest + 1);
}

export function takeNextNodeId(
  sequences: Record<string, number>,
  nodeType: EquipmentNodeType,
): { id: string; sequences: Record<string, number> } {
  const prefix = NODE_PREFIX[nodeType];
  const next = (sequences[prefix] ?? 0) + 1;
  return {
    id: formatNodeId(prefix, next),
    sequences: { ...sequences, [prefix]: next },
  };
}

export function emptyDefinition(): EquipmentDefinition {
  return { nodes: [] };
}

const childrenIndexCache = new WeakMap<EquipmentNode[], Map<string | null, EquipmentNode[]>>();
const byIdCache = new WeakMap<EquipmentNode[], Map<string, EquipmentNode>>();

function childrenIndex(nodes: EquipmentNode[]): Map<string | null, EquipmentNode[]> {
  const cached = childrenIndexCache.get(nodes);
  if (cached) {
    return cached;
  }

  const index = new Map<string | null, EquipmentNode[]>();
  for (const node of nodes) {
    const key = node.parentId ?? null;
    const siblings = index.get(key);
    if (siblings) {
      siblings.push(node);
    } else {
      index.set(key, [node]);
    }
  }

  const position = new Map(nodes.map((node, index) => [node.id, index]));
  for (const siblings of index.values()) {
    siblings.sort((left, right) => {
      return left.sortOrder - right.sortOrder || (position.get(left.id) ?? 0) - (position.get(right.id) ?? 0);
    });
  }

  childrenIndexCache.set(nodes, index);
  return index;
}

function byIdIndex(nodes: EquipmentNode[]): Map<string, EquipmentNode> {
  const cached = byIdCache.get(nodes);
  if (cached) {
    return cached;
  }

  const index = new Map(nodes.map((node) => [node.id, node]));
  byIdCache.set(nodes, index);
  return index;
}

function rememberIndexes(
  from: EquipmentNode[],
  to: EquipmentNode[],
  patch?: {
    node?: EquipmentNode;
    replaced?: Map<string, EquipmentNode>;
  },
): void {
  const children = childrenIndexCache.get(from);
  if (children) {
    const next = new Map(children);
    if (patch?.node) {
      const key = patch.node.parentId ?? null;
      next.set(key, [...(children.get(key) ?? []), patch.node]);
    }
    if (patch?.replaced) {
      const parents = new Set<string | null>();
      for (const node of patch.replaced.values()) {
        parents.add(node.parentId ?? null);
      }
      for (const key of parents) {
        const siblings = next.get(key);
        if (!siblings) {
          continue;
        }
        next.set(key, siblings.map((node) => patch.replaced?.get(node.id) ?? node));
      }
    }
    childrenIndexCache.set(to, next);
  }

  const byId = byIdCache.get(from);
  if (byId) {
    const next = new Map(byId);
    if (patch?.node) {
      next.set(patch.node.id, patch.node);
    }
    if (patch?.replaced) {
      for (const [id, node] of patch.replaced) {
        next.set(id, node);
      }
    }
    byIdCache.set(to, next);
  }
}

export function childrenOf(nodes: EquipmentNode[], parentId: string | null): EquipmentNode[] {
  return childrenIndex(nodes).get(parentId ?? null) ?? [];
}

export function appendNode(nodes: EquipmentNode[], node: EquipmentNode): EquipmentNode[] {
  const next = nodes.concat(node);
  rememberIndexes(nodes, next, { node });
  return next;
}

export function deriveChildNode(parent: EquipmentNode, node: EquipmentNode): EquipmentNode {
  return {
    ...node,
    depth: parent.depth + 1,
    path: parent.path ? `${parent.path} / ${node.name || node.id}` : node.name || node.id,
  };
}

export function findNode(nodes: EquipmentNode[], id: string | null): EquipmentNode | null {
  if (!id) {
    return null;
  }

  return byIdIndex(nodes).get(id) ?? null;
}

export function ancestorIds(nodes: EquipmentNode[], nodeId: string | null): string[] {
  const result: string[] = [];
  let current = findNode(nodes, nodeId);
  const seen = new Set<string>();
  while (current) {
    result.push(current.id);
    if (!current.parentId || seen.has(current.id)) {
      break;
    }
    seen.add(current.id);
    current = findNode(nodes, current.parentId);
  }
  return result;
}

export function subtreeNodes(nodes: EquipmentNode[], rootId: string): EquipmentNode[] {
  const root = findNode(nodes, rootId);
  if (!root) {
    return [];
  }

  const byId = byIdIndex(nodes);
  const result = [root];
  for (const id of descendantIds(nodes, rootId)) {
    const node = byId.get(id);
    if (node) {
      result.push(node);
    }
  }
  return result;
}

export function rootNode(nodes: EquipmentNode[]): EquipmentNode | null {
  return nodes.find((node) => node.nodeType === 'Equipment' && !node.parentId) ?? null;
}

export function descendantIds(nodes: EquipmentNode[], rootId: string): string[] {
  const index = childrenIndex(nodes);
  const result: string[] = [];
  const stack = [...(index.get(rootId) ?? [])];
  const seen = new Set<string>([rootId]);
  while (stack.length) {
    const node = stack.pop();
    if (!node || seen.has(node.id)) {
      continue;
    }
    seen.add(node.id);
    result.push(node.id);
    const children = index.get(node.id);
    if (children) {
      for (let indexChild = children.length - 1; indexChild >= 0; indexChild -= 1) {
        stack.push(children[indexChild]);
      }
    }
  }
  return result;
}

export function replacePathTail(path: string, name: string, fallbackId: string): string {
  const label = name || fallbackId;
  const slash = path.lastIndexOf(' / ');
  return slash === -1 ? label : `${path.slice(0, slash + 3)}${label}`;
}

export function patchNodeFields(
  nodes: EquipmentNode[],
  nodeId: string,
  patch: Partial<Pick<EquipmentNode, 'name' | 'description' | 'attributes'>>,
): EquipmentNode[] {
  const current = findNode(nodes, nodeId);
  if (!current) {
    return nodes;
  }

  const index = nodes.indexOf(current);
  if (index < 0) {
    return nodes;
  }

  const name = patch.name ?? current.name;
  const description = patch.description ?? current.description;
  const attributes = patch.attributes ?? current.attributes;
  if (name === current.name && description === current.description && patch.attributes == null) {
    return nodes;
  }

  const updated: EquipmentNode = { ...current, name, description, attributes };
  if (name !== current.name) {
    updated.path = replacePathTail(current.path, name, current.id);
  }

  const next = nodes.slice();
  next[index] = updated;
  const replaced = new Map<string, EquipmentNode>([[nodeId, updated]]);
  if (name === current.name || current.path === updated.path) {
    rememberIndexes(nodes, next, { replaced });
    return next;
  }

  const childIds = descendantIds(nodes, nodeId);
  if (childIds.length) {
    const shiftIds = new Set(childIds);
    for (let position = 0; position < next.length; position += 1) {
      const node = next[position];
      if (!shiftIds.has(node.id)) {
        continue;
      }
      const shifted = { ...node, path: updated.path + node.path.slice(current.path.length) };
      next[position] = shifted;
      replaced.set(shifted.id, shifted);
    }
  }
  rememberIndexes(nodes, next, { replaced });
  return next;
}

export function withDerived(nodes: EquipmentNode[]): EquipmentNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return nodes.map((node) => {
    const names: string[] = [];
    let depth = 0;
    let current: EquipmentNode | undefined = node;
    const seen = new Set<string>();
    while (current) {
      if (seen.has(current.id)) {
        break;
      }
      seen.add(current.id);
      names.unshift(current.name || current.id);
      if (!current.parentId) {
        break;
      }
      depth += 1;
      current = byId.get(current.parentId);
    }
    return { ...node, depth, path: names.join(' / ') };
  });
}

function toStoredJsonNode(node: EquipmentNode): StoredEquipmentNode {
  const attributes = node.attributes.filter((item) => item.name.trim() || item.value.trim());
  return {
    id: storedNodeId(node.id),
    parentId: node.parentId == null ? null : storedNodeId(node.parentId),
    nodeType: node.nodeType,
    name: node.name,
    description: node.description,
    sortOrder: node.sortOrder,
    ...(attributes.length ? { attributes } : {}),
  };
}

export function toStoredJson(nodes: EquipmentNode[]): EquipmentDefinition {
  return { nodes: nodes.map(toStoredJsonNode) };
}

export function createNode(
  nodes: EquipmentNode[],
  sequences: Record<string, number>,
  nodeType: EquipmentNodeType,
  parentId: string | null,
  name: string,
): { node: EquipmentNode; sequences: Record<string, number> } {
  const issued = takeNextNodeId(sequences, nodeType);
  const siblings = childrenOf(nodes, parentId);
  const sortOrder = siblings.reduce((max, node) => Math.max(max, node.sortOrder), -1) + 1;
  return {
    sequences: issued.sequences,
    node: {
      id: issued.id,
      parentId,
      nodeType,
      name: name.trim() || `New ${nodeType}`,
      description: '',
      attributes: NO_ATTRIBUTES,
      sortOrder,
      depth: 0,
      path: '',
    },
  };
}

export function moveSibling(nodes: EquipmentNode[], nodeId: string, direction: -1 | 1): EquipmentNode[] {
  const node = findNode(nodes, nodeId);
  if (!node) {
    return nodes;
  }

  const siblings = childrenOf(nodes, node.parentId);
  const index = siblings.findIndex((item) => item.id === nodeId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= siblings.length) {
    return nodes;
  }

  const ordered = [...siblings];
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  const order = new Map(ordered.map((item, position) => [item.id, position]));
  const next = nodes.slice();
  const replaced = new Map<string, EquipmentNode>();
  for (let position = 0; position < next.length; position += 1) {
    const item = next[position];
    const sortOrder = order.get(item.id);
    if (sortOrder == null || sortOrder === item.sortOrder) {
      continue;
    }
    const updated = { ...item, sortOrder };
    next[position] = updated;
    replaced.set(item.id, updated);
  }
  if (!replaced.size) {
    return nodes;
  }
  rememberIndexes(nodes, next, { replaced });
  return next;
}

export function removeNode(nodes: EquipmentNode[], nodeId: string): EquipmentNode[] {
  const node = findNode(nodes, nodeId);
  if (!node) {
    return nodes;
  }

  const drop = new Set([nodeId, ...descendantIds(nodes, nodeId)]);
  const next = nodes.filter((item) => !drop.has(item.id));
  const children = childrenIndexCache.get(nodes);
  const byId = byIdCache.get(nodes);
  if (!children || !byId) {
    return next;
  }

  const nextChildren = new Map(children);
  const nextById = new Map(byId);
  const parents = new Set<string | null>();
  for (const id of drop) {
    const dropped = byId.get(id);
    if (dropped) {
      parents.add(dropped.parentId ?? null);
    }
    nextById.delete(id);
    nextChildren.delete(id);
  }
  for (const parentId of parents) {
    if (parentId != null && drop.has(parentId)) {
      continue;
    }
    const siblings = nextChildren.get(parentId);
    if (!siblings) {
      continue;
    }
    const remaining = siblings.filter((item) => !drop.has(item.id));
    if (remaining.length) {
      nextChildren.set(parentId, remaining);
    } else {
      nextChildren.delete(parentId);
    }
  }
  childrenIndexCache.set(next, nextChildren);
  byIdCache.set(next, nextById);
  return next;
}

const SEARCH_MATCH_LIMIT = 200;

export type SearchIndex = {
  records: { id: string; parentId: string | null; haystack: string }[];
  parentById: Map<string, string | null>;
};

export type SearchQuery = {
  ids: Set<string> | null;
  total: number;
  shown: number;
};

export function buildSearchIndex(nodes: EquipmentNode[]): SearchIndex {
  const records = nodes.map((node) => ({
    id: node.id,
    parentId: node.parentId,
    haystack: `${node.id} ${storedNodeId(node.id)} ${node.name} ${node.nodeType}`.toLowerCase(),
  }));
  return {
    records,
    parentById: new Map(records.map((record) => [record.id, record.parentId])),
  };
}

export function querySearchIndex(index: SearchIndex, search: string): SearchQuery {
  const term = search.trim().toLowerCase();
  if (!term) {
    return { ids: null, total: 0, shown: 0 };
  }

  const visible = new Set<string>();
  let total = 0;
  let shown = 0;
  for (const record of index.records) {
    if (!record.haystack.includes(term)) {
      continue;
    }
    total += 1;
    if (shown >= SEARCH_MATCH_LIMIT) {
      continue;
    }
    shown += 1;
    visible.add(record.id);
    let parentId = record.parentId;
    const seen = new Set<string>();
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      visible.add(parentId);
      parentId = index.parentById.get(parentId) ?? null;
    }
  }

  return { ids: visible, total, shown };
}

function readAttributes(value: unknown): EquipmentAttribute[] {
  if (!Array.isArray(value) || value.length === 0) {
    return NO_ATTRIBUTES;
  }

  const attributes: EquipmentAttribute[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const row = item as Record<string, unknown>;
    const name = String(row.name ?? '');
    const attributeValue = String(row.value ?? '');
    if (!name.trim() && !attributeValue.trim()) {
      continue;
    }
    attributes.push({
      id: String(row.id || crypto.randomUUID()),
      name,
      value: attributeValue,
    });
  }
  return attributes.length ? attributes : NO_ATTRIBUTES;
}

export function parseStoredNodes(value: unknown): EquipmentNode[] {
  const source = value && typeof value === 'object' ? (value as { nodes?: unknown }).nodes : null;
  if (!Array.isArray(source)) {
    return [];
  }

  const nodes: EquipmentNode[] = [];
  for (const item of source) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const row = item as Record<string, unknown>;
    const nodeType = normalizeNodeType(String(row.nodeType ?? ''));
    if (!nodeType) {
      continue;
    }
    nodes.push({
      id: canonicalNodeId(String(row.id ?? '')),
      parentId: row.parentId == null || row.parentId === '' ? null : canonicalNodeId(String(row.parentId)),
      nodeType,
      name: String(row.name ?? ''),
      description: String(row.description ?? ''),
      attributes: readAttributes(row.attributes),
      sortOrder: Number(row.sortOrder ?? 0) || 0,
      depth: Number(row.depth ?? 0) || 0,
      path: String(row.path ?? ''),
    });
  }

  return nodes;
}

export function parseDefinition(value: unknown): { nodes: EquipmentNode[] } {
  return { nodes: withDerived(parseStoredNodes(value)) };
}

export function hydrateEquipmentNodes(equipmentId: string, definition: unknown): EquipmentNode[] {
  return withDerived(qualifyNodes(equipmentId, parseStoredNodes(definition)));
}

export function equipmentRootsFromList(
  list: { equipmentId: string; equipmentName: string }[],
): EquipmentNode[] {
  return list.map((item, index) => {
    const id = canonicalNodeId(item.equipmentId);
    const name = item.equipmentName || id;
    return {
      id,
      parentId: null,
      nodeType: 'Equipment' as const,
      name,
      description: '',
      attributes: NO_ATTRIBUTES,
      sortOrder: index,
      depth: 0,
      path: name,
    };
  });
}

export function mergeEquipmentNodes(
  nodes: EquipmentNode[],
  equipmentId: string,
  incoming: EquipmentNode[],
): EquipmentNode[] {
  const prefix = `${equipmentId}/`;
  const stub = nodes.find((node) => node.id === equipmentId);
  const nextIncoming = stub
    ? incoming.map((node) => (node.id === equipmentId ? { ...node, sortOrder: stub.sortOrder } : node))
    : incoming;
  const next: EquipmentNode[] = [];
  let inserted = false;
  for (const node of nodes) {
    if (node.id === equipmentId || node.id.startsWith(prefix)) {
      if (!inserted) {
        next.push(...nextIncoming);
        inserted = true;
      }
      continue;
    }
    next.push(node);
  }
  if (!inserted) {
    next.push(...nextIncoming);
  }
  return next;
}

export function listItemNodeCount(item: {
  nodeCount?: number;
  definition?: { nodes?: unknown[] };
}): number {
  if (item.nodeCount) {
    return item.nodeCount;
  }
  return item.definition?.nodes?.length ?? 0;
}

export function flowIssues(nodes: EquipmentNode[]): string[] {
  const issues: string[] = [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    const idMatch = storedNodeId(node.id).match(ID_PATTERN);
    if (!idMatch) {
      issues.push(`${node.id} is outside the PREFIX-01 id format.`);
      continue;
    }

    const prefix = NODE_PREFIX[node.nodeType];
    if (idMatch[1].toUpperCase() !== prefix) {
      issues.push(`${node.id} does not match ${node.nodeType}.`);
    }

    if (!node.parentId) {
      if (node.nodeType !== 'Equipment') {
        issues.push(`${node.nodeType} "${node.name}" needs a parent.`);
      }
      continue;
    }

    const parent = byId.get(node.parentId);
    if (!parent) {
      issues.push(`Parent ${node.parentId} for "${node.name}" is missing.`);
      continue;
    }

    if (!isAllowedChild(parent.nodeType, node.nodeType)) {
      const allowed = ALLOWED_CHILDREN[parent.nodeType];
      const allowedLabel = allowed.length ? allowed.join(' or ') : 'nothing';
      issues.push(`${parent.nodeType} "${parent.name}" contains ${node.nodeType}, and only ${allowedLabel} is allowed.`);
    }
  }
  return issues;
}

export function nodeSequences(nodes: StoredEquipmentNode[]): Record<string, number> {
  const sequences: Record<string, number> = {};
  for (const node of nodes) {
    const match = storedNodeId(node.id).match(ID_PATTERN);
    if (!match) {
      continue;
    }
    const prefix = match[1].toUpperCase();
    const value = Number(match[2]);
    sequences[prefix] = Math.max(sequences[prefix] ?? 0, value);
  }
  return sequences;
}

export function equipmentSequenceMap(nodes: EquipmentNode[]): Map<string, Record<string, number>> {
  const map = new Map<string, Record<string, number>>();
  for (const node of nodes) {
    const slash = node.id.indexOf('/');
    const rootId = slash === -1 ? node.id : node.id.slice(0, slash);
    const match = storedNodeId(node.id).match(ID_PATTERN);
    if (!match) {
      continue;
    }
    const prefix = match[1].toUpperCase();
    const value = Number(match[2]);
    const current = map.get(rootId) ?? {};
    current[prefix] = Math.max(current[prefix] ?? 0, value);
    map.set(rootId, current);
  }
  return map;
}

export function maxSequences(definitions: EquipmentDefinition[]): Record<string, number> {
  const sequences: Record<string, number> = {};
  for (const definition of definitions) {
    const next = nodeSequences(definition.nodes);
    for (const [prefix, value] of Object.entries(next)) {
      sequences[prefix] = Math.max(sequences[prefix] ?? 0, value);
    }
  }
  return sequences;
}
