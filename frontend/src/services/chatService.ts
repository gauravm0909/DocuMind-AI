import { apiRequest } from './apiClient';
import type {
  ChatRequest,
  ChatResponse,
  ConversationDetail,
  ConversationSummary,
} from '@/types';

export const chatService = {
  async sendMessage(payload: ChatRequest): Promise<ChatResponse> {
    return apiRequest<ChatResponse>('/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async listConversations(): Promise<ConversationSummary[]> {
    return apiRequest<ConversationSummary[]>('/conversations');
  },

  async getConversation(conversationId: string): Promise<ConversationDetail> {
    return apiRequest<ConversationDetail>(`/conversations/${conversationId}`);
  },

  async deleteConversation(conversationId: string): Promise<void> {
    return apiRequest<void>(`/conversations/${conversationId}`, {
      method: 'DELETE',
    });
  },

  async submitFeedback(messageId: string, rating: 'up' | 'down', comment?: string): Promise<void> {
    return apiRequest<void>(`/conversations/messages/${messageId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment: comment || null }),
    });
  },
};
