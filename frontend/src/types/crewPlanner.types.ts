export interface CrewPlanDayColumn {
  date: string;
  day: number;
  dayName: string;
  label: string;
  weekNo: number;
  isCurrentWeek?: boolean;
}

export interface RosterWeekGroup {
  label: string;
  weekNo: number;
  startIndex: number;
  days: CrewPlanDayColumn[];
  isCurrentWeek: boolean;
}

export interface CrewPlanEntry {
  date: string;
  label: string;
  shiftId: number | null;
  shiftName: string | null;
  code: string;
  statusId: number | null;
  statusCode: string | null;
  status: string | null;
  remarks: string | null;
}

export interface CrewPlanEmployee {
  employeeId: string;
  employeeName: string;
  departmentId?: number | null;
  department?: string | null;
  areaId?: number | null;
  area?: string | null;
  mobileNo?: string | null;
  designationId?: number | null;
  designation?: string | null;
  plans: CrewPlanEntry[];
}

export interface CrewPlanFilterEmployee {
  employeeId: string;
  employeeName: string;
}

export interface CrewPlanResponse {
  year: number;
  month: number;
  days: CrewPlanDayColumn[];
  employees: CrewPlanEmployee[];
  departments?: string[];
  designations?: string[];
  employeesFilter?: CrewPlanFilterEmployee[];
}

export interface CrewPlanRow {
  employeeId: string;
  name: string;
  departmentId?: number | null;
  department?: string | null;
  areaId?: number | null;
  area?: string | null;
  mobileNo?: string | null;
  designationId?: number | null;
  designation?: string | null;
  assignments: string[];
  plans: CrewPlanEntry[];
}

export interface CrewPlanFilterParams {
  year?: number;
  month?: number;
  department?: string;
  designation?: string;
  employeeId?: string;
}

export interface UpdateCrewPlanPayload {
  employeeId: string;
  year: number;
  month: number;
  plans: CrewPlanEntry[];
}

export interface DeleteCrewPlanPayload {
  employeeId: string;
  year: number;
  month: number;
}

export interface SelectOption {
  label: string;
  value: string;
}

export interface EmployeeMasterRecord {
  employeeId: string;
  name: string;
  department: string;
  area: string;
}

export interface ApiEmployeeRow {
  empid: string;
  empname: string;
  emptype: string | null;
  Department: string;
  Designation: string;
  Area?: string;
  area?: string;
  mobile_no: string;
  status: boolean;
  created_on: string;
}

export interface ApiMasterNode {
  key: string;
  label: string;
  schema: string;
  tableName: string;
  children?: Record<string, unknown>[];
}

export interface CrewEmployee {
  employeeId: string;
  name: string;
  department: string;
  designation: string;
  area: string;
  mobile: string;
  status: string;
  createdOn: string;
  empType: string | null;
}

export interface EmployeePayload {
  employeeId: string;
  name: string;
  department: string;
  designation: string;
  area: string;
  mobile: string;
  status: string;
}

export interface EmployeeCrudPayload {
  tableName: string;
  schema: string;
  id?: string | number | null;
  data: Record<string, unknown>;
}

export interface EmployeeBulkPayload {
  tableName: string;
  schema: string;
  rows: Record<string, unknown>[];
}

export interface EmployeeBulkResponse {
  message: string;
  saved: number;
}

export const EMPLOYEE_MASTER_TABLE = 'employee_master';
export const EMPLOYEE_MASTER_SCHEMA = 'crew_planner';

export interface MasterColumn {
  field: string;
  header: string;
}

export interface MasterFormField {
  field: string;
  label: string;
  type: string;
  options?: { label: string; value: string }[];
  optionList?: { label: string; value: string }[];
}

export interface MasterPanel {
  key: string;
  title: string;
  schema: string;
  tableName: string;
  columns: MasterColumn[];
  formFields: MasterFormField[];
  items: Record<string, unknown>[];
  optionField?: string;
}

export interface MasterCrudPayload {
  tableName: string;
  schema: string;
  id?: string | number | null;
  data: Record<string, unknown>;
}

export interface MasterBulkPayload {
  tableName: string;
  schema: string;
  rows: Record<string, unknown>[];
}

export interface MasterBulkResponse {
  message: string;
  saved: number;
}

export interface EmployeeDropdownOptions {
  departmentOptions: string[];
  designationOptions: string[];
  areaOptions: string[];
  departmentIds: Map<string, string | number>;
  designationIds: Map<string, string | number>;
  areaIds: Map<string, string | number>;
}

export interface DashboardStatusCount {
  code: string;
  name: string;
  count: number;
  percentage: number;
}

export interface DashboardActiveShift {
  shiftId: number;
  shiftName: string;
  shiftCode: string;
  shiftStartTime: string;
  shiftEndTime: string;
  onDutyCount: number;
}

export interface DashboardOnDuty {
  currentDate: string;
  currentTime: string;
  activeShifts: DashboardActiveShift[];
  totalOnDutyCount: number;
}

export interface DashboardSummaryResponse {
  fromDate: string;
  toDate: string;
  totalEmployees: number;
  totalPlans: number;
  statusCounts: DashboardStatusCount[];
  onDuty?: DashboardOnDuty | null;
}

export type DashboardDetailType = 'status' | 'total';

export interface DashboardFilterParams {
  fromDate?: string;
  toDate?: string;
  departmentId?: number | null;
  areaId?: number | null;
  shiftId?: number | null;
  statusId?: number | null;
  employeeId?: string | null;
  detailType?: DashboardDetailType;
  statusCode?: string;
}

export interface DashboardEmployeeDetailRow {
  employeeId: string;
  employeeName: string;
  department?: string | null;
  area?: string | null;
  designation?: string | null;
  mobileNo?: string | null;
  planDate?: string | null;
  statusCode?: string | null;
  statusName?: string | null;
  shiftName?: string | null;
}

export interface DashboardEmployeeDetailsResponse {
  employees?: DashboardEmployeeDetailRow[];
  items?: DashboardEmployeeDetailRow[];
}

export type DashboardDetailSelection =
  | { kind: 'status'; code: string; label: string }
  | { kind: 'total'; label: string };

export interface IdFilterOption {
  label: string;
  value: number | null;
}

export interface EmployeeFilterOption {
  label: string;
  value: string;
}

export interface DashboardEmployeeMasterRecord {
  employeeId: string;
  name: string;
  departmentId: number | null;
  areaId: number | null;
}

export interface EditDraft {
  employeeId: string;
  assignments: string[];
  plans: CrewPlanEntry[];
}
