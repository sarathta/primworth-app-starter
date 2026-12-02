import { GlobalConstants } from '@/constants/globals.constant';
import { apiDelete, apiGet, apiPost, apiPostFormData, apiPut } from '@/services/api';
import type {
  MmsApiResponse,
  MmsGlobalMastersResponse,
  MmsHierarchyMastersResponse,
  MmsProjectMastersResponse,
  MmsSaveGlobalMasterRequest,
  MmsSaveHierarchyMasterRequest,
  MmsSaveProjectMasterRequest,
} from '@/types/mms.types';

const base = GlobalConstants.API_ENDPOINT.MMS_MASTERDATA;

export const mmsMasterdataService = {
  getHierarchyMasters() {
    return apiGet<MmsHierarchyMastersResponse>(`${base}/GetHierarchyMasters`);
  },

  getGlobalMasters() {
    return apiGet<MmsGlobalMastersResponse>(`${base}/GetGlobalMasters`);
  },

  getProjectMasters() {
    return apiGet<MmsProjectMastersResponse>(`${base}/GetProjectMasters`);
  },

  saveHierarchyMaster(body: MmsSaveHierarchyMasterRequest) {
    return apiPost<MmsApiResponse>(`${base}/SaveHierarchyMaster`, body);
  },

  updateHierarchyMaster(id: number, body: MmsSaveHierarchyMasterRequest) {
    return apiPut<MmsApiResponse>(`${base}/UpdateHierarchyMaster/${id}`, body);
  },

  deleteHierarchyMaster(tableKey: string, id: number) {
    return apiDelete<MmsApiResponse>(`${base}/DeleteHierarchyMaster/${id}`, { tableKey });
  },

  saveGlobalMaster(body: MmsSaveGlobalMasterRequest) {
    return apiPost<MmsApiResponse>(`${base}/SaveGlobalMaster`, body);
  },

  updateGlobalMaster(id: number, body: MmsSaveGlobalMasterRequest) {
    return apiPut<MmsApiResponse>(`${base}/UpdateGlobalMaster/${id}`, body);
  },

  deleteGlobalMaster(tableKey: string, id: number) {
    return apiDelete<MmsApiResponse>(`${base}/DeleteGlobalMaster/${id}`, { tableKey });
  },

  saveProjectMaster(body: MmsSaveProjectMasterRequest) {
    return apiPost<MmsApiResponse>(`${base}/SaveProjectMaster`, body);
  },

  updateProjectMaster(id: number, body: MmsSaveProjectMasterRequest) {
    return apiPut<MmsApiResponse>(`${base}/UpdateProjectMaster/${id}`, body);
  },

  deleteProjectMaster(tableKey: string, id: number) {
    return apiDelete<MmsApiResponse>(`${base}/DeleteProjectMaster/${id}`, { tableKey });
  },

  importHierarchyTypes(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return apiPostFormData<MmsApiResponse>(`${base}/ImportHierarchyTypes`, formData);
  },

  importGeneralMaster(tableKey: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('tableKey', tableKey);
    return apiPostFormData<MmsApiResponse>(`${base}/ImportGeneralMaster`, formData);
  },

  importConfigurationMasters(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return apiPostFormData<MmsApiResponse>(`${base}/ImportConfigurationMasters`, formData);
  },
};
