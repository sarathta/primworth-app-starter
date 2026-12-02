import * as XLSX from 'xlsx';
import * as XLSXStyle from 'xlsx-js-style';
import type { CrewEmployee, EmployeeDropdownOptions, EmployeePayload } from '@/types/crewPlanner.types';
import { sanitizeMobile } from '@/utils/crewPlanner/masterdataUtils';

export interface EmployeeImportIssue {
  rowNumber: number;
  employeeId: string;
  employeeName: string;
  message: string;
}

export interface ValidEmployeeImportRow {
  rowNumber: number;
  form: EmployeePayload;
}

export interface EmployeeImportResult {
  headerError: string | null;
  validRows: ValidEmployeeImportRow[];
  issues: EmployeeImportIssue[];
}

const TEMPLATE_HEADERS = [
  'Employee ID',
  'Employee Name',
  'Department',
  'Designation',
  'Area',
  'Mobile Number',
] as const;

const HEADER_STYLE = {
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '053769' } },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'center' },
};

type ImportField = 'employeeId' | 'name' | 'department' | 'designation' | 'area' | 'mobile';

const HEADER_ALIASES: Record<string, ImportField> = {
  'employee id': 'employeeId',
  'emp id': 'employeeId',
  empid: 'employeeId',
  'employee name': 'name',
  'emp name': 'name',
  name: 'name',
  department: 'department',
  designation: 'designation',
  area: 'area',
  'mobile number': 'mobile',
  mobile: 'mobile',
  'mobile no': 'mobile',
};

const REQUIRED_FIELDS: ImportField[] = ['employeeId', 'name', 'department', 'designation', 'area'];

const FIELD_LABELS: Record<ImportField, string> = {
  employeeId: 'Employee ID',
  name: 'Employee Name',
  department: 'Department',
  designation: 'Designation',
  area: 'Area',
  mobile: 'Mobile Number',
};

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function cellText(value: unknown): string {
  if (value == null) {
    return '';
  }

  return String(value).trim();
}

function isBlankRow(row: unknown[]): boolean {
  return row.every((cell) => !cellText(cell));
}

function resolveMasterValue(
  label: string,
  rawValue: string,
  options: string[],
  ids: Map<string, string | number>,
): { message: string | null; canonical: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { message: `${label} is blank.`, canonical: '' };
  }

  const key = trimmed.toLowerCase();
  const canonical = options.find((option) => option.trim().toLowerCase() === key) ?? '';
  const id = ids.get(key);
  if (!canonical || id === undefined || id === null || id === '') {
    return {
      message: `${label} "${trimmed}" does not match ${label.toLowerCase()} master.`,
      canonical: '',
    };
  }

  return { message: null, canonical };
}

function findHeaderRow(rows: unknown[][]): number {
  const limit = Math.min(rows.length, 10);
  for (let index = 0; index < limit; index += 1) {
    const headers = (rows[index] ?? []).map(normalizeHeader);
    const fields = new Set(
      headers.map((header) => HEADER_ALIASES[header]).filter((field): field is ImportField => Boolean(field)),
    );
    if (fields.has('employeeId') && fields.has('department') && fields.has('designation') && fields.has('area')) {
      return index;
    }
  }

  return -1;
}

const EXPORT_HEADERS = [
  'Employee ID',
  'Employee Name',
  'Department',
  'Designation',
  'Area',
  'Mobile Number',
  'Status',
  'Created On',
] as const;

export function exportEmployeeRecords(employees: CrewEmployee[]): void {
  const dataRows = employees.map((employee) => [
    employee.employeeId,
    employee.name,
    employee.department,
    employee.designation,
    employee.area,
    employee.mobile,
    employee.status,
    employee.createdOn,
  ]);
  const worksheet = XLSXStyle.utils.aoa_to_sheet([Array.from(EXPORT_HEADERS), ...dataRows]);
  worksheet['!cols'] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
  ];

  for (let column = 0; column < EXPORT_HEADERS.length; column += 1) {
    const cellRef = XLSXStyle.utils.encode_cell({ r: 0, c: column });
    const cell = worksheet[cellRef];
    if (cell) {
      cell.s = HEADER_STYLE;
    }
  }

  const workbook = XLSXStyle.utils.book_new();
  XLSXStyle.utils.book_append_sheet(workbook, worksheet, 'Employees');
  XLSXStyle.writeFile(workbook, 'Employee_List.xlsx');
}

export function downloadEmployeeImportTemplate(dropdowns: EmployeeDropdownOptions): void {
  const employeesSheet = XLSXStyle.utils.aoa_to_sheet([Array.from(TEMPLATE_HEADERS)]);
  employeesSheet['!cols'] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
  ];
  employeesSheet['!rows'] = [{ hpt: 22 }];

  for (let column = 0; column < TEMPLATE_HEADERS.length; column += 1) {
    const cellRef = XLSXStyle.utils.encode_cell({ r: 0, c: column });
    const cell = employeesSheet[cellRef];
    if (cell) {
      cell.s = HEADER_STYLE;
    }
  }

  const maxMasterRows = Math.max(
    dropdowns.departmentOptions.length,
    dropdowns.designationOptions.length,
    dropdowns.areaOptions.length,
  );
  const masterRows: string[][] = [['Department', 'Designation', 'Area']];
  for (let index = 0; index < maxMasterRows; index += 1) {
    masterRows.push([
      dropdowns.departmentOptions[index] ?? '',
      dropdowns.designationOptions[index] ?? '',
      dropdowns.areaOptions[index] ?? '',
    ]);
  }

  const mastersSheet = XLSXStyle.utils.aoa_to_sheet(masterRows);
  mastersSheet['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 28 }];
  for (let column = 0; column < 3; column += 1) {
    const cellRef = XLSXStyle.utils.encode_cell({ r: 0, c: column });
    const cell = mastersSheet[cellRef];
    if (cell) {
      cell.s = HEADER_STYLE;
    }
  }

  const instructions = XLSXStyle.utils.aoa_to_sheet([
    ['Employee upload instructions'],
    ['Enter one employee per row on the Employees sheet.'],
    ['Department, Designation, and Area must match a value on the Master Values sheet.'],
    ['Blank or unmatched master values are rejected, and no employees from that file are saved.'],
    ['Employee ID must be unique in the file and must not already exist.'],
    ['Employee ID and Employee Name are required. Mobile Number is optional.'],
    ['Do not rename the column headers on the Employees sheet.'],
  ]);
  instructions['!cols'] = [{ wch: 96 }];

  const workbook = XLSXStyle.utils.book_new();
  XLSXStyle.utils.book_append_sheet(workbook, employeesSheet, 'Employees');
  XLSXStyle.utils.book_append_sheet(workbook, mastersSheet, 'Master Values');
  XLSXStyle.utils.book_append_sheet(workbook, instructions, 'Instructions');
  XLSXStyle.writeFile(workbook, 'Employee_Upload_Template.xlsx');
}

export function parseEmployeeImportFile(
  buffer: ArrayBuffer,
  dropdowns: EmployeeDropdownOptions,
  existingEmployees: CrewEmployee[],
): EmployeeImportResult {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName =
    workbook.SheetNames.find((name) => name.trim().toLowerCase() === 'employees') ?? workbook.SheetNames[0];

  if (!sheetName) {
    return {
      headerError: 'The Excel file is empty. Use the employee upload template.',
      validRows: [],
      issues: [],
    };
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  const headerIndex = findHeaderRow(rows);
  if (headerIndex < 0) {
    return {
      headerError:
        'The Employees sheet must include Employee ID, Employee Name, Department, Designation, and Area columns. Download the template and try again.',
      validRows: [],
      issues: [],
    };
  }

  const headerRow = rows[headerIndex] ?? [];
  const columnIndex = new Map<ImportField, number>();
  headerRow.forEach((cell, index) => {
    const field = HEADER_ALIASES[normalizeHeader(cell)];
    if (field && !columnIndex.has(field)) {
      columnIndex.set(field, index);
    }
  });

  const missing = REQUIRED_FIELDS.filter((field) => !columnIndex.has(field)).map((field) => FIELD_LABELS[field]);
  if (missing.length) {
    return {
      headerError: `Missing columns: ${missing.join(', ')}. Download the template and try again.`,
      validRows: [],
      issues: [],
    };
  }

  interface DraftRow {
    rowNumber: number;
    employeeId: string;
    name: string;
    mobile: string;
    department: string;
    designation: string;
    area: string;
    messages: string[];
  }

  const drafts: DraftRow[] = [];
  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    if (!Array.isArray(row) || isBlankRow(row)) {
      continue;
    }

    const read = (field: ImportField) => cellText(row[columnIndex.get(field) ?? -1]);
    const employeeId = read('employeeId');
    const name = read('name');
    const messages: string[] = [];

    if (!employeeId) {
      messages.push('Employee ID is blank.');
    }
    if (!name) {
      messages.push('Employee Name is blank.');
    }

    const department = resolveMasterValue(
      'Department',
      read('department'),
      dropdowns.departmentOptions,
      dropdowns.departmentIds,
    );
    const designation = resolveMasterValue(
      'Designation',
      read('designation'),
      dropdowns.designationOptions,
      dropdowns.designationIds,
    );
    const area = resolveMasterValue('Area', read('area'), dropdowns.areaOptions, dropdowns.areaIds);

    if (department.message) {
      messages.push(department.message);
    }
    if (designation.message) {
      messages.push(designation.message);
    }
    if (area.message) {
      messages.push(area.message);
    }

    drafts.push({
      rowNumber: index + 1,
      employeeId,
      name,
      mobile: sanitizeMobile(read('mobile')),
      department: department.canonical,
      designation: designation.canonical,
      area: area.canonical,
      messages,
    });
  }

  const idRows = new Map<string, number[]>();
  for (const draft of drafts) {
    const key = draft.employeeId.trim().toLowerCase();
    if (!key) {
      continue;
    }
    const rowsForId = idRows.get(key) ?? [];
    rowsForId.push(draft.rowNumber);
    idRows.set(key, rowsForId);
  }

  const existingIds = new Set(
    existingEmployees
      .map((employee) => employee.employeeId.trim().toLowerCase())
      .filter((employeeId) => employeeId.length > 0),
  );

  for (const draft of drafts) {
    const key = draft.employeeId.trim().toLowerCase();
    if (!key) {
      continue;
    }

    const rowsForId = idRows.get(key) ?? [];
    if (rowsForId.length > 1) {
      draft.messages.push(
        `Employee ID "${draft.employeeId}" is duplicated in this file (rows ${rowsForId.join(', ')}).`,
      );
    }
    if (existingIds.has(key)) {
      draft.messages.push(`Employee ID "${draft.employeeId}" already exists.`);
    }
  }

  const issues: EmployeeImportIssue[] = [];
  const validRows: ValidEmployeeImportRow[] = [];

  for (const draft of drafts) {
    if (draft.messages.length) {
      issues.push({
        rowNumber: draft.rowNumber,
        employeeId: draft.employeeId || '(blank)',
        employeeName: draft.name || '(blank)',
        message: draft.messages.join(' '),
      });
      continue;
    }

    validRows.push({
      rowNumber: draft.rowNumber,
      form: {
        employeeId: draft.employeeId,
        name: draft.name,
        department: draft.department,
        designation: draft.designation,
        area: draft.area,
        mobile: draft.mobile,
        status: 'Active',
      },
    });
  }

  return { headerError: null, validRows, issues };
}
