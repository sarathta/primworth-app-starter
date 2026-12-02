import type {
  ApiEmployeeRow,
  ApiMasterNode,
  CrewEmployee,
  EmployeeCrudPayload,
  EmployeeDropdownOptions,
  EmployeePayload,
  MasterColumn,
  MasterCrudPayload,
  MasterFormField,
  MasterPanel,
} from '@/types/crewPlanner.types';
import {
  EMPLOYEE_MASTER_SCHEMA,
  EMPLOYEE_MASTER_TABLE,
} from '@/types/crewPlanner.types';

export const BOOLEAN_OPTIONS = [
  { label: 'Yes', value: 'true' },
  { label: 'No', value: 'false' },
] as const;

export const EMPLOYEE_STATUSES = ['Active', 'Inactive'] as const;

export const CREW_MASTER_TABLE_ROWS = 12;
export const CREW_MASTER_TABLE_ROWS_OPTIONS = [12, 25, 50, 100];
export const CREW_MASTER_TABLE_PAGINATOR_TEMPLATE =
  'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

export function filterMasterTableRows<T extends object>(rows: T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  if (!term) {
    return rows;
  }

  return rows.filter((row) =>
    Object.values(row).some((value) => {
      if (value == null || typeof value === 'object') {
        return false;
      }

      return String(value).toLowerCase().includes(term);
    }),
  );
}

export function emptyEmployeeForm(): EmployeePayload {
  return {
    employeeId: '',
    name: '',
    department: '',
    designation: '',
    area: '',
    mobile: '',
    status: 'Active',
  };
}

export function sanitizeMobile(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

export function formatEmployeeDate(value: string): string {
  if (!value) {
    return '';
  }

  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

export function mapEmployeeRow(row: ApiEmployeeRow): CrewEmployee {
  return {
    employeeId: row.empid,
    name: row.empname,
    department: row.Department,
    designation: row.Designation,
    area: row.Area ?? row.area ?? '',
    mobile: row.mobile_no ?? '',
    status: row.status ? 'Active' : 'Inactive',
    createdOn: formatEmployeeDate(row.created_on),
    empType: row.emptype,
  };
}

export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(value) &&
    !Number.isNaN(Date.parse(value))
  ) {
    return formatEmployeeDate(value);
  }

  return String(value);
}

export function statusSeverity(status: string): 'success' | 'danger' | 'secondary' {
  return status === 'Active' ? 'success' : 'danger';
}

export function unwrapListResponse(response: unknown): ApiMasterNode[] {
  if (Array.isArray(response)) {
    return response as ApiMasterNode[];
  }

  if (!response || typeof response !== 'object') {
    return [];
  }

  const wrapped = response as Record<string, unknown>;
  const candidates = [wrapped.data, wrapped.result, wrapped.items];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate as ApiMasterNode[];
    }
  }

  return [];
}

export function isHiddenMasterField(field: string): boolean {
  const lower = field.toLowerCase();
  if (lower === 'id') {
    return true;
  }

  return ['bg_color', 'text_color', 'border_color', 'background_color', 'bordercolor'].includes(lower);
}

export function inferFieldType(field: string): string {
  const lower = field.toLowerCase();
  if (lower.endsWith('_time') || lower.includes('time')) {
    return 'time';
  }
  if (lower.endsWith('_id')) {
    return 'lookup';
  }
  if (lower.startsWith('is_') || lower === 'isdeleted' || lower === 'status' || lower === 'is_active') {
    return 'boolean';
  }
  return 'text';
}

export function formatHeader(field: string): string {
  return field
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

export function collectItemFields(items: Record<string, unknown>[]): string[] {
  const fields: string[] = [];

  for (const item of items) {
    for (const field of Object.keys(item ?? {})) {
      if (!fields.includes(field)) {
        fields.push(field);
      }
    }
  }

  return fields;
}

export function resolveColumns(items: Record<string, unknown>[]): MasterColumn[] {
  if (!items.length) {
    return [];
  }

  return collectItemFields(items).map((field) => ({
    field,
    header: formatHeader(field),
  }));
}

export function buildFormFieldsFromColumns(columns: MasterColumn[]): MasterFormField[] {
  return columns
    .filter((column) => !isHiddenMasterField(column.field))
    .map((column) => ({
      field: column.field,
      label: column.header,
      type: inferFieldType(column.field),
    }));
}

export function normalizeMasterNode(master: ApiMasterNode): MasterPanel {
  const items = Array.isArray(master.children) ? master.children : [];
  const columns = resolveColumns(items);
  const formFields = buildFormFieldsFromColumns(columns);

  return {
    key: master.key,
    title: master.label,
    schema: master.schema,
    tableName: master.tableName,
    columns,
    formFields,
    items,
    optionField: columns.find((column) => !isHiddenMasterField(column.field))?.field,
  };
}

export function normalizeMasterResponse(response: unknown): MasterPanel[] {
  return unwrapListResponse(response)
    .filter((node) => node.key !== 'employee_master')
    .map((master) => normalizeMasterNode(master));
}

export function getMasterColumns(master: MasterPanel): MasterColumn[] {
  return (master?.columns ?? []).filter((column) => !isHiddenMasterField(column.field));
}

export function getMasterDialogFields(master: MasterPanel): MasterFormField[] {
  return (master?.formFields ?? []).filter((field) => !isHiddenMasterField(field.field));
}

export function getMasterFieldType(field: MasterFormField): string {
  return field.type.toLowerCase();
}

export function getMasterFieldOptions(field: MasterFormField): { label: string; value: string }[] {
  return field.options ?? field.optionList ?? [];
}

export function isSelectField(field: MasterFormField): boolean {
  return getMasterFieldType(field) === 'select';
}

export function isLookupField(field: MasterFormField): boolean {
  return getMasterFieldType(field) === 'lookup';
}

export function isBooleanField(field: MasterFormField): boolean {
  return getMasterFieldType(field) === 'boolean';
}

export function isTimeField(field: MasterFormField): boolean {
  if (getMasterFieldType(field) === 'time') {
    return true;
  }

  const key = field.field.toLowerCase();
  return key.endsWith('_time') || key.includes('time');
}

export function getMasterItemId(item: Record<string, unknown>): string | number | null {
  const id = item?.id ?? item?.ID;
  if (id === undefined || id === null || id === '') {
    return null;
  }

  const numericId = Number(id);
  return Number.isNaN(numericId) ? String(id) : numericId;
}

export function getMasterNameField(master: MasterPanel): string {
  const nameField = (master.formFields ?? []).find((field) => field.field.toLowerCase() === 'name');
  if (nameField) {
    return nameField.field;
  }

  const dialogField = getMasterDialogFields(master).find((field) => {
    const type = inferFieldType(field.field);
    return type === 'text' || type === 'time';
  });

  if (dialogField) {
    return dialogField.field;
  }

  if (master.optionField && !isHiddenMasterField(master.optionField)) {
    return master.optionField;
  }

  return 'name';
}

export function getMasterEntryLabel(master: MasterPanel, item: Record<string, unknown>): string {
  const nameField = getMasterNameField(master);
  const value = item[nameField];

  if (value !== null && value !== undefined && String(value).trim() !== '') {
    return String(value);
  }

  return 'this entry';
}

function isStatusField(field: string): boolean {
  const lower = field.toLowerCase();
  return lower === 'is_active' || lower === 'isactive';
}

function coerceFormValue(key: string, value: string): unknown {
  if (isStatusField(key) || inferFieldType(key) === 'boolean') {
    return value === 'true';
  }

  if (key.toLowerCase().endsWith('_id')) {
    const numeric = Number(value);
    return Number.isNaN(numeric) ? value : numeric;
  }

  return value;
}

export function buildMasterForm(
  master: MasterPanel,
  item?: Record<string, unknown>,
): Record<string, string> {
  const form: Record<string, string> = {};
  const fields = getMasterDialogFields(master);

  for (const field of fields) {
    const key = field.field;
    const value = item?.[key];
    if (value === undefined || value === null) {
      form[key] = inferFieldType(key) === 'boolean' ? 'true' : '';
    } else if (typeof value === 'boolean') {
      form[key] = value ? 'true' : 'false';
    } else {
      form[key] = String(value);
    }
  }

  return form;
}

export function validateMasterForm(master: MasterPanel, form: Record<string, string>): boolean {
  const fields = getMasterDialogFields(master);
  if (!fields.length) {
    return false;
  }

  for (const field of fields) {
    if (!String(form[field.field] ?? '').trim()) {
      return false;
    }
  }

  return true;
}

export function buildMasterCrudPayload(
  master: MasterPanel,
  form: Record<string, string>,
  editingId: string | number | null,
  isEdit: boolean,
): MasterCrudPayload {
  const data: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(form)) {
    if (value === '' && inferFieldType(key) !== 'boolean') {
      continue;
    }
    data[key] = coerceFormValue(key, value);
  }

  const payload: MasterCrudPayload = {
    tableName: master.tableName,
    schema: master.schema,
    data,
  };

  if (isEdit) {
    payload.id = editingId;
  }

  return payload;
}

export function validateEmployeeForm(form: EmployeePayload): boolean {
  if (!form.employeeId?.trim()) return false;
  if (!form.name?.trim()) return false;
  if (!form.department?.trim()) return false;
  if (!form.designation?.trim()) return false;
  if (!form.area?.trim()) return false;
  if (!form.mobile) {
    form.mobile = '';
  }
  return true;
}

export function buildEmployeeCrudPayload(
  form: EmployeePayload,
  editingId: string | null,
  isEdit: boolean,
  dropdowns: EmployeeDropdownOptions,
): EmployeeCrudPayload {
  const departmentId = dropdowns.departmentIds.get(form.department.trim().toLowerCase());
  const designationId = dropdowns.designationIds.get(form.designation.trim().toLowerCase());
  const areaId = dropdowns.areaIds.get(form.area.trim().toLowerCase());

  const data: Record<string, unknown> = {
    empid: form.employeeId.trim(),
    empname: form.name.trim(),
    department: form.department,
    designation: form.designation,
    area: form.area,
    mobile_no: form.mobile || '',
  };

  if (departmentId !== undefined) {
    data.department_id = departmentId;
  }

  if (designationId !== undefined) {
    data.designation_id = designationId;
  }

  if (areaId !== undefined) {
    data.area_id = areaId;
  }

  if (isEdit) {
    data.status = form.status === 'Active';
  }

  const payload: EmployeeCrudPayload = {
    tableName: EMPLOYEE_MASTER_TABLE,
    schema: EMPLOYEE_MASTER_SCHEMA,
    data,
  };

  if (isEdit && editingId) {
    payload.id = editingId;
  }

  return payload;
}

export function extractMasterOptionNames(master: MasterPanel | undefined): string[] {
  if (!master?.items?.length) {
    return [];
  }

  const nameField = master.optionField ?? 'name';
  return master.items
    .map((item) => String(item[nameField] ?? item.name ?? ''))
    .filter(Boolean);
}

export function buildMasterIdLookup(master: MasterPanel | undefined): Map<string, string | number> {
  const lookup = new Map<string, string | number>();

  if (!master?.items?.length) {
    return lookup;
  }

  const nameField = master.optionField ?? 'name';
  for (const item of master.items) {
    const name = String(item[nameField] ?? item.name ?? '').trim();
    const id = item.id;
    if (name && id !== undefined && id !== null && id !== '') {
      lookup.set(name.toLowerCase(), id as string | number);
    }
  }

  return lookup;
}

export function buildEmployeeDropdownOptions(masters: MasterPanel[]): EmployeeDropdownOptions {
  const departmentMaster = masters.find((m) => m.key === 'department_master');
  const designationMaster = masters.find((m) => m.key === 'designation_master');
  const areaMaster = masters.find((m) => m.key === 'area_master');

  return {
    departmentOptions: extractMasterOptionNames(departmentMaster),
    designationOptions: extractMasterOptionNames(designationMaster),
    areaOptions: extractMasterOptionNames(areaMaster),
    departmentIds: buildMasterIdLookup(departmentMaster),
    designationIds: buildMasterIdLookup(designationMaster),
    areaIds: buildMasterIdLookup(areaMaster),
  };
}

export function findLinkedMaster(fieldKey: string, masters: MasterPanel[]): MasterPanel | null {
  const normalizedField = fieldKey.toLowerCase().replace(/_id$/, '');
  return (
    masters.find((master) => {
      const key = String(master.key ?? '').toLowerCase();
      const table = String(master.tableName ?? '').toLowerCase();
      return key.includes(normalizedField) || table.includes(normalizedField);
    }) ?? null
  );
}

export function getLookupOptions(
  fieldKey: string,
  masters: MasterPanel[],
): { label: string; value: string }[] {
  const linkedMaster = findLinkedMaster(fieldKey, masters);
  if (!linkedMaster?.items?.length) {
    return [];
  }

  const labelField = linkedMaster.optionField ?? 'name';
  return linkedMaster.items
    .map((item) => {
      const value = item.id;
      if (value === undefined || value === null || value === '') {
        return null;
      }

      const label = item[labelField] ?? item.name ?? item.label ?? value;
      return {
        label: String(label),
        value: String(value),
      };
    })
    .filter((option): option is { label: string; value: string } => option !== null);
}

export function filterEmployees(employees: CrewEmployee[], search: string): CrewEmployee[] {
  const term = search.trim().toLowerCase();
  if (!term) {
    return employees;
  }

  return employees.filter((employee) =>
    [
      employee.employeeId,
      employee.name,
      employee.department,
      employee.designation,
      employee.area,
      employee.mobile,
      employee.status,
    ].some((value) => String(value ?? '').toLowerCase().includes(term)),
  );
}

export function ensureActiveMasterKey(activeKey: string, masters: MasterPanel[]): string {
  if (!masters.length) {
    return '';
  }

  if (!masters.some((master) => master.key === activeKey)) {
    return masters[0].key;
  }

  return activeKey;
}

export function getCellValue(row: Record<string, unknown>, field: string): unknown {
  return row?.[field];
}
