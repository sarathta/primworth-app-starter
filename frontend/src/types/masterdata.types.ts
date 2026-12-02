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
