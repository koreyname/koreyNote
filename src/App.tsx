import {
  AlertCircle,
  BookOpen,
  Check,
  Code2,
  FileDown,
  FilePlus,
  FileText,
  History,
  ImagePlus,
  ListTree,
  Loader2,
  Menu,
  Moon,
  PanelLeftOpen,
  PenLine,
  Save,
  Sun,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  ConfirmDeleteModal,
  CreateItemModal,
  RenameModal,
  SettingsModal,
} from './components/Modals';
import { OutlinePanel } from './components/OutlinePanel';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { WELCOME_MARKDOWN, WELCOME_NOTE_ID, WELCOME_NOTE_NAME } from './constants/welcome';
import { WysiwygEditor, type WysiwygEditorHandle } from './editor/WysiwygEditor';
import {
  createNoteFile,
  createProjectFolder,
  deleteDriveNode,
  listDriveTree,
  MAX_ASSET_BYTES,
  readNote,
  renameDriveNode,
  saveExistingNote,
  uploadAssetFile,
} from './services/gasApi';
import type {
  ActiveNote,
  ApiConfig,
  CreateModalState,
  DeleteModalState,
  DriveNode,
  LocalDraft,
  OutlineHeading,
  RenameModalState,
  SaveState,
  ThemeMode,
  ToastItem,
  ToastKind,
  UploadedAsset,
  ViewMode,
} from './types';
import { exportNoteToPdf } from './utils/exportPdf';
import {
  collectSubtreeIds,
  computeTextStats,
  ensureMdExtension,
  extractHeadings,
  findNodeById,
  findNodePath,
  findParentFolderId,
  formatRelativeTime,
  renameNodeInTree,
  stripMdExtension,
} from './utils/markdown';
import {
  clearApiConfig,
  getDraft,
  listDraftIds,
  loadApiConfig,
  loadOutlineOpen,
  loadSidebarOpen,
  loadTheme,
  removeDraft,
  saveApiConfig,
  saveDraft,
  saveOutlineOpen,
  saveSidebarOpen,
  saveTheme,
} from './utils/storage';

const WELCOME_NOTE: ActiveNote = {
  id: WELCOME_NOTE_ID,
  name: WELCOME_NOTE_NAME,
  content: WELCOME_MARKDOWN,
  savedContent: WELCOME_MARKDOWN,
  isWelcome: true,
};

function isSupportedMediaFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp' || mime === 'video/mp4') {
    return true;
  }
  const lowerName = (file.name || '').toLowerCase();
  return /\.(png|jpe?g|webp|mp4)$/.test(lowerName);
}

function formatExportDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function App() {
  // Preferences & Config
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [apiConfig, setApiConfig] = useState<ApiConfig | null>(() => loadApiConfig());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? false : loadSidebarOpen()
  );
  const [outlineOpen, setOutlineOpen] = useState<boolean>(() => loadOutlineOpen());
  const [viewMode, setViewMode] = useState<ViewMode>('reading');

  // Tree & navigation
  const [tree, setTree] = useState<DriveNode | null>(null);
  const [treeLoading, setTreeLoading] = useState<boolean>(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [draftIds, setDraftIds] = useState<Set<string>>(() => listDraftIds());

  // Active document
  const [activeNote, setActiveNote] = useState<ActiveNote | null>(WELCOME_NOTE);
  const [editorSessionKey, setEditorSessionKey] = useState<string>(`welcome-0`);
  const sessionCounterRef = useRef<number>(1);
  const [noteLoading, setNoteLoading] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [pendingDraft, setPendingDraft] = useState<LocalDraft | null>(null);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState<boolean>(false);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState<boolean>(() => !loadApiConfig());
  const [settingsConnecting, setSettingsConnecting] = useState<boolean>(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [createModal, setCreateModal] = useState<CreateModalState>({
    open: false,
    type: 'file',
  });
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({
    open: false,
    node: null,
  });
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);
  const [renameModal, setRenameModal] = useState<RenameModalState>({
    open: false,
    node: null,
  });
  const [renameSubmitting, setRenameSubmitting] = useState<boolean>(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Refs
  const wysiwygRef = useRef<WysiwygEditorHandle | null>(null);
  const sourceRef = useRef<HTMLTextAreaElement | null>(null);
  const sourceFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPrintTitleRef = useRef<{ title: string; breadcrumb?: string; date: string } | null>(
    null
  );
  const [printDate, setPrintDate] = useState<string>(() => formatExportDate());
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  const bumpSessionKey = useCallback((noteId: string) => {
    const next = `${noteId}-${sessionCounterRef.current++}`;
    setEditorSessionKey(next);
  }, []);

  const pushToast = useCallback((kind: ToastKind, message: string, duration = 3600) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Sync theme class with <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      saveSidebarOpen(sidebarOpen);
    }
  }, [sidebarOpen]);
  useEffect(() => saveOutlineOpen(outlineOpen), [outlineOpen]);

  // Derived data
  const isDirty = useMemo(
    () => Boolean(activeNote && activeNote.content !== activeNote.savedContent),
    [activeNote]
  );

  const headings = useMemo(
    () => (activeNote ? extractHeadings(activeNote.content) : []),
    [activeNote]
  );

  const textStats = useMemo(
    () => (activeNote ? computeTextStats(activeNote.content) : null),
    [activeNote]
  );

  const breadcrumbPath = useMemo(() => {
    if (!activeNote || activeNote.isWelcome || !tree) return '';
    const segments = findNodePath(tree, activeNote.id);
    if (segments.length <= 1) return '';
    return segments.slice(0, -1).join(' / ');
  }, [activeNote, tree]);

  // Update save state when dirty changes (don't overwrite 'saving' or 'error')
  useEffect(() => {
    if (!activeNote) {
      setSaveState('saved');
      return;
    }
    setSaveState((prev) => {
      if (prev === 'saving') return prev;
      if (isDirty) return prev === 'error' ? 'error' : 'dirty';
      return 'saved';
    });
  }, [isDirty, activeNote]);

  // Debounced local draft cache for real notes
  useEffect(() => {
    if (!activeNote || activeNote.isWelcome) return;
    const timer = window.setTimeout(() => {
      if (activeNote.content !== activeNote.savedContent) {
        saveDraft({
          fileId: activeNote.id,
          name: activeNote.name,
          content: activeNote.content,
          baseContent: activeNote.savedContent,
          updatedAt: Date.now(),
        });
        setDraftIds(listDraftIds());
      } else {
        removeDraft(activeNote.id);
        setDraftIds(listDraftIds());
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [activeNote]);

  // Warn on tab close if unsaved real note exists
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeNote && !activeNote.isWelcome && isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [activeNote, isDirty]);

  // Fetch directory tree
  const fetchTree = useCallback(
    async (config: ApiConfig, opts?: { silent?: boolean }): Promise<DriveNode | null> => {
      setTreeLoading(true);
      try {
        const root = await listDriveTree(config);
        setTree(root);
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(root.id);
          return next;
        });
        if (!opts?.silent) {
          pushToast('success', '目录已刷新');
        }
        return root;
      } catch (err) {
        const message = err instanceof Error ? err.message : '获取目录失败';
        if (!opts?.silent) {
          pushToast('error', message, 5000);
        }
        throw err;
      } finally {
        setTreeLoading(false);
      }
    },
    [pushToast]
  );

  // Initial load when config exists
  useEffect(() => {
    if (!apiConfig) return;
    fetchTree(apiConfig, { silent: true }).catch((err) => {
      pushToast('error', err instanceof Error ? err.message : '连接云端失败', 5000);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Upload media assets (image PNG/JPG/WebP or MP4 video)
  const handleUploadFiles = useCallback(
    async (files: File[]): Promise<UploadedAsset[]> => {
      if (!activeNote) return [];
      if (!apiConfig || activeNote.isWelcome) {
        pushToast(
          'warning',
          '请先在左下角「设置」中配置后端接口，再上传图片或视频',
          4200
        );
        return [];
      }

      const validFiles: File[] = [];
      for (const file of files) {
        if (!isSupportedMediaFile(file)) {
          pushToast('error', `不支持的文件格式：${file.name || file.type}（仅支持 PNG/JPG/WebP 与 MP4）`);
          continue;
        }
        if (file.size > MAX_ASSET_BYTES) {
          pushToast('error', '文件过大，建议直接上传到 Google Drive 后插入链接', 5000);
          continue;
        }
        validFiles.push(file);
      }

      if (validFiles.length === 0) return [];

      const folderId = findParentFolderId(tree, activeNote.id);
      const uploaded: UploadedAsset[] = [];

      setUploadingAsset(true);
      try {
        for (const file of validFiles) {
          try {
            const result = await uploadAssetFile(apiConfig, { file, folderId });
            uploaded.push(result);
            pushToast(
              'success',
              `已上传${result.type === 'video' ? '视频' : '图片'}「${result.name}」，记得按 Ctrl+S 保存笔记`
            );
          } catch (err) {
            pushToast('error', err instanceof Error ? err.message : '媒体上传失败', 5000);
          }
        }
      } finally {
        setUploadingAsset(false);
      }

      return uploaded;
    },
    [activeNote, apiConfig, tree, pushToast]
  );

  // Insert uploaded assets at cursor in Source mode
  const insertAssetsIntoSource = useCallback(
    (assets: UploadedAsset[]) => {
      if (assets.length === 0) return;
      const snippets = assets.map((asset) =>
        asset.type === 'video'
          ? `\n<iframe src="${asset.url}" width="100%" height="420" class="rounded-lg border" allow="autoplay" allowfullscreen></iframe>\n`
          : `\n![${asset.name}](${asset.url})\n`
      );
      const insertion = snippets.join('\n');
      const ta = sourceRef.current;

      setActiveNote((prev) => {
        if (!prev) return prev;
        if (!ta) {
          return { ...prev, content: prev.content + insertion };
        }
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const next = prev.content.slice(0, start) + insertion + prev.content.slice(end);
        window.requestAnimationFrame(() => {
          ta.focus();
          ta.setSelectionRange(start + insertion.length, start + insertion.length);
        });
        return { ...prev, content: next };
      });
    },
    []
  );

  // Switch cleanly between Reading, WYSIWYG Edit, and Source modes
  const handleSwitchViewMode = (nextMode: ViewMode) => {
    if (nextMode === viewMode) return;
    const prevMode = viewMode;
    setViewMode(nextMode);
    if (prevMode === 'source' && nextMode !== 'source' && activeNote) {
      bumpSessionKey(activeNote.id);
    }
    if (nextMode === 'wysiwyg') {
      window.setTimeout(() => {
        wysiwygRef.current?.focus();
      }, 40);
    }
  };

  // Direct client-side pure-white A4 PDF generation & download (works in iframes & mobile)
  const runPdfDownload = useCallback(
    async (meta: { title: string; breadcrumb?: string; date: string }) => {
      const contentEl = wysiwygRef.current?.getContentElement();
      if (!contentEl) {
        setExportingPdf(false);
        pushToast('error', '未找到可导出的笔记内容，请稍后再试');
        return;
      }

      setExportingPdf(true);
      try {
        const filename = await exportNoteToPdf({
          sourceElement: contentEl,
          title: meta.title,
          breadcrumb: meta.breadcrumb,
          date: meta.date,
        });
        pushToast('success', `已导出「${filename}」`, 3200);
      } catch (err) {
        console.error('[PaperNote] PDF export failed:', err);
        const message = err instanceof Error ? err.message : 'PDF 生成失败，请稍后重试';
        pushToast('error', `导出失败：${message}`, 5000);
      } finally {
        setExportingPdf(false);
      }
    },
    [pushToast]
  );

  // Complete deferred PDF download after switching from Source mode to rendered Reading view
  useEffect(() => {
    const pendingMeta = pendingPrintTitleRef.current;
    if (!pendingMeta || viewMode === 'source') return;
    pendingPrintTitleRef.current = null;

    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          void runPdfDownload(pendingMeta);
        }, 260);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [viewMode, editorSessionKey, runPdfDownload]);

  const handleExportPdf = useCallback(() => {
    if (!activeNote || noteLoading || exportingPdf) return;
    const pdfTitle = stripMdExtension(activeNote.name) || '未命名笔记';
    const exportDate = formatExportDate();
    const meta = {
      title: pdfTitle,
      breadcrumb: breadcrumbPath || undefined,
      date: exportDate,
    };
    setPrintDate(exportDate);

    if (viewMode === 'source') {
      setExportingPdf(true);
      pendingPrintTitleRef.current = meta;
      setViewMode('reading');
      bumpSessionKey(activeNote.id);
      return;
    }

    void runPdfDownload(meta);
  }, [activeNote, noteLoading, exportingPdf, breadcrumbPath, viewMode, bumpSessionKey, runPdfDownload]);

  // Select a file from the tree
  const handleSelectFile = useCallback(
    async (node: DriveNode) => {
      if (!apiConfig) return;
      if (activeNote?.id === node.id) {
        if (window.innerWidth < 768) setSidebarOpen(false);
        return;
      }

      // Immediately flush draft of current dirty note before switching
      if (activeNote && !activeNote.isWelcome && activeNote.content !== activeNote.savedContent) {
        saveDraft({
          fileId: activeNote.id,
          name: activeNote.name,
          content: activeNote.content,
          baseContent: activeNote.savedContent,
          updatedAt: Date.now(),
        });
        setDraftIds(listDraftIds());
      }

      setNoteLoading(true);
      setPendingDraft(null);
      setActiveHeadingId(null);

      try {
        const data = await readNote(apiConfig, node.id);
        setActiveNote({
          id: data.id,
          name: data.name || node.name,
          content: data.content,
          savedContent: data.content,
        });
        setViewMode('reading');
        bumpSessionKey(data.id);
        setSaveState('saved');

        const existingDraft = getDraft(data.id);
        if (existingDraft && existingDraft.content !== data.content) {
          setPendingDraft(existingDraft);
        } else if (existingDraft) {
          removeDraft(data.id);
          setDraftIds(listDraftIds());
        }

        if (sourceRef.current) sourceRef.current.scrollTop = 0;
        if (window.innerWidth < 768) setSidebarOpen(false);
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : '读取笔记失败', 5000);
      } finally {
        setNoteLoading(false);
      }
    },
    [apiConfig, activeNote, bumpSessionKey, pushToast]
  );

  // Manual save current note
  const handleSaveNote = useCallback(async () => {
    if (!activeNote) return;
    if (activeNote.isWelcome) {
      pushToast('info', '示例文档仅供本地体验；在「设置」中配置接口后可保存到云端');
      return;
    }
    if (!apiConfig) {
      setSettingsOpen(true);
      return;
    }
    if (saveState === 'saving') return;

    const noteId = activeNote.id;
    const contentToSave = activeNote.content;

    setSaveState('saving');
    try {
      const result = await saveExistingNote(apiConfig, noteId, contentToSave);
      setActiveNote((prev) =>
        prev && prev.id === noteId
          ? {
              ...prev,
              name: result.name || prev.name,
              savedContent: contentToSave,
            }
          : prev
      );
      removeDraft(noteId);
      setDraftIds(listDraftIds());
      setPendingDraft(null);
      setSaveState('saved');
      pushToast('success', '已同步至 Google Drive', 2400);
    } catch (err) {
      setSaveState('error');
      pushToast('error', err instanceof Error ? err.message : '保存失败，本地草稿已保留', 5000);
    }
  }, [activeNote, apiConfig, saveState, pushToast]);

  // Global Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveNote();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveNote]);

  // Settings modal handlers
  const handleSaveSettings = async (nextConfig: ApiConfig) => {
    setSettingsConnecting(true);
    setSettingsError(null);
    try {
      const root = await listDriveTree(nextConfig);
      saveApiConfig(nextConfig);
      setApiConfig(nextConfig);
      setTree(root);
      setExpandedIds(new Set([root.id]));
      setSettingsOpen(false);
      pushToast('success', '连接成功，已加载云端目录');
    } catch (err) {
      const message = err instanceof Error ? err.message : '连接失败，请检查地址与密码';
      setSettingsError(message);
      pushToast('error', message, 5000);
    } finally {
      setSettingsConnecting(false);
    }
  };

  const handleClearSettings = () => {
    clearApiConfig();
    setApiConfig(null);
    setTree(null);
    setExpandedIds(new Set());
    setActiveNote(WELCOME_NOTE);
    setViewMode('reading');
    bumpSessionKey(WELCOME_NOTE_ID);
    setPendingDraft(null);
    setSettingsOpen(false);
    pushToast('info', '已清除接口配置，已切回示例预览');
  };

  // Create note or folder
  const handleConfirmCreate = async (rawName: string) => {
    if (!apiConfig) return;
    setCreateSubmitting(true);
    try {
      if (createModal.type === 'file') {
        const finalName = ensureMdExtension(rawName);
        const title = stripMdExtension(finalName);
        const initialContent = `# ${title}\n\n`;
        const created = await createNoteFile(apiConfig, {
          folderId: createModal.parentId,
          name: finalName,
          content: initialContent,
        });
        if (createModal.parentId) {
          setExpandedIds((prev) => {
            const next = new Set(prev);
            next.add(createModal.parentId!);
            return next;
          });
        }
        setCreateModal({ open: false, type: 'file' });
        setActiveNote({
          id: created.id,
          name: created.name,
          content: initialContent,
          savedContent: initialContent,
        });
        setViewMode('wysiwyg');
        bumpSessionKey(created.id);
        setPendingDraft(null);
        setSaveState('saved');
        pushToast('success', `已创建笔记「${created.name}」`);
        await fetchTree(apiConfig, { silent: true }).catch(() => {});
        window.setTimeout(() => {
          wysiwygRef.current?.focus();
        }, 80);
      } else {
        const created = await createProjectFolder(apiConfig, {
          parentId: createModal.parentId,
          name: rawName,
        });
        setExpandedIds((prev) => {
          const next = new Set(prev);
          if (createModal.parentId) next.add(createModal.parentId);
          next.add(created.id);
          return next;
        });
        setCreateModal({ open: false, type: 'folder' });
        pushToast('success', `已创建项目「${created.name}」`);
        await fetchTree(apiConfig, { silent: true }).catch(() => {});
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '创建失败', 5000);
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Delete node
  const handleConfirmDelete = async () => {
    if (!apiConfig || !deleteModal.node) return;
    const target = deleteModal.node;
    setDeleteSubmitting(true);
    try {
      await deleteDriveNode(apiConfig, target.id, target.type);
      const removedIds = new Set(collectSubtreeIds(findNodeById(tree, target.id) || target));
      removedIds.forEach((id) => removeDraft(id));
      setDraftIds(listDraftIds());

      if (activeNote && removedIds.has(activeNote.id)) {
        setActiveNote(null);
        setPendingDraft(null);
      }

      setDeleteModal({ open: false, node: null });
      pushToast('success', `已删除「${target.name}」`);
      await fetchTree(apiConfig, { silent: true }).catch(() => {});
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '删除失败', 5000);
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Open rename modal
  const openRenameModal = useCallback((node: DriveNode) => {
    setRenameError(null);
    setRenameModal({ open: true, node });
  }, []);

  // Confirm rename
  const handleConfirmRename = async (newName: string) => {
    if (!apiConfig || !renameModal.node) return;
    const target = renameModal.node;
    setRenameSubmitting(true);
    setRenameError(null);
    try {
      const result = await renameDriveNode(apiConfig, {
        id: target.id,
        type: target.type,
        newName,
      });
      const finalName = result.name || newName;

      // Update left sidebar tree immediately without re-fetching the whole tree
      setTree((prev) => renameNodeInTree(prev, target.id, finalName));

      // Update active note title if renamed
      if (activeNote && activeNote.id === target.id) {
        setActiveNote((prev) => (prev ? { ...prev, name: finalName } : prev));
      }

      // Keep local draft filename metadata aligned if a draft exists
      if (target.type === 'file') {
        const draft = getDraft(target.id);
        if (draft) {
          saveDraft({ ...draft, name: finalName });
        }
      }

      setRenameModal({ open: false, node: null });
      pushToast('success', '重命名成功', 2600);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '重命名失败';
      setRenameError(msg);
      pushToast('error', msg, 5000);
    } finally {
      setRenameSubmitting(false);
    }
  };

  // Draft recovery handlers
  const handleRestoreDraft = () => {
    if (!pendingDraft || !activeNote) return;
    setActiveNote((prev) => (prev ? { ...prev, content: pendingDraft.content } : prev));
    if (viewMode === 'reading') {
      setViewMode('wysiwyg');
    }
    bumpSessionKey(activeNote.id);
    setPendingDraft(null);
    setSaveState('dirty');
    pushToast('info', '已恢复本地草稿，记得按 Ctrl+S 保存到云端');
  };

  const handleDiscardDraft = () => {
    if (!pendingDraft || !activeNote) return;
    removeDraft(pendingDraft.fileId);
    setDraftIds(listDraftIds());
    setPendingDraft(null);
    pushToast('info', '已放弃本地草稿');
  };

  // Tab indentation in source mode
  const handleSourceKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const text = ta.value;
      const next = `${text.slice(0, start)}  ${text.slice(end)}`;
      setActiveNote((prev) => (prev ? { ...prev, content: next } : prev));
      window.requestAnimationFrame(() => {
        ta.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  // Click heading in outline
  const handleSelectHeading = (heading: OutlineHeading) => {
    setActiveHeadingId(heading.id);
    if (viewMode === 'reading' || viewMode === 'wysiwyg') {
      wysiwygRef.current?.scrollToHeading(heading);
    } else if (sourceRef.current) {
      const ta = sourceRef.current;
      const approxLineHeight = 25;
      ta.scrollTo({
        top: Math.max(0, (heading.line - 2) * approxLineHeight),
        behavior: 'smooth',
      });
    }
  };

  const renderSaveIndicator = () => {
    if (!activeNote) return null;
    if (activeNote.isWelcome) {
      return (
        <span className="text-[12px] text-paper-faint whitespace-nowrap shrink-0">
          {isDirty ? '示例已修改（仅本地）' : '示例预览'}
        </span>
      );
    }
    if (saveState === 'saving') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12px] text-paper-muted whitespace-nowrap shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>保存中</span>
        </span>
      );
    }
    if (saveState === 'error') {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] text-[var(--danger)] whitespace-nowrap shrink-0">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>保存失败</span>
        </span>
      );
    }
    if (saveState === 'dirty') {
      return (
        <span className="text-[12px] text-[var(--warn)] whitespace-nowrap shrink-0">未保存</span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-paper-accent whitespace-nowrap shrink-0">
        <Check className="w-3.5 h-3.5" />
        <span>已同步</span>
      </span>
    );
  };

  return (
    <div className="print-root-shell h-full w-full flex overflow-hidden bg-paper-bg text-paper-ink">
      {/* Left Collapsible Sidebar */}
      <Sidebar
        open={sidebarOpen}
        configured={Boolean(apiConfig)}
        tree={tree}
        loading={treeLoading}
        activeNoteId={activeNote?.id || null}
        expandedIds={expandedIds}
        draftIds={draftIds}
        searchQuery={searchQuery}
        theme={theme}
        onSearchChange={setSearchQuery}
        onToggleExpand={(id) =>
          setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })
        }
        onSelectFile={handleSelectFile}
        onSelectWelcome={() => {
          setActiveNote(WELCOME_NOTE);
          setViewMode('reading');
          bumpSessionKey(WELCOME_NOTE_ID);
          setPendingDraft(null);
          setSaveState('saved');
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        onCreateNote={(parentId, parentName) =>
          setCreateModal({ open: true, type: 'file', parentId, parentName })
        }
        onCreateFolder={(parentId, parentName) =>
          setCreateModal({ open: true, type: 'folder', parentId, parentName })
        }
        onRenameNode={openRenameModal}
        onDeleteNode={(node) => setDeleteModal({ open: true, node })}
        onRefresh={() => apiConfig && void fetchTree(apiConfig)}
        onOpenSettings={() => {
          setSettingsError(null);
          setSettingsOpen(true);
        }}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onCollapse={() => setSidebarOpen(false)}
      />

      {/* Right Main Workspace */}
      <main className="print-main-shell flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Top Toolbar */}
        <header className="print:hidden min-h-13 pt-[env(safe-area-inset-top,0px)] px-3 sm:px-4 border-b border-paper-border bg-paper-bg flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          {/* Left: Expand sidebar button & active note title */}
          <div className="flex items-center gap-2 min-w-0 h-13">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="打开目录菜单"
                aria-label="打开目录菜单"
                className="p-1.5 rounded-lg text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5 md:hidden" />
                <PanelLeftOpen className="w-4 h-4 hidden md:block" />
              </button>
            )}

            {activeNote ? (
              <div className="flex items-baseline gap-2 min-w-0">
                <FileText className="w-4 h-4 text-paper-faint shrink-0 self-center hidden sm:block" />
                {breadcrumbPath && (
                  <span className="hidden xl:inline text-[12.5px] text-paper-faint truncate max-w-[200px]">
                    {breadcrumbPath} /
                  </span>
                )}
                {activeNote.isWelcome || !apiConfig ? (
                  <h1
                    className="text-[14.5px] font-medium text-paper-ink truncate"
                    title={activeNote.name}
                  >
                    {activeNote.name}
                  </h1>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openRenameModal({
                        id: activeNote.id,
                        name: activeNote.name,
                        type: 'file',
                      })
                    }
                    title="点击重命名当前笔记"
                    className="text-[14.5px] font-medium text-paper-ink truncate px-1.5 py-0.5 -mx-1.5 rounded-md hover:bg-paper-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper-accent/40"
                  >
                    {activeNote.name}
                  </button>
                )}
              </div>
            ) : (
              <span className="text-[14px] text-paper-faint whitespace-nowrap">未选择笔记</span>
            )}
          </div>

          {/* Right: Status, Save, Reading / Edit / Source switcher, Outline, Theme */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center">{renderSaveIndicator()}</div>

            {activeNote &&
              (viewMode !== 'reading' ||
                isDirty ||
                saveState === 'saving' ||
                saveState === 'error') && (
                <button
                  type="button"
                  onClick={() => void handleSaveNote()}
                  disabled={saveState === 'saving' || (activeNote.isWelcome && !isDirty)}
                  title="保存笔记（Ctrl+S / Cmd+S）"
                  className={`h-8 px-3 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    !activeNote.isWelcome && (isDirty || saveState === 'error')
                      ? 'bg-paper-accent text-[#FAF7F2] dark:text-[#151311] hover:bg-paper-accent-hover'
                      : 'bg-paper-elevated border border-paper-border text-paper-ink hover:bg-paper-hover'
                  }`}
                >
                  {saveState === 'saving' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>保存</span>
                </button>
              )}

            {/* 3-state single-column view switcher: Reading / Edit / Source */}
            <div
              role="group"
              aria-label="视图模式切换"
              className="flex items-center gap-0.5 p-0.5 rounded-lg bg-paper-sidebar border border-paper-border shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSwitchViewMode('reading')}
                title="阅读模式"
                aria-label="阅读模式"
                aria-pressed={viewMode === 'reading'}
                className={`h-7 px-2 sm:px-2.5 rounded-md text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'reading'
                    ? 'bg-paper-elevated text-paper-ink shadow-xs'
                    : 'text-paper-muted hover:text-paper-ink'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden md:inline">阅读</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('wysiwyg')}
                title="所见即所得编辑"
                aria-label="所见即所得编辑"
                aria-pressed={viewMode === 'wysiwyg'}
                className={`h-7 px-2 sm:px-2.5 rounded-md text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'wysiwyg'
                    ? 'bg-paper-elevated text-paper-ink shadow-xs'
                    : 'text-paper-muted hover:text-paper-ink'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                <span className="hidden md:inline">编辑</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('source')}
                title="Markdown 源码模式"
                aria-label="Markdown 源码模式"
                aria-pressed={viewMode === 'source'}
                className={`h-7 px-2 sm:px-2.5 rounded-md text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'source'
                    ? 'bg-paper-elevated text-paper-ink shadow-xs'
                    : 'text-paper-muted hover:text-paper-ink'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">源码</span>
              </button>
            </div>

            {/* Export PDF button */}
            {activeNote && (
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={noteLoading || exportingPdf}
                title={exportingPdf ? '正在生成 PDF…' : '导出并下载纯白纸 A4 PDF'}
                aria-label="导出 PDF"
                className="h-8 px-2 lg:px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 lg:w-3.5 lg:h-3.5 animate-spin text-paper-accent shrink-0" />
                ) : (
                  <FileDown className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" />
                )}
                <span className="hidden lg:inline">{exportingPdf ? '导出中…' : '导出 PDF'}</span>
              </button>
            )}

            {/* Outline toggle */}
            <button
              type="button"
              onClick={() => setOutlineOpen((v) => !v)}
              title={outlineOpen ? '收起文章大纲' : '展开文章大纲'}
              aria-label="切换文章大纲"
              aria-pressed={outlineOpen}
              className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                outlineOpen
                  ? 'bg-paper-accent-soft text-paper-accent'
                  : 'text-paper-muted hover:text-paper-ink hover:bg-paper-hover'
              }`}
            >
              <ListTree className="w-4 h-4" />
            </button>

            {/* Theme toggle (always reachable even when sidebar is collapsed) */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                title={theme === 'dark' ? '切换为暖纸浅色' : '切换为护眼深色'}
                aria-label={theme === 'dark' ? '切换为暖纸浅色' : '切换为护眼深色'}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors shrink-0 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
          </div>
        </header>

        {/* Local Draft Recovery Banner */}
        {pendingDraft && activeNote && (
          <div className="print:hidden px-4 py-2 bg-[var(--warn-soft)] border-b border-paper-border flex flex-wrap items-center justify-between gap-2 text-[13px] shrink-0">
            <div className="flex items-center gap-2 text-[var(--warn)]">
              <History className="w-4 h-4 shrink-0" />
              <span>
                发现该笔记有未同步的本地草稿（{formatRelativeTime(pendingDraft.updatedAt)}），是否恢复？
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="h-7 px-2.5 rounded-md text-[12.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
              >
                放弃草稿
              </button>
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="h-7 px-2.5 rounded-md bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[12.5px] font-medium hover:bg-paper-accent-hover transition-colors cursor-pointer"
              >
                恢复草稿
              </button>
            </div>
          </div>
        )}

        {/* Content Body + Optional Right Outline */}
        <div className="print-body-shell flex-1 min-h-0 flex overflow-hidden relative">
          <div className="print-editor-col flex-1 min-w-0 flex flex-col h-full overflow-hidden">
            {noteLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-paper-muted">
                <Loader2 className="w-5 h-5 animate-spin text-paper-accent" />
                <span className="text-sm">正在读取笔记内容...</span>
              </div>
            ) : !activeNote ? (
              <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
                <p className="font-serif text-2xl font-semibold text-paper-ink mb-2">
                  选择一篇笔记，开始书写
                </p>
                <p className="text-sm text-paper-muted max-w-sm leading-relaxed mb-6">
                  从左侧目录打开已有 Markdown 文档，或新建一篇笔记记录新的想法。
                </p>
                <div className="flex items-center gap-3">
                  {apiConfig && (
                    <button
                      type="button"
                      onClick={() =>
                        setCreateModal({
                          open: true,
                          type: 'file',
                          parentId: tree?.id,
                          parentName: tree?.name,
                        })
                      }
                      className="h-9 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-sm font-medium hover:bg-paper-accent-hover transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FilePlus className="w-4 h-4" />
                      <span>新建笔记</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNote(WELCOME_NOTE);
                      setViewMode('reading');
                      bumpSessionKey(WELCOME_NOTE_ID);
                      setSaveState('saved');
                    }}
                    className="h-9 px-4 rounded-lg border border-paper-border bg-paper-elevated text-sm text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
                  >
                    查看示例文档
                  </button>
                </div>
              </div>
            ) : viewMode === 'reading' || viewMode === 'wysiwyg' ? (
              <WysiwygEditor
                ref={wysiwygRef}
                noteKey={editorSessionKey}
                initialMarkdown={activeNote.content}
                readOnly={viewMode === 'reading'}
                uploading={uploadingAsset}
                printHeader={{
                  title: stripMdExtension(activeNote.name),
                  breadcrumb: breadcrumbPath || undefined,
                  date: printDate,
                }}
                onMarkdownChange={(md) =>
                  setActiveNote((prev) => (prev ? { ...prev, content: md } : prev))
                }
                onUploadFiles={handleUploadFiles}
                onActiveHeadingChange={setActiveHeadingId}
              />
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-paper-bg">
                <div className="h-10 px-3 sm:px-4 border-b border-paper-border flex flex-nowrap items-center justify-between gap-3 text-[12px] text-paper-muted overflow-x-auto no-scrollbar whitespace-nowrap shrink-0">
                  <span className="shrink-0">Markdown 源码视图 · 切换至「阅读」或「编辑」自动渲染</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={sourceFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4"
                      className="hidden"
                      onChange={(e) => {
                        const files = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = '';
                        if (files.length > 0) {
                          void handleUploadFiles(files).then(insertAssetsIntoSource);
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingAsset}
                      onClick={() => sourceFileInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {uploadingAsset ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-paper-accent" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>上传媒体</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={sourceRef}
                  value={activeNote.content}
                  onChange={(e) =>
                    setActiveNote((prev) =>
                      prev ? { ...prev, content: e.target.value } : prev
                    )
                  }
                  onKeyDown={handleSourceKeyDown}
                  onPaste={(e) => {
                    const items = e.clipboardData?.items;
                    if (!items) return;
                    const files: File[] = [];
                    for (let i = 0; i < items.length; i++) {
                      const item = items[i];
                      if (item.kind === 'file') {
                        const f = item.getAsFile();
                        if (f && isSupportedMediaFile(f)) files.push(f);
                      }
                    }
                    if (files.length > 0) {
                      e.preventDefault();
                      void handleUploadFiles(files).then(insertAssetsIntoSource);
                    }
                  }}
                  spellCheck={false}
                  placeholder="直接编辑 Markdown 源码……"
                  aria-label="Markdown 源码编辑区"
                  className="flex-1 w-full max-w-[78ch] mx-auto resize-none bg-transparent px-6 sm:px-10 py-8 text-paper-ink placeholder:text-paper-faint font-mono text-[14px] leading-[1.78] focus:outline-none overflow-y-auto"
                />
              </div>
            )}

            {/* Quiet Bottom Word Count & Metadata Strip */}
            {activeNote && textStats && (
              <footer className="print:hidden min-h-8 pb-[env(safe-area-inset-bottom,0px)] px-4 border-t border-paper-border bg-paper-bg flex items-center justify-between text-[12px] text-paper-faint shrink-0 select-none">
                <div className="h-8 flex items-center gap-2 tabular-nums whitespace-nowrap overflow-hidden">
                  <span>{textStats.words} 字</span>
                  <span aria-hidden="true">·</span>
                  <span>{textStats.chars} 字符</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline">{textStats.lines} 行</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline">预计阅读 {textStats.readMinutes} 分钟</span>
                </div>

                <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
                  <span className="sm:hidden">{renderSaveIndicator()}</span>
                  <span className="hidden sm:inline">
                    {viewMode === 'reading'
                      ? '阅读模式 · 点击图片可放大预览 · 切换「编辑」开始修改'
                      : viewMode === 'source'
                        ? 'Markdown 源码模式 · Ctrl+S 保存'
                        : activeNote.isWelcome
                          ? '示例模式 · 行首输入 / 打开快捷菜单'
                          : 'Ctrl+S 保存 · 支持拖拽或粘贴图片视频'}
                  </span>
                </div>
              </footer>
            )}
          </div>

          {/* Right Collapsible Outline Panel */}
          {outlineOpen && activeNote && (
            <>
              <div
                className="print:hidden fixed inset-0 z-30 bg-black/25 dark:bg-black/50 sm:hidden"
                onClick={() => setOutlineOpen(false)}
                aria-hidden="true"
              />
              <div className="print:hidden fixed sm:static inset-y-0 right-0 z-40 flex h-full shrink-0 bg-paper-bg sm:bg-transparent">
                <OutlinePanel
                  headings={headings}
                  activeId={activeHeadingId}
                  onSelect={(h) => {
                    handleSelectHeading(h);
                    if (window.innerWidth < 640) setOutlineOpen(false);
                  }}
                  onClose={() => setOutlineOpen(false)}
                />
              </div>
            </>
          )}
        </div>
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        initialConfig={apiConfig}
        connecting={settingsConnecting}
        errorMessage={settingsError}
        onSave={(cfg) => void handleSaveSettings(cfg)}
        onClear={apiConfig ? handleClearSettings : undefined}
        onClose={() => setSettingsOpen(false)}
      />

      <CreateItemModal
        open={createModal.open}
        type={createModal.type}
        parentName={createModal.parentName}
        submitting={createSubmitting}
        onConfirm={(name) => void handleConfirmCreate(name)}
        onClose={() => setCreateModal((prev) => ({ ...prev, open: false }))}
      />

      <ConfirmDeleteModal
        open={deleteModal.open}
        node={deleteModal.node}
        deleting={deleteSubmitting}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteModal({ open: false, node: null })}
      />

      <RenameModal
        open={renameModal.open}
        node={renameModal.node}
        submitting={renameSubmitting}
        errorMessage={renameError}
        onConfirm={(newName) => void handleConfirmRename(newName)}
        onClose={() => {
          setRenameModal({ open: false, node: null });
          setRenameError(null);
        }}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
