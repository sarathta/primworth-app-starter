import * as XLSXStyle from 'xlsx-js-style';
import type { EquipmentNode } from '@/types/ma.types';
import { EQUIPMENT_TEMPLATE_HEADERS } from '@/utils/ma/equipmentImport.util';
import { childrenOf, storedNodeId } from '@/utils/ma/equipmentTree';

const HEADER_STYLE = {
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '053769' } },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'center' },
};

const INSTRUCTION_TITLE_STYLE = {
  font: { bold: true, sz: 16, color: { rgb: '053769' } },
  alignment: { vertical: 'center' },
};

const INSTRUCTION_HEADING_STYLE = {
  font: { bold: true, sz: 13, color: { rgb: '053769' } },
  alignment: { vertical: 'center' },
};

const INSTRUCTION_HEADINGS = new Set([
  'Sheets',
  'Columns on Tree',
  'Allowed types and id prefixes',
  'Hierarchy rules',
  'File rules',
  'About ids after upload',
  'Tips',
]);

/** Lead-in on each allowed-type row, for example "Equipment → EQP". */
const INSTRUCTION_TYPE_PREFIXES = [
  'Equipment → ',
  'Subsystem → ',
  'Issue → ',
  'Root Cause → ',
  'Check → ',
  'Recommendation → ',
  'Step → ',
];

const TEMPLATE_HEADERS = EQUIPMENT_TEMPLATE_HEADERS;

/**
 * One row = one node. Parent_ID links to another Node_ID.
 * Equipment is always the root (Parent_ID blank).
 * Root Cause may nest under another Root Cause (see RC-02 under RC-01).
 */
const SAMPLE_ROWS: string[][] = [
  ['EQP-01', '', 'Equipment', 'Hot Strip Mill Finishing Train', 'Sample equipment diagnostic tree', '', ''],
  ['SUB-01', 'EQP-01', 'Subsystem', 'F1-F4 Finishing Stands', 'Finishing mill stands group', '', ''],
  ['SUB-02', 'EQP-01', 'Subsystem', 'Laminar Runout Cooling', 'Cooling section after finishing', '', ''],
  ['ISS-01', 'SUB-01', 'Issue', 'Strip thickness out of tolerance', '', '', ''],
  ['ISS-02', 'SUB-01', 'Issue', 'High mill load', '', '', ''],
  ['ISS-03', 'SUB-02', 'Issue', 'Uneven cooling', '', '', ''],
  ['RC-01', 'ISS-01', 'Root Cause', 'Work roll wear', 'Primary cause under the issue', '', ''],
  ['RC-02', 'RC-01', 'Root Cause', 'Uneven roll wear profile', 'Nested root cause under RC-01', '', ''],
  ['RC-03', 'RC-02', 'Root Cause', 'Incorrect grind schedule', 'Nested root cause under RC-02', '', ''],
  ['RC-04', 'ISS-02', 'Root Cause', 'Drive overload', '', '', ''],
  ['RC-05', 'ISS-03', 'Root Cause', 'Clogged header nozzle', '', '', ''],
  ['CHK-01', 'RC-03', 'Check', 'Measure exit gauge', 'Check under nested root cause', '', ''],
  ['CHK-02', 'RC-04', 'Check', 'Check motor current', '', '', ''],
  ['CHK-03', 'RC-05', 'Check', 'Inspect headers', '', '', ''],
  ['REC-01', 'CHK-01', 'Recommendation', 'Change work rolls', '', '', ''],
  ['REC-02', 'CHK-02', 'Recommendation', 'Reduce speed or draft', '', '', ''],
  ['REC-03', 'CHK-03', 'Recommendation', 'Clean or replace nozzle', '', '', ''],
  [
    'ACT-01',
    'REC-01',
    'Step',
    'Lock out stand and change rolls',
    'Isolate hydraulics, change the pair, and restart',
    'Stand',
    'F1-F4',
  ],
  ['ACT-02', 'REC-01', 'Step', 'Record roll change', '', '', ''],
  ['ACT-03', 'REC-02', 'Step', 'Confirm load after adjustment', '', '', ''],
  ['ACT-04', 'REC-03', 'Step', 'Flush header and verify spray', '', '', ''],
];

const INSTRUCTION_ROWS: string[][] = [
  ['Equipment tree upload template'],
  [''],
  ['Sheets'],
  ['1. Repository Builder — enter one node per row using Node_ID and Parent_ID to define the hierarchy.'],
  ['2. Instructions — keep this sheet for reference. Do not rename the Tree column headers.'],
  [''],
  ['Columns on Tree'],
  ['Node_ID — unique id for this row in the file. Use PREFIX-01 format (see Allowed types).'],
  ['Parent_ID — Node_ID of the parent. Leave blank only for the Equipment root.'],
  ['Node_Type — exact type name from the allowed list below.'],
  ['Name — required display name for the node.'],
  ['Description — optional.'],
  ['Attribute name / Attribute value — optional; usually used on Step rows. Leave blank if not needed.'],
  [''],
  ['Allowed types and id prefixes'],
  ['Equipment → EQP (example EQP-01). Exactly one Equipment row. Parent_ID must be blank.'],
  ['Subsystem → SUB (example SUB-01). Parent must be Equipment.'],
  ['Issue → ISS (example ISS-01). Parent must be Subsystem.'],
  ['Root Cause → RC (example RC-01). Parent must be Issue or another Root Cause.'],
  ['Check → CHK (example CHK-01). Parent must be Root Cause.'],
  ['Recommendation → REC (example REC-01). Parent must be Check.'],
  ['Step → ACT (example ACT-01). Parent must be Recommendation.'],
  [''],
  ['Hierarchy rules'],
  ['Flow order: Equipment → Subsystem → Issue → Root Cause → Check → Recommendation → Step.'],
  ['Only Root Cause may nest under the same type (Root Cause under Root Cause).'],
  ['Other types cannot have a child of the same type (no Subsystem under Subsystem, etc.).'],
  ['See sample rows RC-01 → RC-02 → RC-03 for nested Root Cause, then CHK-01 under RC-03.'],
  [''],
  ['File rules'],
  ['Use one equipment per file.'],
  ['Every Parent_ID (when filled) must match an existing Node_ID in the same file.'],
  ['Node_ID values must be unique.'],
  ['Do not leave Name empty.'],
  ['Use the exact Node_Type spellings above (for example "Root Cause", not "Rootcause").'],
  [''],
  ['About ids after upload'],
  ['Node_ID / Parent_ID in this file define parent–child links for import.'],
  ['On import the application maps the structure and assigns system ids (EQP / SUB / ISS / RC / CHK / REC / ACT).'],
  ['Keep sample ids in PREFIX-01 style so the structure is clear and easy to validate.'],
  [''],
  ['Tips'],
  ['Copy a sample block and change names; keep Parent_ID pointing at the correct Node_ID.'],
  ['Add more nested Root Cause rows by setting Parent_ID to another RC Node_ID.'],
  ['Row order under the same parent is used as display order when SortOrder is not stored in Excel.'],
];

function styleHeader(sheet: XLSXStyle.WorkSheet, columnCount: number) {
  for (let column = 0; column < columnCount; column += 1) {
    const cell = sheet[XLSXStyle.utils.encode_cell({ r: 0, c: column })];
    if (cell) {
      cell.s = HEADER_STYLE;
    }
  }
}

function styleInstructionSheet(sheet: XLSXStyle.WorkSheet) {
  const range = XLSXStyle.utils.decode_range(sheet['!ref'] ?? 'A1');
  const rows: XLSXStyle.RowInfo[] = [];

  for (let row = range.s.r; row <= range.e.r; row += 1) {
    const cell = sheet[XLSXStyle.utils.encode_cell({ r: row, c: 0 })];
    if (!cell || typeof cell.v !== 'string' || !cell.v) {
      continue;
    }
    const text = cell.v;

    if (row === 0) {
      cell.s = INSTRUCTION_TITLE_STYLE;
      rows[row] = { hpt: 24 };
      continue;
    }

    if (INSTRUCTION_HEADINGS.has(text)) {
      cell.s = INSTRUCTION_HEADING_STYLE;
      rows[row] = { hpt: 20 };
      continue;
    }

    if (INSTRUCTION_TYPE_PREFIXES.some((prefix) => text.startsWith(prefix))) {
      cell.s = INSTRUCTION_HEADING_STYLE;
      rows[row] = { hpt: 20 };
    }
  }

  sheet['!rows'] = rows;
}

function buildTreeWorkbook(dataRows: string[][]): XLSXStyle.WorkBook {
  const treeSheet = XLSXStyle.utils.aoa_to_sheet([Array.from(TEMPLATE_HEADERS), ...dataRows]);
  treeSheet['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 40 },
    { wch: 48 },
    { wch: 18 },
    { wch: 16 },
  ];
  treeSheet['!rows'] = [{ hpt: 22 }];
  styleHeader(treeSheet, TEMPLATE_HEADERS.length);

  const instructions = XLSXStyle.utils.aoa_to_sheet(INSTRUCTION_ROWS);
  instructions['!cols'] = [{ wch: 118 }];
  styleInstructionSheet(instructions);

  const workbook = XLSXStyle.utils.book_new();
  XLSXStyle.utils.book_append_sheet(workbook, treeSheet, 'Repository Builder');
  XLSXStyle.utils.book_append_sheet(workbook, instructions, 'Instructions');
  return workbook;
}

function safeFileName(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
    .trim();
  return cleaned || 'Equipment_Tree';
}

/** Depth-first walk matching tree display order (sortOrder among siblings). */
function orderedExportNodes(nodes: EquipmentNode[], rootId: string): EquipmentNode[] {
  const root = nodes.find((node) => node.id === rootId);
  if (!root) {
    return [];
  }
  const result: EquipmentNode[] = [root];
  const walk = (parentId: string) => {
    const kids = childrenOf(nodes, parentId)
      .slice()
      .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
    for (const child of kids) {
      result.push(child);
      walk(child.id);
    }
  };
  walk(rootId);
  return result;
}

function nodesToTemplateRows(nodes: EquipmentNode[], rootId: string): string[][] {
  return orderedExportNodes(nodes, rootId).map((node) => {
    const attribute = node.attributes.find((item) => item.name.trim() || item.value.trim());
    return [
      storedNodeId(node.id),
      node.parentId ? storedNodeId(node.parentId) : '',
      node.nodeType,
      node.name ?? '',
      node.description ?? '',
      attribute?.name ?? '',
      attribute?.value ?? '',
    ];
  });
}

export function downloadEquipmentTreeTemplate(): void {
  XLSXStyle.writeFile(buildTreeWorkbook(SAMPLE_ROWS), 'Equipment_Tree_Template.xlsx');
}

/** Export one equipment tree in the same adjacency format used for upload. */
export function downloadEquipmentTreeExcel(
  nodes: EquipmentNode[],
  rootId: string,
  equipmentName: string,
): void {
  const rows = nodesToTemplateRows(nodes, rootId);
  if (!rows.length) {
    throw new Error('No equipment nodes to export.');
  }
  const fileName = `${safeFileName(equipmentName || storedNodeId(rootId))}.xlsx`;
  XLSXStyle.writeFile(buildTreeWorkbook(rows), fileName);
}
