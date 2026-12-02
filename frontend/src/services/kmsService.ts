import { GlobalConstants } from '@/constants/globals.constant';
import {
  apiDelete,
  apiGet,
  apiGetBlob,
  apiPost,
  apiPostFormData,
  apiPut,
} from '@/services/api';
import type {
  KmsApiResponse,
  KmsCreateDocumentRequest,
  KmsDocumentsByHierarchyResponse,
  KmsGeneralMastersResponse,
  KmsHierarchyDocumentCount,
  KmsHierarchyMastersResponse,
  KmsImportDocumentsRequest,
  KmsSaveGeneralMasterRequest,
  KmsSaveHierarchyMasterRequest,
} from '@/types/kms.types';

const masterdataUrl = GlobalConstants.API_ENDPOINT.MASTERDATA;
const documentUploadUrl = GlobalConstants.API_ENDPOINT.DOCUMENTSUPLOAD;
const documentViewUrl = GlobalConstants.API_ENDPOINT.DOCUMENTVIEW;
const backupUrl = GlobalConstants.API_ENDPOINT.BACKUP;

export const kmsService = {
  getHierarchyMasters() {
    return apiGet<KmsHierarchyMastersResponse>(`${masterdataUrl}/GetHierarchyMasters`);
  },

  getGeneralMasters() {
    return apiGet<KmsGeneralMastersResponse>(`${masterdataUrl}/GetGeneralMasters`);
  },

  createHierarchyMaster(payload: KmsSaveHierarchyMasterRequest) {
    return apiPost<KmsApiResponse>(`${masterdataUrl}/SaveHierarchyMaster`, payload);
  },

  updateHierarchyMaster(id: number, payload: KmsSaveHierarchyMasterRequest) {
    return apiPut<KmsApiResponse>(`${masterdataUrl}/UpdateHierarchyMaster/${id}`, payload);
  },

  deleteHierarchyMaster(tableKey: string, id: number) {
    return apiDelete<KmsApiResponse>(`${masterdataUrl}/DeleteHierarchyMaster/${id}`, { tableKey });
  },

  createGeneralMaster(payload: KmsSaveGeneralMasterRequest) {
    return apiPost<KmsApiResponse>(`${masterdataUrl}/SaveGeneralMaster`, payload);
  },

  updateGeneralMaster(id: number, payload: KmsSaveGeneralMasterRequest) {
    return apiPut<KmsApiResponse>(`${masterdataUrl}/UpdateGeneralMaster/${id}`, payload);
  },

  deleteGeneralMaster(tableKey: string, id: number) {
    return apiDelete<KmsApiResponse>(`${masterdataUrl}/DeleteGeneralMaster/${id}`, { tableKey });
  },

  importGeneralMasterFile(tableKey: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('tableKey', tableKey);
    return apiPostFormData<KmsApiResponse>(`${masterdataUrl}/ImportGeneralMasterFile`, formData);
  },

  importHierarchyMasters(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return apiPostFormData<KmsApiResponse>(`${masterdataUrl}/ImportHierarchyMasters`, formData);
  },

  createDocument(payload: KmsCreateDocumentRequest, file: File) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('documentData', JSON.stringify(payload));
    return apiPostFormData<KmsApiResponse>(`${documentUploadUrl}/CreateDocument`, formData);
  },

  getHierarchyDocumentsCount() {
    return apiGet<KmsHierarchyDocumentCount[]>(`${documentViewUrl}/GetHierarchyDocumentsCount`);
  },

  getDocumentsByHierarchy(id?: number | null, type?: string | null) {
    return apiGet<KmsDocumentsByHierarchyResponse>(`${documentViewUrl}/GetDocumentsByHierarchy`, {
      id: id != null ? String(id) : '0',
      type: type?.trim() ? type : 'ALL',
    });
  },

  getDocument(documentId: number, cacheKey?: string | null) {
    return apiGetBlob(`${documentViewUrl}/GetDocument/${documentId}`, {
      _cb: `${cacheKey?.trim() || 'doc'}-${Date.now()}`,
    });
  },

  updateDocument(documentId: number, formData: FormData) {
    return apiPut<KmsApiResponse>(`${documentViewUrl}/UpdateDocument/${documentId}`, formData);
  },

  deleteDocument(documentId: number) {
    return apiDelete<KmsApiResponse>(`${documentViewUrl}/DeleteDocument/${documentId}`);
  },

  importDocuments(payload: KmsImportDocumentsRequest) {
    return apiPost<KmsApiResponse>(`${documentViewUrl}/ImportDocuments`, payload);
  },

  downloadDbBackup() {
    return apiGetBlob(`${backupUrl}/DownloadDbBackup`);
  },

  restoreDbBackup(file: File) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return apiPostFormData<{ success?: boolean; message?: string; error?: string }>(
      `${backupUrl}/RestoreDbBackup`,
      formData,
    );
  },
};
