import { GlobalConstants } from '@/constants/globals.constant';
import { apiPost } from '@/services/api';
import type { LoginRequest, LoginResponse } from '@/types/auth.types';

export const authService = {
  login(email: string, password: string): Promise<LoginResponse> {
    const payload: LoginRequest = { email, password };
    return apiPost<LoginResponse>(GlobalConstants.API_ENDPOINT.COMMON.LOGIN, payload);
  },
};
