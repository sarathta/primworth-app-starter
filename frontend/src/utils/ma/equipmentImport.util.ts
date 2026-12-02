import * as XLSX from 'xlsx';
import {
  EQUIPMENT_NODE_TYPES,
  NODE_PREFIX,
  type EquipmentAttribute,
  type EquipmentDefinition,
  type EquipmentNodeType,
  type StoredEquipmentNode,
} from '@/types/ma.types';
import { isAllowedChild, normalizeNodeType, takeNextNodeId } from '@/utils/ma/equipmentTree';

export const EQUIPMENT_TEMPLATE_HEADERS = [
  'Node_ID',
  'Parent_ID',
  'Node_Type',
  'Name',
  'Description',
  'Attribute name',
  'Attribute value',
] as const;

/** Base file name from Template download (without extension). */
export const EQUIPMENT_TEMPLATE_FILE_BASE = 'Equipment_Tree_Template';

/**
 * Accepts Equipment_Tree_Template.xlsx and browser copies such as
 * Equipment_Tree_Template(1).xlsx / Equipment_Tree_Template (2).xlsx.
 * Trailing copy numbers in parentheses are ignored; other names are rejected.
 */
export function isEquipmentTemplateFileName(fileName: string): boolean {
  const bare = fileName.replace(/\.(xlsx|xls)$/i, '').trim();
  const withoutCopySuffix = bare.replace(/\s*\(\d+\)\s*$/i, '').trim();
  return withoutCopySuffix.toLowerCase() === EQUIPMENT_TEMPLATE_FILE_BASE.toLowerCase();
}

export interface EquipmentImportIssue {
  id: string;
  rowNumber: number | null;
  nodeId: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface EquipmentImportPreviewNode {
  templateId: string;
  systemId: string;
  parentTemplateId: string | null;
  parentSystemId: string | null;
  nodeType: EquipmentNodeType;
  name: string;
  description: string;
  attributes: EquipmentAttribute[];
  rowNumber: number;
  depth: number;
  issueIds: string[];
}

export interface EquipmentImportResult {
  fileName: string;
  headerError: string | null;
  issues: EquipmentImportIssue[];
  errorCount: number;
  warningCount: number;
  isValid: boolean;
  equipmentName: string;
  nodeCount: number;
  previewNodes: EquipmentImportPreviewNode[];
  definition: EquipmentDefinition | null;
}

type RawRow = {
  rowNumber: number;
  nodeId: string;
  parentId: string;
  nodeTypeRaw: string;
  name: string;
  description: string;
  attributeName: string;
  attributeValue: string;
};

const ID_PATTERN = /^(EQP|SUB|ISS|RC|CHK|REC|ACT)-(\d+)$/i;

const TYPE_PREFIX: Record<EquipmentNodeType, string> = NODE_PREFIX;

function cellText(value: unknown): string {
  if (value == null) {
    return '';
  }
  return String(value).trim();
}

function normalizeHeader(value: unknown): string {
  return cellText(value)
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

const HEADER_ALIASES: Record<string, (typeof EQUIPMENT_TEMPLATE_HEADERS)[number]> = {
  nodeid: 'Node_ID',
  node_id: 'Node_ID',
  parentid: 'Parent_ID',
  parent_id: 'Parent_ID',
  nodetype: 'Node_Type',
  node_type: 'Node_Type',
  name: 'Name',
  description: 'Description',
  attributename: 'Attribute name',
  attribute_name: 'Attribute name',
  attributevalue: 'Attribute value',
  attribute_value: 'Attribute value',
};

function isBlankRow(row: unknown[]): boolean {
  return row.every((cell) => !cellText(cell));
}

function mapHeaders(headerRow: unknown[]): Record<(typeof EQUIPMENT_TEMPLATE_HEADERS)[number], number> | string {
  const indexByField = {} as Record<(typeof EQUIPMENT_TEMPLATE_HEADERS)[number], number>;
  headerRow.forEach((cell, index) => {
    const key = normalizeHeader(cell);
    const field = HEADER_ALIASES[key];
    if (field && indexByField[field] == null) {
      indexByField[field] = index;
    }
  });

  const missing = EQUIPMENT_TEMPLATE_HEADERS.filter((header) => indexByField[header] == null);
  if (missing.length) {
    return `Missing required column(s): ${missing.join(', ')}. Do not rename Tree sheet headers.`;
  }
  return indexByField;
}

function findTreeSheet(workbook: XLSX.WorkBook): XLSX.WorkSheet | null {
  const preferred = workbook.SheetNames.find((name) => name.trim().toLowerCase() === 'tree');
  const sheetName = preferred ?? workbook.SheetNames[0];
  return sheetName ? workbook.Sheets[sheetName] ?? null : null;
}

function issueId(rowNumber: number | null, nodeId: string, message: string): string {
  return `${rowNumber ?? 'x'}|${nodeId}|${message}`;
}

function collectDescendants(
  byParent: Map<string | null, string[]>,
  rootId: string,
): Set<string> {
  const seen = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const current = stack.pop()!;
    if (seen.has(current)) {
      continue;
    }
    seen.add(current);
    for (const child of byParent.get(current) ?? []) {
      stack.push(child);
    }
  }
  return seen;
}

function hasCycle(nodeId: string, parentById: Map<string, string | null>): boolean {
  const seen = new Set<string>();
  let current: string | null = nodeId;
  while (current) {
    if (seen.has(current)) {
      return true;
    }
    seen.add(current);
    current = parentById.get(current) ?? null;
  }
  return false;
}

function topologicalSort(nodeIds: string[], parentById: Map<string, string | null>): string[] {
  const children = new Map<string | null, string[]>();
  const indegree = new Map<string, number>();
  for (const id of nodeIds) {
    indegree.set(id, 0);
  }
  for (const id of nodeIds) {
    const parentId = parentById.get(id) ?? null;
    if (parentId && indegree.has(parentId)) {
      indegree.set(id, (indegree.get(id) ?? 0) + 1);
      const list = children.get(parentId) ?? [];
      list.push(id);
      children.set(parentId, list);
    } else {
      const list = children.get(null) ?? [];
      list.push(id);
      children.set(null, list);
    }
  }

  const queue = nodeIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    ordered.push(id);
    seen.add(id);
    for (const childId of children.get(id) ?? []) {
      const next = (indegree.get(childId) ?? 0) - 1;
      indegree.set(childId, next);
      if (next === 0) {
        queue.push(childId);
      }
    }
  }

  if (ordered.length < nodeIds.length) {
    for (const id of nodeIds) {
      if (!seen.has(id)) {
        ordered.push(id);
      }
    }
  }
  return ordered;
}

function buildAttributes(name: string, value: string): EquipmentAttribute[] {
  if (!name.trim() && !value.trim()) {
    return [];
  }
  return [
    {
      id: crypto.randomUUID(),
      name: name.trim(),
      value: value.trim(),
    },
  ];
}

export function parseEquipmentTreeWorkbook(fileName: string, data: ArrayBuffer): EquipmentImportResult {
  const empty: EquipmentImportResult = {
    fileName,
    headerError: null,
    issues: [],
    errorCount: 0,
    warningCount: 0,
    isValid: false,
    equipmentName: '',
    nodeCount: 0,
    previewNodes: [],
    definition: null,
  };

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(data, { type: 'array' });
  } catch {
    return { ...empty, headerError: 'Could not read this Excel file. Use .xlsx or .xls.' };
  }

  const sheet = findTreeSheet(workbook);
  if (!sheet) {
    return { ...empty, headerError: 'No worksheet found in the workbook.' };
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (!rows.length) {
    return { ...empty, headerError: 'The Tree sheet is empty.' };
  }

  const headerMap = mapHeaders(rows[0] ?? []);
  if (typeof headerMap === 'string') {
    return { ...empty, headerError: headerMap };
  }

  const rawRows: RawRow[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    if (isBlankRow(row)) {
      continue;
    }
    rawRows.push({
      rowNumber: index + 1,
      nodeId: cellText(row[headerMap.Node_ID]),
      parentId: cellText(row[headerMap.Parent_ID]),
      nodeTypeRaw: cellText(row[headerMap.Node_Type]),
      name: cellText(row[headerMap.Name]),
      description: cellText(row[headerMap.Description]),
      attributeName: cellText(row[headerMap['Attribute name']]),
      attributeValue: cellText(row[headerMap['Attribute value']]),
    });
  }

  if (!rawRows.length) {
    return { ...empty, headerError: 'No data rows found under the header on the Tree sheet.' };
  }

  const issues: EquipmentImportIssue[] = [];
  const pushIssue = (
    severity: 'error' | 'warning',
    rowNumber: number | null,
    nodeId: string,
    message: string,
  ) => {
    issues.push({
      id: issueId(rowNumber, nodeId, message),
      rowNumber,
      nodeId,
      severity,
      message,
    });
  };

  const byTemplateId = new Map<string, RawRow>();
  for (const row of rawRows) {
    if (!row.nodeId) {
      pushIssue('error', row.rowNumber, '', 'Node_ID is required.');
      continue;
    }
    if (byTemplateId.has(row.nodeId)) {
      const first = byTemplateId.get(row.nodeId)!;
      pushIssue(
        'error',
        row.rowNumber,
        row.nodeId,
        `Duplicate Node_ID "${row.nodeId}" (also on Excel row ${first.rowNumber}).`,
      );
      continue;
    }
    byTemplateId.set(row.nodeId, row);
  }

  type ParsedNode = {
    row: RawRow;
    nodeType: EquipmentNodeType | null;
  };

  const parsed: ParsedNode[] = [];
  for (const row of rawRows) {
    if (!row.nodeId || !byTemplateId.has(row.nodeId) || byTemplateId.get(row.nodeId) !== row) {
      continue;
    }

    if (!row.name) {
      pushIssue('error', row.rowNumber, row.nodeId, 'Name is required.');
    }

    const nodeType = normalizeNodeType(row.nodeTypeRaw);
    if (!nodeType) {
      pushIssue(
        'error',
        row.rowNumber,
        row.nodeId,
        `Unknown Node_Type "${row.nodeTypeRaw || '(blank)'}". Use: ${EQUIPMENT_NODE_TYPES.join(', ')}.`,
      );
    } else {
      const expectedPrefix = TYPE_PREFIX[nodeType];
      const idMatch = row.nodeId.match(ID_PATTERN);
      if (!idMatch) {
        pushIssue(
          'error',
          row.rowNumber,
          row.nodeId,
          `Node_ID "${row.nodeId}" must use PREFIX-01 format (example ${expectedPrefix}-01).`,
        );
      } else if (idMatch[1].toUpperCase() !== expectedPrefix) {
        pushIssue(
          'error',
          row.rowNumber,
          row.nodeId,
          `Node_ID prefix must be ${expectedPrefix} for Node_Type ${nodeType} (got ${idMatch[1].toUpperCase()}).`,
        );
      }
    }

    if (nodeType === 'Equipment') {
      if (row.parentId) {
        pushIssue('error', row.rowNumber, row.nodeId, 'Equipment must have a blank Parent_ID.');
      }
    } else if (!row.parentId) {
      pushIssue('error', row.rowNumber, row.nodeId, `${nodeType ?? 'Node'} must have a Parent_ID.`);
    } else if (!byTemplateId.has(row.parentId)) {
      pushIssue(
        'error',
        row.rowNumber,
        row.nodeId,
        `Parent_ID "${row.parentId}" was not found in this file.`,
      );
    }

    parsed.push({ row, nodeType });
  }

  const equipmentRows = parsed.filter((item) => item.nodeType === 'Equipment');
  if (equipmentRows.length === 0) {
    pushIssue('error', null, '', 'Exactly one Equipment root is required (Parent_ID blank).');
  } else if (equipmentRows.length > 1) {
    for (const item of equipmentRows) {
      pushIssue(
        'error',
        item.row.rowNumber,
        item.row.nodeId,
        `Multiple Equipment roots found. Keep only one equipment per file.`,
      );
    }
  }

  const parentById = new Map<string, string | null>();
  const typeById = new Map<string, EquipmentNodeType>();
  for (const item of parsed) {
    if (!item.nodeType) {
      continue;
    }
    parentById.set(item.row.nodeId, item.row.parentId || null);
    typeById.set(item.row.nodeId, item.nodeType);
  }

  for (const item of parsed) {
    if (!item.nodeType || !item.row.parentId) {
      continue;
    }
    const parentType = typeById.get(item.row.parentId);
    if (!parentType) {
      continue;
    }
    if (!isAllowedChild(parentType, item.nodeType)) {
      pushIssue(
        'error',
        item.row.rowNumber,
        item.row.nodeId,
        `${item.nodeType} cannot be a child of ${parentType}.`,
      );
    }
    if (hasCycle(item.row.nodeId, parentById)) {
      pushIssue('error', item.row.rowNumber, item.row.nodeId, 'Parent chain forms a cycle.');
    }
  }

  const equipment = equipmentRows[0];
  const byParent = new Map<string | null, string[]>();
  for (const item of parsed) {
    if (!item.nodeType) {
      continue;
    }
    const key = item.row.parentId || null;
    const list = byParent.get(key) ?? [];
    list.push(item.row.nodeId);
    byParent.set(key, list);
  }

  if (equipment?.nodeType === 'Equipment') {
    const reachable = collectDescendants(byParent, equipment.row.nodeId);
    for (const item of parsed) {
      if (!item.nodeType) {
        continue;
      }
      if (!reachable.has(item.row.nodeId)) {
        pushIssue(
          'error',
          item.row.rowNumber,
          item.row.nodeId,
          `Node is not reachable from Equipment root "${equipment.row.nodeId}".`,
        );
      }
    }
  }

  const errorCount = issues.filter((item) => item.severity === 'error').length;
  const warningCount = issues.filter((item) => item.severity === 'warning').length;
  const isValid = errorCount === 0 && equipmentRows.length === 1;

  const issuesByTemplateId = new Map<string, string[]>();
  for (const issue of issues) {
    if (!issue.nodeId) {
      continue;
    }
    const list = issuesByTemplateId.get(issue.nodeId) ?? [];
    list.push(issue.id);
    issuesByTemplateId.set(issue.nodeId, list);
  }

  let previewNodes: EquipmentImportPreviewNode[] = [];
  let definition: EquipmentDefinition | null = null;
  const parsedById = new Map(parsed.map((item) => [item.row.nodeId, item]));
  const depthById = new Map<string, number>();

  const resolveDepth = (templateId: string): number => {
    const cached = depthById.get(templateId);
    if (cached != null) {
      return cached;
    }
    const seen = new Set<string>();
    let depth = 0;
    let walk: string | null = parentById.get(templateId) ?? null;
    while (walk && !seen.has(walk)) {
      seen.add(walk);
      depth += 1;
      walk = parentById.get(walk) ?? null;
    }
    depthById.set(templateId, depth);
    return depth;
  };

  if (isValid && equipment) {
    const validIds = parsed.filter((item) => item.nodeType).map((item) => item.row.nodeId);
    const orderedIds = topologicalSort(validIds, parentById);
    let sequences: Record<string, number> = {};
    const idMap = new Map<string, string>();
    const stored: StoredEquipmentNode[] = [];
    const preview: EquipmentImportPreviewNode[] = [];
    const siblingOrder = new Map<string, number>();

    for (const templateId of orderedIds) {
      const item = parsedById.get(templateId);
      if (!item?.nodeType) {
        continue;
      }
      const parentTemplateId = item.row.parentId || null;
      const parentSystemId = parentTemplateId ? idMap.get(parentTemplateId) ?? null : null;
      const issued = takeNextNodeId(sequences, item.nodeType);
      sequences = issued.sequences;
      const systemId = issued.id;
      idMap.set(templateId, systemId);

      const orderKey = parentSystemId ?? '__root__';
      const sortOrder = siblingOrder.get(orderKey) ?? 0;
      siblingOrder.set(orderKey, sortOrder + 1);

      const attributes = buildAttributes(item.row.attributeName, item.row.attributeValue);
      stored.push({
        id: systemId,
        parentId: parentSystemId,
        nodeType: item.nodeType,
        name: item.row.name,
        description: item.row.description,
        sortOrder,
        ...(attributes.length ? { attributes } : {}),
      });

      preview.push({
        templateId,
        systemId,
        parentTemplateId,
        parentSystemId,
        nodeType: item.nodeType,
        name: item.row.name,
        description: item.row.description,
        attributes,
        rowNumber: item.row.rowNumber,
        depth: resolveDepth(templateId),
        issueIds: issuesByTemplateId.get(templateId) ?? [],
      });
    }

    previewNodes = preview;
    definition = { nodes: stored };
  } else {
    previewNodes = parsed
      .filter((item) => item.nodeType)
      .map((item) => ({
        templateId: item.row.nodeId,
        systemId: item.row.nodeId,
        parentTemplateId: item.row.parentId || null,
        parentSystemId: item.row.parentId || null,
        nodeType: item.nodeType!,
        name: item.row.name || '(unnamed)',
        description: item.row.description,
        attributes: buildAttributes(item.row.attributeName, item.row.attributeValue),
        rowNumber: item.row.rowNumber,
        depth: resolveDepth(item.row.nodeId),
        issueIds: issuesByTemplateId.get(item.row.nodeId) ?? [],
      }));
  }

  return {
    fileName,
    headerError: null,
    issues,
    errorCount,
    warningCount,
    isValid,
    equipmentName: equipment?.row.name?.trim() ?? '',
    nodeCount: previewNodes.length,
    previewNodes,
    definition,
  };
}

export async function readEquipmentTreeFile(file: File): Promise<EquipmentImportResult> {
  const buffer = await file.arrayBuffer();
  return parseEquipmentTreeWorkbook(file.name, buffer);
}
