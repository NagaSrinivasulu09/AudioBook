export interface User {
  id: string;
  full_name: string;
  email: string;
  is_verified: boolean;
  created_at: string;
}

export type DocumentStatus =
  | "uploaded"
  | "extracting"
  | "synthesizing"
  | "processing_audio"
  | "ready"
  | "failed";

export interface ListeningProgress {
  position_seconds: number;
  playback_rate: number;
  completed: boolean;
  last_listened_at: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number | null;
  word_count: number | null;
  duration_seconds: number | null;
  ocr_used: boolean;
  tts_provider: string;
  tts_voice: string;
  status: DocumentStatus;
  progress_percent: number;
  audio_available?: boolean;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  listening_progress: ListeningProgress | null;
}

export interface DocumentDetail extends DocumentSummary {
  extracted_text: string | null;
}

export interface VoiceOption {
  id: string;
  name: string;
  locale: string;
  gender: string;
  provider: string;
}

export interface MessageResponse {
  message: string;
  dev_token?: string | null;
}
