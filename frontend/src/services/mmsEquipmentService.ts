import { GlobalConstants } from '@/constants/globals.constant';
import { apiGet } from '@/services/api';
import type { MmsProjectEquipmentDetail, MmsProjectSubsystemDetail } from '@/types/mmsEquipment.types';

const base = GlobalConstants.API_ENDPOINT.MMS_EQUIPMENTS;

export const mmsEquipmentService = {
  getProjectEquipment(id: number, projectSubsystemId?: number | null) {
    return apiGet<MmsProjectEquipmentDetail>(`${base}/GetProjectEquipment/${id}`, {
      projectSubsystemId: projectSubsystemId ?? undefined,
    });
  },

  getProjectSubsystem(id: number) {
    return apiGet<MmsProjectSubsystemDetail>(`${base}/GetProjectSubsystem/${id}`);
  },
};
