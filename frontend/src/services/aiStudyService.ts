import { apiRequest } from './apiClient';
import type {
  FlashcardResponse,
  LLMProvider,
  McqResponse,
  StudyMaterialResponse,
  StudyMaterialType,
  SummaryMode,
  SummaryResponse,
} from '@/types';

export const aiStudyService = {
  async summarize(payload: {
    document_ids: string[];
    mode: SummaryMode;
    chapter_or_topic?: string;
    llm_provider?: LLMProvider;
  }): Promise<SummaryResponse> {
    return apiRequest<SummaryResponse>('/ai/summarize', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async generateMcq(payload: {
    document_ids: string[];
    count: number;
    topic?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
    llm_provider?: LLMProvider;
  }): Promise<McqResponse> {
    return apiRequest<McqResponse>('/ai/generate-mcq', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async generateFlashcards(payload: {
    document_ids: string[];
    count: number;
    topic?: string;
    llm_provider?: LLMProvider;
  }): Promise<FlashcardResponse> {
    return apiRequest<FlashcardResponse>('/ai/generate-flashcards', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async generateStudyMaterials(payload: {
    document_ids: string[];
    material_type: StudyMaterialType;
    topic?: string;
    count?: number;
    llm_provider?: LLMProvider;
  }): Promise<StudyMaterialResponse> {
    return apiRequest<StudyMaterialResponse>('/ai/study-materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
