import { GlobalConstants } from '@/constants/globals.constant';
import { apiDeleteWithBody, apiGet, apiPost, apiPostFormData, apiPut } from '@/services/api';
import type {
  ApiEmployeeRow,
  ApiMasterNode,
  CrewPlanFilterParams,
  CrewPlanResponse,
  DashboardEmployeeDetailsResponse,
  DashboardFilterParams,
  DashboardSummaryResponse,
  DeleteCrewPlanPayload,
  EmployeeBulkPayload,
  EmployeeBulkResponse,
  EmployeeCrudPayload,
  MasterBulkPayload,
  MasterBulkResponse,
  MasterCrudPayload,
  UpdateCrewPlanPayload,
} from '@/types/crewPlanner.types';

const baseUrl = GlobalConstants.API_ENDPOINT.CREW_CREW_PLANNER;
const dashboardUrl = GlobalConstants.API_ENDPOINT.CREW_DASHBOARD;
const masterdataUrl = GlobalConstants.API_ENDPOINT.CREW_MASTERDATA;

function buildDashboardParams(filters: DashboardFilterParams): Record<string, string> {
  const params: Record<string, string> = {};

  if (filters.fromDate) {
    params.fromDate = filters.fromDate;
  }
  if (filters.toDate) {
    params.toDate = filters.toDate;
  }
  if (filters.departmentId != null) {
    params.departmentId = String(filters.departmentId);
  }
  if (filters.areaId != null) {
    params.areaId = String(filters.areaId);
  }
  if (filters.shiftId != null) {
    params.shiftId = String(filters.shiftId);
  }
  if (filters.statusId != null) {
    params.statusId = String(filters.statusId);
  }
  if (filters.employeeId) {
    params.employeeId = filters.employeeId;
  }
  if (filters.detailType) {
    params.detailType = filters.detailType;
  }
  if (filters.statusCode) {
    params.statusCode = filters.statusCode;
  }

  return params;
}

export const crewPlannerService = {
  getCrewPlan(filters: CrewPlanFilterParams = {}) {
    const query: Record<string, string | number> = {};
    if (filters.year != null) {
      query.year = filters.year;
    }
    if (filters.month != null) {
      query.month = filters.month;
    }

    return apiGet<CrewPlanResponse>(`${baseUrl}/GetCrewPlan`, query);
  },

  updateCrewPlan(payload: UpdateCrewPlanPayload) {
    return apiPut<unknown>(`${baseUrl}/UpdateCrewPlan`, payload);
  },

  deleteCrewPlan(payload: DeleteCrewPlanPayload) {
    return apiDeleteWithBody<unknown>(`${baseUrl}/DeleteCrewPlan`, payload);
  },

  bulkUploadCrewPlan(file: File, year: number, month: number) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('year', String(year));
    formData.append('month', String(month));

    return apiPostFormData<unknown>(`${baseUrl}/CrewPlanBulkUpload`, formData);
  },

  getDashboardSummary(filters: DashboardFilterParams = {}) {
    return apiGet<DashboardSummaryResponse>(
      `${dashboardUrl}/GetDashboardSummary`,
      buildDashboardParams(filters),
    );
  },

  getDashboardEmployeeDetails(filters: DashboardFilterParams = {}) {
    return apiGet<DashboardEmployeeDetailsResponse | DashboardEmployeeDetailsResponse[]>(
      `${dashboardUrl}/GetDashboardEmployeeDetails`,
      buildDashboardParams(filters),
    );
  },

  getMasterTree() {
    return apiGet<
      ApiMasterNode[] | { data?: ApiMasterNode[]; result?: ApiMasterNode[]; items?: ApiMasterNode[] }
    >(`${masterdataUrl}/GetMasterData`);
  },

  createMasterItem(payload: MasterCrudPayload) {
    return apiPost<unknown>(`${masterdataUrl}/AddMasterData`, payload);
  },

  createMasterItems(payload: MasterBulkPayload) {
    return apiPost<MasterBulkResponse>(`${masterdataUrl}/AddMasterDataBulk`, payload);
  },

  updateMasterItem(payload: MasterCrudPayload) {
    return apiPut<unknown>(`${masterdataUrl}/UpdateMasterData`, payload);
  },

  deleteMasterItem(payload: MasterCrudPayload) {
    return apiDeleteWithBody<unknown>(`${masterdataUrl}/DeleteMasterData`, payload);
  },

  getEmployees() {
    return apiGet<ApiEmployeeRow[]>(`${masterdataUrl}/GetEmployeeList`);
  },

  createEmployee(payload: EmployeeCrudPayload) {
    return apiPost<unknown>(`${masterdataUrl}/AddEmployeeMaster`, payload);
  },

  createEmployees(payload: EmployeeBulkPayload) {
    return apiPost<EmployeeBulkResponse>(`${masterdataUrl}/AddEmployeeMasterBulk`, payload);
  },

  updateEmployee(payload: EmployeeCrudPayload) {
    return apiPut<unknown>(`${masterdataUrl}/UpdateEmployeeMaster`, payload);
  },

  deleteEmployee(payload: EmployeeCrudPayload) {
    return apiDeleteWithBody<unknown>(`${masterdataUrl}/DeleteEmployeeMaster`, payload);
  },

  deleteEmployees(employeeIds: string[]) {
    return apiDeleteWithBody<unknown>(`${masterdataUrl}/DeleteEmployeeMasterBulk`, { employeeIds });
  },
};
