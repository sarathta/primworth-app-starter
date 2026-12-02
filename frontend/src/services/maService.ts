import { GlobalConstants } from '@/constants/globals.constant';
import { ApiError, apiDelete, apiGet, apiGetText, apiPost } from '@/services/api';
import type {
  ChatbotEquipmentDetail,
  ChatbotEquipmentListResponse,
  EquipmentTreeDetail,
  SaveEquipmentTreeRequest,
} from '@/types/ma.types';
import { cacheEquipmentDefinition, parseEquipmentListResponse, readEquipmentDefinition } from '@/utils/ma/equipmentListParse';

const repositoryUrl = GlobalConstants.API_ENDPOINT.MA_REPOSITORY;
const chatbotUrl = GlobalConstants.API_ENDPOINT.MA_CHATBOT;

let equipmentListRequest: Promise<ReturnType<typeof parseEquipmentListResponse>> | null = null;
const equipmentDetailRequests = new Map<string, Promise<EquipmentTreeDetail>>();

function rememberEquipment(detail: EquipmentTreeDetail) {
  cacheEquipmentDefinition(detail.equipmentId, detail.definition);
  return detail;
}

export const maService = {
  async getEquipmentList() {
    if (!equipmentListRequest) {
      equipmentListRequest = apiGetText(`${repositoryUrl}/GetEquipmentList`)
        .then(parseEquipmentListResponse)
        .finally(() => {
          equipmentListRequest = null;
        });
    }
    return equipmentListRequest;
  },

  readEquipmentDefinition,

  getEquipment(equipmentId: string) {
    const id = equipmentId.trim();
    const pending = equipmentDetailRequests.get(id);
    if (pending) {
      return pending;
    }

    const request = apiGet<EquipmentTreeDetail>(`${repositoryUrl}/GetEquipment`, { equipmentId: id })
      .then(rememberEquipment)
      .finally(() => {
        equipmentDetailRequests.delete(id);
      });
    equipmentDetailRequests.set(id, request);
    return request;
  },

  saveEquipment(payload: SaveEquipmentTreeRequest) {
    return apiPost<EquipmentTreeDetail>(`${repositoryUrl}/SaveEquipment`, payload).then(rememberEquipment);
  },

  deleteEquipment(equipmentId: string) {
    return apiDelete<{ message: string }>(`${repositoryUrl}/DeleteEquipment`, { equipmentId });
  },

  async getChatbotEquipmentList() {
    try {
      return await apiGet<ChatbotEquipmentListResponse>(`${chatbotUrl}/GetEquipmentList`);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) {
        throw error;
      }
      const response = await maService.getEquipmentList();
      return {
        items: (response?.items ?? []).map((item) => ({
          equipmentId: item.equipmentId,
          equipmentName: item.equipmentName,
          revision: item.revision,
          updatedAt: item.updatedAt,
          nodeCount: item.nodeCount,
        })),
      };
    }
  },

  async getChatbotEquipment(equipmentId: string) {
    try {
      return await apiGet<ChatbotEquipmentDetail>(`${chatbotUrl}/GetEquipment`, { equipmentId });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) {
        throw error;
      }
      const detail = await maService.getEquipment(equipmentId);
      return {
        equipmentId: detail.equipmentId,
        equipmentName: detail.equipmentName,
        revision: detail.revision,
        updatedAt: detail.updatedAt,
        definition: detail.definition,
      };
    }
  },
};
