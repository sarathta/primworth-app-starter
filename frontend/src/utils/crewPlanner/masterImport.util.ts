import * as XLSX from 'xlsx';
import * as XLSXStyle from 'xlsx-js-style';
import type { MasterFormField, MasterPanel } from '@/types/crewPlanner.types';
import {
  formatHeader,
  getLookupOptions,
  getMasterDialogFields,
  getMasterFieldOptions,
  isBooleanField,
  isLookupField,
  isSelectField,
  isTimeField,
} from '@/utils/crewPlanner/masterdataUtils';

export interface MasterImportIssue {
  rowNumber: number;
  recordName: string;
  message: string;
}

export interface ValidMasterImportRow {
  rowNumber: number;
  form: Record<string, string>;
  recordName: string;
}

export interface MasterImportResult {
  headerError: string | null;
  validRows: ValidMasterImportRow[];
  issues: MasterImportIssue[];
}

const HEADER_STYLE = {
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '053769' } },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'center' },
};

const HELPER_SHEETS = new Set(['instructions', 'master values']);

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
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

function isCodeField(field: MasterFormField): boolean {
  const key = field.field.toLowerCase();
  return key === 'code' || key.endsWith('_code') || field.label.trim().toLowerCase() === 'code';
}

function isNameField(field: MasterFormField): boolean {
  const key = field.field.toLowerCase();
  return key === 'name' || key.endsWith('_name') || field.label.trim().toLowerCase() === 'name';
}

function uniqueFields(fields: MasterFormField[]): MasterFormField[] {
  const named = fields.filter((field) => isNameField(field) || isCodeField(field));
  if (named.length) {
    return named;
  }

  const textField = fields.find(
    (field) => !isTimeField(field) && !isBooleanField(field) && !isLookupField(field) && !isSelectField(field),
  );
  return textField ? [textField] : [];
}

function sheetTitle(master: MasterPanel): string {
  const cleaned = master.title.replace(/[\\/*?:[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Master').slice(0, 31);
}

function templateFileName(master: MasterPanel): string {
  const cleaned = master.title.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `${cleaned || 'Master'}_Upload_Template.xlsx`;
}

function fileBaseName(fileName: string): string {
  return fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
}

function identifiesMaster(value: string, master: MasterPanel): boolean {
  const title = normalizeHeader(sheetTitle(master));
  const normalized = normalizeHeader(value);
  if (!title || !normalized) {
    return false;
  }

  return (
    normalized === title ||
    normalized.startsWith(`${title} `) ||
    normalized.endsWith(` ${title}`) ||
    normalized.includes(` ${title} `)
  );
}

function masterFromText(value: string, masters: MasterPanel[]): MasterPanel | null {
  const matches = masters.filter((item) => identifiesMaster(value, item));
  matches.sort(
    (left, right) => normalizeHeader(sheetTitle(right)).length - normalizeHeader(sheetTitle(left)).length,
  );
  return matches[0] ?? null;
}

function masterFromSheetName(sheetName: string, masters: MasterPanel[]): MasterPanel | null {
  const normalized = normalizeHeader(sheetName);
  return masters.find((item) => normalizeHeader(sheetTitle(item)) === normalized) ?? null;
}

function wrongMasterMessage(ownerTitle: string, target: MasterPanel): string {
  return `This file belongs to ${ownerTitle}. Download the ${target.title} template and upload it on the ${target.title} tab.`;
}

function headerAliases(fields: MasterFormField[]): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const field of fields) {
    aliases.set(normalizeHeader(field.label), field.field);
    aliases.set(normalizeHeader(field.field), field.field);
    aliases.set(normalizeHeader(formatHeader(field.field)), field.field);
  }
  return aliases;
}

function requiredFields(fields: MasterFormField[]): MasterFormField[] {
  const required = fields.filter((field) => !isBooleanField(field));
  return required.length ? required : fields;
}

function padTime(value: number): string {
  return String(value).padStart(2, '0');
}

function formatTime(hours: number, minutes: number, seconds: number): string {
  return `${padTime(hours)}:${padTime(minutes)}:${padTime(seconds)}`;
}

function normalizeTime(raw: string): { value: string; error: string | null } {
  const text = raw.trim();
  if (!text) {
    return { value: '', error: 'is blank.' };
  }

  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial >= 0 && serial < 1) {
      const totalSeconds = Math.round(serial * 24 * 60 * 60) % 86400;
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return { value: formatTime(hours, minutes, seconds), error: null };
    }

    return { value: '', error: 'must be a time like 06:00 or 06:00:00.' };
  }

  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i.exec(text);
  if (!match) {
    return { value: '', error: 'must be a time like 06:00 or 06:00:00.' };
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? '0');
  const meridiem = match[4]?.toUpperCase();

  if (minutes > 59 || seconds > 59) {
    return { value: '', error: 'must be a time like 06:00 or 06:00:00.' };
  }

  if (meridiem) {
    if (hours < 1 || hours > 12) {
      return { value: '', error: 'must be a time like 06:00 or 06:00:00.' };
    }
    if (meridiem === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else if (hours > 23) {
    return { value: '', error: 'must be a time like 06:00 or 06:00:00.' };
  }

  return { value: formatTime(hours, minutes, seconds), error: null };
}

function normalizeBoolean(raw: string): { value: string; error: string | null } {
  const text = raw.trim().toLowerCase();
  if (!text) {
    return { value: 'true', error: null };
  }

  if (['yes', 'y', 'true', '1', 'active'].includes(text)) {
    return { value: 'true', error: null };
  }

  if (['no', 'n', 'false', '0', 'inactive'].includes(text)) {
    return { value: 'false', error: null };
  }

  return { value: '', error: 'must be Yes or No.' };
}

function normalizeCode(raw: string): { value: string; error: string | null } {
  const text = raw.trim();
  if (!text) {
    return { value: '', error: 'is blank.' };
  }

  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,9}$/.test(text)) {
    return {
      value: '',
      error: 'must be 1 to 10 letters or numbers, and may include a hyphen or underscore.',
    };
  }

  return { value: text, error: null };
}

function normalizeName(raw: string): { value: string; error: string | null } {
  const text = raw.trim();
  if (!text) {
    return { value: '', error: 'is blank.' };
  }

  if (text.length > 100) {
    return { value: '', error: 'must be 100 characters or fewer.' };
  }

  if (!/[\p{L}\p{N}]/u.test(text)) {
    return { value: '', error: 'must include a letter or number.' };
  }

  return { value: text, error: null };
}

function normalizeText(raw: string, label: string): { value: string; error: string | null } {
  const text = raw.trim();
  if (!text) {
    return { value: '', error: `${label} is blank.` };
  }

  if (text.length > 200) {
    return { value: '', error: `${label} must be 200 characters or fewer.` };
  }

  return { value: text, error: null };
}

function resolveOption(
  label: string,
  rawValue: string,
  options: { label: string; value: string }[],
): { value: string; error: string | null } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { value: '', error: `${label} is blank.` };
  }

  const key = trimmed.toLowerCase();
  const match = options.find(
    (option) => option.label.trim().toLowerCase() === key || option.value.trim().toLowerCase() === key,
  );
  if (!match) {
    return { value: '', error: `${label} "${trimmed}" does not match ${label.toLowerCase()} master.` };
  }

  return { value: match.value, error: null };
}

function existingValues(master: MasterPanel, field: string): Set<string> {
  const values = new Set<string>();
  for (const item of master.items) {
    const value = cellText(item[field]).toLowerCase();
    if (value) {
      values.add(value);
    }
  }
  return values;
}

function findHeaderRow(rows: unknown[][], aliases: Map<string, string>, needed: MasterFormField[]): number {
  const neededKeys = new Set(needed.map((field) => field.field));
  const limit = Math.min(rows.length, 10);

  for (let index = 0; index < limit; index += 1) {
    const found = new Set<string>();
    for (const cell of rows[index] ?? []) {
      const field = aliases.get(normalizeHeader(cell));
      if (field) {
        found.add(field);
      }
    }

    const matched = [...neededKeys].every((field) => found.has(field));
    if (matched) {
      return index;
    }
  }

  return -1;
}

function styleHeaderRow(worksheet: XLSXStyle.WorkSheet, columnCount: number): void {
  for (let column = 0; column < columnCount; column += 1) {
    const cell = worksheet[XLSXStyle.utils.encode_cell({ r: 0, c: column })];
    if (cell) {
      cell.s = HEADER_STYLE;
    }
  }
}

function columnRule(field: MasterFormField): string {
  if (isTimeField(field)) {
    return `${field.label} is required. Use 24-hour time, for example 06:00:00 or 14:00.`;
  }

  if (isBooleanField(field)) {
    return `${field.label} is optional. Use Yes or No. A blank cell is saved as Yes.`;
  }

  if (isLookupField(field) || isSelectField(field)) {
    return `${field.label} is required and must match a value on the Master Values sheet.`;
  }

  if (isCodeField(field)) {
    return `${field.label} is required, must be unique, and may contain letters, numbers, hyphens, or underscores (maximum 10 characters).`;
  }

  if (isNameField(field)) {
    return `${field.label} is required and must be unique. Maximum 100 characters.`;
  }

  return `${field.label} is required.`;
}

export function downloadMasterImportTemplate(master: MasterPanel, masters: MasterPanel[]): void {
  const fields = getMasterDialogFields(master);
  const headers = fields.map((field) => field.label);
  const recordsSheet = XLSXStyle.utils.aoa_to_sheet([headers]);
  recordsSheet['!cols'] = headers.map((header) => ({ wch: Math.max(header.length + 4, 18) }));
  recordsSheet['!rows'] = [{ hpt: 22 }];
  styleHeaderRow(recordsSheet, headers.length);

  const lookupFields = fields.filter((field) => isLookupField(field) || isSelectField(field));
  const masterRows: string[][] = [];
  if (lookupFields.length) {
    masterRows.push(lookupFields.map((field) => field.label));
    const optionLists = lookupFields.map((field) =>
      isLookupField(field) ? getLookupOptions(field.field, masters) : getMasterFieldOptions(field),
    );
    const rowCount = Math.max(...optionLists.map((options) => options.length), 0);
    for (let index = 0; index < rowCount; index += 1) {
      masterRows.push(optionLists.map((options) => options[index]?.label ?? ''));
    }
  }

  const startField = fields.find(
    (field) => isTimeField(field) && /start/i.test(`${field.field} ${field.label}`),
  );
  const endField = fields.find((field) => isTimeField(field) && /end/i.test(`${field.field} ${field.label}`));
  const instructionRows: string[][] = [
    [`${master.title} upload template`],
    ['Enter one record per row on the first sheet.'],
    ['Upload this file only on this master tab. Do not rename the sheet or the template file.'],
    ['Do not rename or remove the column headers.'],
    ['Blank rows are ignored.'],
    ['If any row is invalid, no records from the file are saved.'],
    ...fields.map((field) => [columnRule(field)]),
  ];

  if (startField && endField) {
    instructionRows.push([
      `${endField.label} may be earlier than ${startField.label} when the shift crosses midnight. The two times cannot be the same.`,
    ]);
  }

  const instructionsSheet = XLSXStyle.utils.aoa_to_sheet(instructionRows);
  instructionsSheet['!cols'] = [{ wch: 110 }];

  const workbook = XLSXStyle.utils.book_new();
  XLSXStyle.utils.book_append_sheet(workbook, recordsSheet, sheetTitle(master));
  if (masterRows.length) {
    const mastersSheet = XLSXStyle.utils.aoa_to_sheet(masterRows);
    mastersSheet['!cols'] = lookupFields.map(() => ({ wch: 28 }));
    styleHeaderRow(mastersSheet, lookupFields.length);
    XLSXStyle.utils.book_append_sheet(workbook, mastersSheet, 'Master Values');
  }
  XLSXStyle.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');
  XLSXStyle.writeFile(workbook, templateFileName(master));
}

export function parseMasterImportFile(
  buffer: ArrayBuffer,
  master: MasterPanel,
  masters: MasterPanel[],
  fileName: string,
): MasterImportResult {
  const fields = getMasterDialogFields(master);
  if (!fields.length) {
    return {
      headerError: `${master.title} has no columns to import.`,
      validRows: [],
      issues: [],
    };
  }

  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const fileOwner = masterFromText(fileBaseName(fileName), masters);
  const currentSheetName = workbook.SheetNames.find(
    (name) => masterFromSheetName(name, masters)?.key === master.key,
  );
  const foreignSheetOwner = workbook.SheetNames
    .map((name) => masterFromSheetName(name, masters))
    .find((owner) => owner && owner.key !== master.key);

  if (foreignSheetOwner) {
    return {
      headerError: wrongMasterMessage(foreignSheetOwner.title, master),
      validRows: [],
      issues: [],
    };
  }

  if (fileOwner && fileOwner.key !== master.key) {
    return {
      headerError: wrongMasterMessage(fileOwner.title, master),
      validRows: [],
      issues: [],
    };
  }

  if (!currentSheetName && fileOwner?.key !== master.key) {
    return {
      headerError: `This file is not the ${master.title} template. Use ${templateFileName(master)}, or keep the sheet name as "${sheetTitle(master)}".`,
      validRows: [],
      issues: [],
    };
  }

  const sheetName =
    currentSheetName ??
    workbook.SheetNames.find((name) => !HELPER_SHEETS.has(normalizeHeader(name)));

  if (!sheetName) {
    return {
      headerError: `The Excel file is empty. Download the ${master.title} template and try again.`,
      validRows: [],
      issues: [],
    };
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    defval: '',
    raw: false,
  });
  const aliases = headerAliases(fields);
  const needed = requiredFields(fields);
  const headerIndex = findHeaderRow(rows, aliases, needed);
  if (headerIndex < 0) {
    return {
      headerError: `The sheet must include these columns: ${needed.map((field) => field.label).join(', ')}. Download the ${master.title} template and try again.`,
      validRows: [],
      issues: [],
    };
  }

  const columnIndex = new Map<string, number>();
  const unknownHeaders: string[] = [];
  (rows[headerIndex] ?? []).forEach((cell, index) => {
    const header = cellText(cell);
    if (!header) {
      return;
    }

    const field = aliases.get(normalizeHeader(header));
    if (!field) {
      unknownHeaders.push(header);
      return;
    }

    if (!columnIndex.has(field)) {
      columnIndex.set(field, index);
    }
  });

  if (unknownHeaders.length) {
    return {
      headerError: `Unrecognized columns: ${unknownHeaders.join(', ')}. Download the ${master.title} template and try again.`,
      validRows: [],
      issues: [],
    };
  }

  const missing = needed.filter((field) => !columnIndex.has(field.field)).map((field) => field.label);
  if (missing.length) {
    return {
      headerError: `Missing columns: ${missing.join(', ')}. Download the ${master.title} template and try again.`,
      validRows: [],
      issues: [],
    };
  }

  const nameField = fields.find((field) => isNameField(field));
  const identityFields = uniqueFields(fields);
  const startField = fields.find(
    (field) => isTimeField(field) && /start/i.test(`${field.field} ${field.label}`),
  );
  const endField = fields.find((field) => isTimeField(field) && /end/i.test(`${field.field} ${field.label}`));

  interface DraftRow {
    rowNumber: number;
    form: Record<string, string>;
    recordName: string;
    messages: string[];
  }

  const drafts: DraftRow[] = [];
  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    if (!Array.isArray(row) || isBlankRow(row)) {
      continue;
    }

    const form: Record<string, string> = {};
    const messages: string[] = [];

    for (const field of fields) {
      const raw = cellText(row[columnIndex.get(field.field) ?? -1]);

      if (isTimeField(field)) {
        const parsed = normalizeTime(raw);
        if (parsed.error) {
          messages.push(`${field.label} ${parsed.error}`);
        }
        form[field.field] = parsed.value;
        continue;
      }

      if (isBooleanField(field)) {
        const parsed = normalizeBoolean(raw);
        if (parsed.error) {
          messages.push(`${field.label} ${parsed.error}`);
        }
        form[field.field] = parsed.value;
        continue;
      }

      if (isLookupField(field) || isSelectField(field)) {
        const options = isLookupField(field)
          ? getLookupOptions(field.field, masters)
          : getMasterFieldOptions(field);
        const parsed = resolveOption(field.label, raw, options);
        if (parsed.error) {
          messages.push(parsed.error);
        }
        form[field.field] = parsed.value;
        continue;
      }

      if (isCodeField(field)) {
        const parsed = normalizeCode(raw);
        if (parsed.error) {
          messages.push(`${field.label} ${parsed.error}`);
        }
        form[field.field] = parsed.value;
        continue;
      }

      if (isNameField(field)) {
        const parsed = normalizeName(raw);
        if (parsed.error) {
          messages.push(`${field.label} ${parsed.error}`);
        }
        form[field.field] = parsed.value;
        continue;
      }

      const parsed = normalizeText(raw, field.label);
      if (parsed.error) {
        messages.push(parsed.error);
      }
      form[field.field] = parsed.value;
    }

    if (startField && endField && form[startField.field] && form[startField.field] === form[endField.field]) {
      messages.push(`${startField.label} and ${endField.label} cannot be the same.`);
    }

    drafts.push({
      rowNumber: index + 1,
      form,
      recordName: (nameField ? form[nameField.field] : '') || '(blank)',
      messages,
    });
  }

  for (const field of identityFields) {
    const rowsByValue = new Map<string, number[]>();
    for (const draft of drafts) {
      const key = cellText(draft.form[field.field]).toLowerCase();
      if (!key) {
        continue;
      }
      const rowsForValue = rowsByValue.get(key) ?? [];
      rowsForValue.push(draft.rowNumber);
      rowsByValue.set(key, rowsForValue);
    }

    const existing = existingValues(master, field.field);
    for (const draft of drafts) {
      const rawValue = cellText(draft.form[field.field]);
      const key = rawValue.toLowerCase();
      if (!key) {
        continue;
      }

      const rowsForValue = rowsByValue.get(key) ?? [];
      if (rowsForValue.length > 1) {
        draft.messages.push(
          `${field.label} "${rawValue}" is duplicated in this file (rows ${rowsForValue.join(', ')}).`,
        );
      }
      if (existing.has(key)) {
        draft.messages.push(`${field.label} "${rawValue}" already exists.`);
      }
    }
  }

  const issues: MasterImportIssue[] = [];
  const validRows: ValidMasterImportRow[] = [];

  for (const draft of drafts) {
    if (draft.messages.length) {
      issues.push({
        rowNumber: draft.rowNumber,
        recordName: draft.recordName,
        message: draft.messages.join(' '),
      });
      continue;
    }

    validRows.push({
      rowNumber: draft.rowNumber,
      form: draft.form,
      recordName: draft.recordName,
    });
  }

  return { headerError: null, validRows, issues };
}
