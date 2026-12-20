export type NodeType = 'file' | 'folder';

export interface DriveNode {
  id: string;
  name: string;
  type: NodeType;
  children?: DriveNode[];
}

export interface ApiConfig {
  apiUrl: string;
  token: string;
}

export type ThemeMode = 'light' | 'dark';

export type ViewMode = 'reading' | 'wysiwyg' | 'source';

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

export interface LocalDraft {
  fileId: string;
  name: string;
  content: string;
  baseContent: string;
  updatedAt: number;
}

export interface ActiveNote {
  id: string;
  name: string;
  content: string;
  savedContent: string;
  isWelcome?: boolean;
}

export interface OutlineHeading {
  id: string;
  text: string;
  level: number;
  line: number;
}

export interface TextStats {
  words: number;
  chars: number;
  lines: number;
  readMinutes: number;
}

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
}

export interface CreateModalState {
  open: boolean;
  type: NodeType;
  parentId?: string;
  parentName?: string;
}

export interface DeleteModalState {
  open: boolean;
  node: DriveNode | null;
}

export interface RenameModalState {
  open: boolean;
  node: DriveNode | null;
}

export interface GasResponse<T = unknown> {
  success: boolean;
  data?: T;
  id?: string;
  name?: string;
  error?: string;
}

export interface ReadNoteData {
  id: string;
  name: string;
  content: string;
}

export interface UploadAssetResponse {
  success: boolean;
  id?: string;
  name?: string;
  type?: 'image' | 'video';
  url?: string;
  error?: string;
}

export interface UploadedAsset {
  id: string;
  name: string;
  type: 'image' | 'video';
  url: string;
}
