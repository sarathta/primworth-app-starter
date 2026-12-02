import { GlobalConstants } from '@/constants/globals.constant';

import { apiDelete, apiGet, apiPost, apiPut } from '@/services/api';

import type { MmsApiResponse } from '@/types/mms.types';

import type {

  BreakdownListResponse,

  CloseBreakdownRequest,

  SaveBreakdownRequest,

  UpdateBreakdownRequest,

} from '@/types/mmsBreakdown.types';



const base = GlobalConstants.API_ENDPOINT.MMS_BREAKDOWN;



export const mmsBreakdownService = {

  getBreakdowns() {

    return apiGet<BreakdownListResponse>(`${base}/GetBreakdowns`);

  },



  saveBreakdown(body: SaveBreakdownRequest) {

    return apiPost<MmsApiResponse>(`${base}/SaveBreakdown`, body);

  },



  updateBreakdown(id: number, body: UpdateBreakdownRequest) {

    return apiPut<MmsApiResponse>(`${base}/UpdateBreakdown/${id}`, body);

  },



  deleteBreakdown(id: number) {

    return apiDelete<MmsApiResponse>(`${base}/DeleteBreakdown/${id}`);

  },



  startBreakdown(id: number) {
    return apiPost<MmsApiResponse>(`${base}/StartBreakdown/${id}`, {});
  },

  closeBreakdown(id: number, body: CloseBreakdownRequest) {
    return apiPost<MmsApiResponse>(`${base}/CloseBreakdown/${id}`, body);
  },
};


