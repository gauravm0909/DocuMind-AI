import { apiFetchBytes, apiRequest } from './apiClient';
import type { DocumentItem, DocumentSearchResult } from '@/types';

export const documentService = {
  async listDocuments(query?: string, status?: string): Promise<DocumentItem[]> {
    const params = new URLSearchParams();
    if (query?.trim()) params.set('q', query.trim());
    if (status && status !== 'all') params.set('status', status);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<DocumentItem[]>(`/documents${suffix}`);
  },

  async getDocument(documentId: string): Promise<DocumentItem> {
    return apiRequest<DocumentItem>(`/documents/${documentId}`);
  },

  async uploadDocuments(files: File[]): Promise<DocumentItem[]> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return apiRequest<DocumentItem[]>('/documents/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async renameDocument(documentId: string, filename: string): Promise<DocumentItem> {
    return apiRequest<DocumentItem>(`/documents/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ filename }),
    });
  },

  async deleteDocument(documentId: string): Promise<void> {
    return apiRequest<void>(`/documents/${documentId}`, {
      method: 'DELETE',
    });
  },

  async searchDocuments(query: string, documentIds?: string[], topK = 8): Promise<DocumentSearchResult[]> {
    const params = new URLSearchParams({ q: query, top_k: String(topK) });
    if (documentIds && documentIds.length > 0) {
      params.set('document_ids', documentIds.join(','));
    }
    return apiRequest<DocumentSearchResult[]>(`/documents/search?${params.toString()}`);
  },

  async fetchDocumentPdfBytes(documentId: string): Promise<ArrayBuffer> {
    return apiFetchBytes(`/documents/${documentId}/file`);
  },
};
