import { GlobalConstants } from '@/constants/globals.constant';
import { apiDelete, apiGet, apiPost } from '@/services/api';
import type { MmsApiResponse } from '@/types/mms.types';
import type {
  MasterPartListResponse,
  PartRequestByParentListResponse,
  PartRequestSource,
  SavePartRequestPayload,
} from '@/types/mmsPartRequest.types';

const base = GlobalConstants.API_ENDPOINT.MMS_PART_REQUEST;

export const mmsPartRequestService = {
  getMasterParts() {
    return apiGet<MasterPartListResponse>(`${base}/GetMasterParts`);
  },

  getPartRequestsByParent(
    requestFrom: PartRequestSource,
    parentId: number,
    projectSubsystemId?: number,
    includeClosed = false,
  ) {
    return apiGet<PartRequestByParentListResponse>(`${base}/GetPartRequestsByParent`, {
      requestFrom,
      parentId,
      ...(projectSubsystemId && projectSubsystemId > 0 ? { projectSubsystemId } : {}),
      ...(includeClosed ? { includeClosed: true } : {}),
    });
  },

  savePartRequest(body: SavePartRequestPayload) {
    return apiPost<MmsApiResponse>(`${base}/SavePartRequest`, body);
  },

  deletePartRequestItem(itemId: number) {
    return apiDelete<MmsApiResponse>(`${base}/DeletePartRequestItem/${itemId}`);
  },
};
