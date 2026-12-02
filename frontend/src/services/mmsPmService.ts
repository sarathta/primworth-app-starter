import { GlobalConstants } from '@/constants/globals.constant';
import { apiDelete, apiGet, apiPost, apiPut } from '@/services/api';
import type { MmsApiResponse } from '@/types/mms.types';
import type {
  PmEngineerListResponse,
  PmEquipmentSubsystemGroupResponse,
  PmScheduleDeleteImpact,
  PmScheduleDetail,
  PmScheduleListResponse,
  SavePmScheduleItemsRequest,
  SavePmScheduleRequest,
  UpdatePmScheduleRequest,
} from '@/types/mmsPm.types';
import type {
  PmAssignedScheduleListResponse,
  PmScheduleExecutionHistoryResponse,
  StartAssignedPmExecutionRequest,
} from '@/types/mmsPmExecution.types';
import { currentEngineerId, PM_EXECUTION_HISTORY_TAKE } from '@/types/mmsPmExecution.types';
import type {
  ClosePmExecutionRequest,
  PmExecutionChecklistResponse,
  PmInProgressExecutionListResponse,
} from '@/types/mmsPmChecklist.types';

const base = GlobalConstants.API_ENDPOINT.MMS_PM;

export const mmsPmService = {
  getSchedules() {
    return apiGet<PmScheduleListResponse>(`${base}/GetSchedules`);
  },

  getSchedule(id: number) {
    return apiGet<PmScheduleDetail>(`${base}/GetSchedule/${id}`);
  },

  getEngineers() {
    return apiGet<PmEngineerListResponse>(`${base}/GetEngineers`);
  },

  getEquipmentSubsystems(equipmentId: number) {
    return apiGet<PmEquipmentSubsystemGroupResponse>(`${base}/GetEquipmentSubsystems/${equipmentId}`);
  },

  getAssignedSchedules(employeeId: string = currentEngineerId()) {
    return apiGet<PmAssignedScheduleListResponse>(`${base}/GetAssignedSchedules/${encodeURIComponent(employeeId)}`);
  },

  getScheduleExecutionHistory(
    scheduleId: number,
    employeeId: string = currentEngineerId(),
    take: number = PM_EXECUTION_HISTORY_TAKE,
  ) {
    return apiGet<PmScheduleExecutionHistoryResponse>(
      `${base}/GetScheduleExecutionHistory/${scheduleId}/${encodeURIComponent(employeeId)}`,
      { take },
    );
  },

  startAssignedExecution(scheduleId: number, body: StartAssignedPmExecutionRequest = { employeeId: currentEngineerId() }) {
    return apiPost<MmsApiResponse>(`${base}/StartAssignedExecution/${scheduleId}`, body);
  },

  startAssignedItem(itemId: number, body: StartAssignedPmExecutionRequest = { employeeId: currentEngineerId() }) {
    return apiPost<MmsApiResponse>(`${base}/StartAssignedItem/${itemId}`, body);
  },

  saveSchedule(body: SavePmScheduleRequest) {
    return apiPost<MmsApiResponse>(`${base}/SaveSchedule`, body);
  },

  updateSchedule(id: number, body: UpdatePmScheduleRequest) {
    return apiPut<MmsApiResponse>(`${base}/UpdateSchedule/${id}`, body);
  },

  saveScheduleItems(id: number, body: SavePmScheduleItemsRequest) {
    return apiPut<MmsApiResponse>(`${base}/SaveScheduleItems/${id}`, body);
  },

  deleteSchedule(id: number) {
    return apiDelete<MmsApiResponse>(`${base}/DeleteSchedule/${id}`);
  },

  getScheduleDeleteImpact(id: number) {
    return apiGet<PmScheduleDeleteImpact>(`${base}/GetScheduleDeleteImpact/${id}`);
  },

  getInProgressExecutions(employeeId: string = currentEngineerId()) {
    return apiGet<PmInProgressExecutionListResponse>(
      `${base}/GetInProgressExecutions/${encodeURIComponent(employeeId)}`,
    );
  },

  getExecutionChecklist(executionId: number, employeeId: string = currentEngineerId()) {
    return apiGet<PmExecutionChecklistResponse>(
      `${base}/GetExecutionChecklist/${executionId}/${encodeURIComponent(employeeId)}`,
    );
  },

  closeExecution(executionId: number, body: ClosePmExecutionRequest) {
    return apiPost<MmsApiResponse>(`${base}/CloseExecution/${executionId}`, body);
  },
};
