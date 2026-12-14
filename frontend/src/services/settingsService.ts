import { apiRequest } from './apiClient';
import type { DashboardStats, UserSettings } from '@/types';

export const settingsService = {
  async getDashboardStats(): Promise<DashboardStats> {
    return apiRequest<DashboardStats>('/dashboard/stats');
  },

  async getSettings(): Promise<UserSettings> {
    return apiRequest<UserSettings>('/settings');
  },

  async updateSettings(payload: Partial<UserSettings>): Promise<UserSettings> {
    return apiRequest<UserSettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
