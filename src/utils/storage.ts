import type { ApiConfig, LocalDraft, ThemeMode, ViewMode } from '../types';

const KEYS = {
  apiConfig: 'papernote_api_config',
  theme: 'papernote_theme',
  sidebarOpen: 'papernote_sidebar_open',
  outlineOpen: 'papernote_outline_open',
  viewMode: 'papernote_view_mode',
  drafts: 'papernote_local_drafts',
} as const;

export function loadApiConfig(): ApiConfig | null {
  try {
    const raw = localStorage.getItem(KEYS.apiConfig);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApiConfig>;
    if (typeof parsed.apiUrl === 'string' && parsed.apiUrl.trim()) {
      return {
        apiUrl: parsed.apiUrl.trim(),
        token: typeof parsed.token === 'string' ? parsed.token : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveApiConfig(config: ApiConfig): void {
  try {
    localStorage.setItem(
      KEYS.apiConfig,
      JSON.stringify({
        apiUrl: config.apiUrl.trim(),
        token: config.token,
      })
    );
  } catch {
    // ignore quota errors
  }
}

export function clearApiConfig(): void {
  try {
    localStorage.removeItem(KEYS.apiConfig);
  } catch {
    // ignore
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(KEYS.theme);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function loadViewMode(): ViewMode {
  try {
    const raw = localStorage.getItem(KEYS.viewMode);
    if (raw === 'source' || raw === 'wysiwyg' || raw === 'reading') {
      return raw;
    }
    return 'reading';
  } catch {
    return 'reading';
  }
}

export function saveViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(KEYS.viewMode, mode);
  } catch {
    // ignore
  }
}

export function loadSidebarOpen(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.sidebarOpen);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveSidebarOpen(open: boolean): void {
  try {
    localStorage.setItem(KEYS.sidebarOpen, String(open));
  } catch {
    // ignore
  }
}

export function loadOutlineOpen(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.outlineOpen);
    return raw === null ? false : raw === 'true';
  } catch {
    return false;
  }
}

export function saveOutlineOpen(open: boolean): void {
  try {
    localStorage.setItem(KEYS.outlineOpen, String(open));
  } catch {
    // ignore
  }
}

function readDraftMap(): Record<string, LocalDraft> {
  try {
    const raw = localStorage.getItem(KEYS.drafts);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalDraft>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeDraftMap(map: Record<string, LocalDraft>): void {
  try {
    localStorage.setItem(KEYS.drafts, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getDraft(fileId: string): LocalDraft | null {
  const map = readDraftMap();
  return map[fileId] || null;
}

export function saveDraft(draft: LocalDraft): void {
  const map = readDraftMap();
  map[draft.fileId] = draft;
  writeDraftMap(map);
}

export function removeDraft(fileId: string): void {
  const map = readDraftMap();
  if (fileId in map) {
    delete map[fileId];
    writeDraftMap(map);
  }
}

export function listDraftIds(): Set<string> {
  return new Set(Object.keys(readDraftMap()));
}
