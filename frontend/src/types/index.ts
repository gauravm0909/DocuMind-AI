export type ThemeMode = 'light' | 'dark';

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type LLMProvider = 'gemini' | 'claude' | 'mock';
export type SummaryMode = 'short' | 'detailed' | 'chapter_wise' | 'important_points';
export type StudyMaterialType =
  | 'short_answer'
  | 'long_answer'
  | 'key_definitions'
  | 'important_notes'
  | 'simple_explanation';

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ProcessingJob {
  id: string;
  status: DocumentStatus;
  stage: string;
  progress_pct: number;
  ocr_pages_count: number;
  chunks_created: number;
  error_detail: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface DocumentItem {
  id: string;
  filename: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number;
  status: DocumentStatus;
  error_message: string | null;
  pdf_metadata: Record<string, string | number | null>;
  created_at: string;
  updated_at: string;
  latest_job?: ProcessingJob | null;
}

export interface DocumentSearchResult {
  document_id: string;
  document_name: string;
  page_number: number;
  chunk_index: number;
  excerpt: string;
  relevance_score: number;
}

export interface Citation {
  id?: string;
  document_id: string;
  document_name: string;
  page_number: number;
  chunk_index: number;
  excerpt: string;
  relevance_score: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  provider_used?: string | null;
  model_used?: string | null;
  is_grounded: boolean;
  citations: Citation[];
  suggested_questions: string[];
  user_feedback?: 'up' | 'down' | null;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: 'qa' | 'study';
  document_ids: string[];
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  mode: 'qa' | 'study';
  document_ids: string[];
  messages: ChatMessage[];
  created_at: string;
  updated_at: string;
}

export interface ChatRequest {
  message: string;
  conversation_id?: string | null;
  document_ids: string[];
  top_k?: number;
  llm_provider?: LLMProvider;
  regenerate_from_message_id?: string | null;
}

export interface ChatResponse {
  conversation_id: string;
  user_message: ChatMessage;
  assistant_message: ChatMessage;
}

export interface SummarySection {
  title: string;
  content: string;
  citations: Citation[];
}

export interface SummaryResponse {
  mode: SummaryMode;
  document_names: string[];
  overview: string;
  sections: SummarySection[];
  source_grounded_points: string[];
  ai_enriched_takeaways: string[];
  citations: Citation[];
  provider_used: string;
}

export interface McqItem {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  source_supported_explanation: string;
  ai_enriched_note: string;
  citation: Citation;
}

export interface McqResponse {
  topic: string | null;
  questions: McqItem[];
  provider_used: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint: string | null;
  source_grounded: boolean;
  ai_enriched_tip: string | null;
  citation: Citation;
}

export interface FlashcardResponse {
  topic: string | null;
  flashcards: FlashcardItem[];
  provider_used: string;
}

export interface StudyMaterialEntry {
  title: string;
  answer_or_notes: string;
  source_grounded_facts: string[];
  ai_enriched_elaboration: string | null;
  citations: Citation[];
}

export interface StudyMaterialResponse {
  material_type: StudyMaterialType;
  topic: string | null;
  items: StudyMaterialEntry[];
  provider_used: string;
}

export interface ActivityPoint {
  date: string;
  uploads: number;
  messages: number;
}

export interface DashboardStats {
  total_documents: number;
  ready_documents: number;
  processing_documents: number;
  failed_documents: number;
  total_pages_indexed: number;
  total_conversations: number;
  total_messages: number;
  recent_documents: DocumentItem[];
  recent_conversations: ConversationSummary[];
  activity_series: ActivityPoint[];
}

export interface UserSettings {
  llm_provider: LLMProvider;
  llm_model: string;
  top_k: number;
  min_relevance_score: number;
  chunk_size: number;
  chunk_overlap: number;
  ocr_enabled: boolean;
  theme: ThemeMode;
}
