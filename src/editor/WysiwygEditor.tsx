import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { Markdown } from '@tiptap/markdown';
import { EditorContent, ReactNodeViewRenderer, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import { Loader2, Upload } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { HtmlCodeModal, type HtmlEditPayload } from '../components/HtmlCodeModal';
import { ImageLightbox, type LightboxImage } from '../components/ImageLightbox';
import { MathModal } from '../components/MathModal';
import type { OutlineHeading, UploadedAsset } from '../types';
import { HTML_SCOPE_CLASS } from '../utils/htmlSanitizer';
import { slugifyHeading } from '../utils/markdown';
import { CodeBlockView } from './CodeBlockView';
import { EditorReadOnlyContext } from './EditorReadOnlyContext';
import { EditorToolbar } from './EditorToolbar';
import {
  AlignedBlock,
  DetailsBlock,
  HtmlBlockImage,
  HtmlCode,
  HtmlCssBlock,
  HtmlHighlight,
  HtmlImage,
  HtmlInlineImage,
  HtmlLineBreak,
  HtmlStyleBlock,
  HtmlSubscript,
  HtmlSuperscript,
  HtmlTextStyle,
} from './HtmlCompatExtensions';
import { MathBlock, MathInline, type MathEditPayload } from './MathNodes';
import { SLASH_COMMANDS, SlashCommandMenu, type SlashCommandItem } from './SlashCommandMenu';
import { TableFloatingBar } from './TableFloatingBar';
import { VideoEmbed } from './VideoEmbed';

const lowlight = createLowlight(common);

const CustomCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({
  lowlight,
  defaultLanguage: '',
});

export interface WysiwygEditorHandle {
  scrollToHeading: (heading: OutlineHeading) => void;
  insertAsset: (asset: UploadedAsset) => void;
  focus: () => void;
  getContentElement: () => HTMLElement | null;
}

export interface PrintHeaderMeta {
  title: string;
  breadcrumb?: string;
  date: string;
}

interface WysiwygEditorProps {
  noteKey: string;
  initialMarkdown: string;
  readOnly?: boolean;
  uploading: boolean;
  printHeader?: PrintHeaderMeta;
  onMarkdownChange: (markdown: string) => void;
  onUploadFiles: (files: File[]) => Promise<UploadedAsset[]>;
  onActiveHeadingChange?: (id: string | null) => void;
}

interface SlashState {
  open: boolean;
  query: string;
  rangeFrom: number;
  rangeTo: number;
  selectedIndex: number;
  position: { top: number; left: number };
}

interface MathModalState {
  open: boolean;
  mode: 'inline' | 'block';
  initialLatex: string;
  isNew: boolean;
  pos?: number;
}

interface HtmlModalState {
  open: boolean;
  kind: 'html' | 'css';
  initialCode: string;
  pos?: number;
}

function clampMenuPosition(top: number, left: number, menuHeight = 300, menuWidth = 240) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampedLeft = Math.max(12, Math.min(left, vw - menuWidth - 12));
  const clampedTop = top + menuHeight > vh - 12 ? Math.max(12, top - menuHeight - 16) : top;
  return { top: clampedTop, left: clampedLeft };
}

export const WysiwygEditor = forwardRef<WysiwygEditorHandle, WysiwygEditorProps>(
  function WysiwygEditor(
    {
      noteKey,
      initialMarkdown,
      readOnly = false,
      uploading,
      printHeader,
      onMarkdownChange,
      onUploadFiles,
      onActiveHeadingChange,
    },
    ref
  ) {
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLDivElement | null>(null);
    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const videoInputRef = useRef<HTMLInputElement | null>(null);
    const lastLoadedKeyRef = useRef<string>('');
    const suppressUpdateRef = useRef<boolean>(false);
    const readOnlyRef = useRef<boolean>(readOnly);
    readOnlyRef.current = readOnly;
    const onUploadFilesRef = useRef(onUploadFiles);
    const onMarkdownChangeRef = useRef(onMarkdownChange);
    const slashStateRef = useRef<SlashState>({
      open: false,
      query: '',
      rangeFrom: 0,
      rangeTo: 0,
      selectedIndex: 0,
      position: { top: 0, left: 0 },
    });

    const [dragOver, setDragOver] = useState(false);
    const [tablePos, setTablePos] = useState<{ top: number; left: number } | null>(null);
    const [slashState, setSlashState] = useState<SlashState>(slashStateRef.current);
    const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
    const [mathModal, setMathModal] = useState<MathModalState>({
      open: false,
      mode: 'block',
      initialLatex: '',
      isNew: true,
    });
    const [htmlModal, setHtmlModal] = useState<HtmlModalState>({
      open: false,
      kind: 'html',
      initialCode: '',
    });

    useEffect(() => {
      onUploadFilesRef.current = onUploadFiles;
    }, [onUploadFiles]);

    useEffect(() => {
      onMarkdownChangeRef.current = onMarkdownChange;
    }, [onMarkdownChange]);

    const updateSlash = useCallback((next: SlashState) => {
      slashStateRef.current = next;
      setSlashState(next);
    }, []);

    const closeSlash = useCallback(() => {
      if (slashStateRef.current.open) {
        updateSlash({ ...slashStateRef.current, open: false, query: '', selectedIndex: 0 });
      }
    }, [updateSlash]);

    const filteredCommands = useMemo(() => {
      const q = slashState.query.trim().toLowerCase();
      if (!q) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.some((kw) => kw.includes(q))
      );
    }, [slashState.query]);

    const filteredCommandsRef = useRef(filteredCommands);
    filteredCommandsRef.current = filteredCommands;

    const handleEditMath = useCallback((payload: MathEditPayload) => {
      if (readOnlyRef.current) return;
      const pos = payload.getPos();
      setMathModal({
        open: true,
        mode: payload.kind,
        initialLatex: payload.latex,
        isNew: false,
        pos: typeof pos === 'number' ? pos : undefined,
      });
    }, []);

    const handleEditHtml = useCallback((payload: HtmlEditPayload) => {
      if (readOnlyRef.current) return;
      const pos = payload.getPos();
      setHtmlModal({
        open: true,
        kind: payload.kind,
        initialCode: payload.code,
        pos: typeof pos === 'number' ? pos : undefined,
      });
    }, []);

    const editorRef = useRef<ReturnType<typeof useEditor>>(null);

    const insertUploadedAssets = useCallback((assets: UploadedAsset[]) => {
      const ed = editorRef.current;
      if (!ed || assets.length === 0) return;

      const chain = ed.chain().focus();
      for (const asset of assets) {
        if (asset.type === 'video') {
          chain.insertContent([
            {
              type: 'videoEmbed',
              attrs: {
                src: asset.url,
                title: asset.name,
                height: '420',
              },
            },
            { type: 'paragraph' },
          ]);
        } else {
          chain.setImage({
            src: asset.url,
            alt: asset.name,
          });
        }
      }
      chain.run();
    }, []);

    const processFiles = useCallback(
      async (files: File[]) => {
        if (files.length === 0) return;
        const uploaded = await onUploadFilesRef.current(files);
        if (uploaded.length > 0) {
          insertUploadedAssets(uploaded);
        }
      },
      [insertUploadedAssets]
    );

    const executeSlashCommand = useCallback(
      (item: SlashCommandItem) => {
        const ed = editorRef.current;
        if (!ed) return;
        const { rangeFrom, rangeTo } = slashStateRef.current;
        closeSlash();

        const chain = ed.chain().focus().deleteRange({ from: rangeFrom, to: rangeTo });

        switch (item.id) {
          case 'h1':
            chain.toggleHeading({ level: 1 }).run();
            break;
          case 'h2':
            chain.toggleHeading({ level: 2 }).run();
            break;
          case 'h3':
            chain.toggleHeading({ level: 3 }).run();
            break;
          case 'bullet':
            chain.toggleBulletList().run();
            break;
          case 'ordered':
            chain.toggleOrderedList().run();
            break;
          case 'task':
            chain.toggleTaskList().run();
            break;
          case 'quote':
            chain.toggleBlockquote().run();
            break;
          case 'codeblock':
            chain.toggleCodeBlock().run();
            break;
          case 'table':
            chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
            break;
          case 'math':
            chain.run();
            setMathModal({
              open: true,
              mode: 'block',
              initialLatex: '',
              isNew: true,
            });
            break;
          case 'image':
            chain.run();
            imageInputRef.current?.click();
            break;
          case 'video':
            chain.run();
            videoInputRef.current?.click();
            break;
          case 'hr':
            chain.setHorizontalRule().run();
            break;
          default:
            chain.run();
        }
      },
      [closeSlash]
    );

    const executeSlashCommandRef = useRef(executeSlashCommand);
    executeSlashCommandRef.current = executeSlashCommand;

    const updateTableFloatingPos = useCallback((ed: NonNullable<typeof editorRef.current>) => {
      if (readOnlyRef.current || !ed.isActive('table')) {
        setTablePos(null);
        return;
      }
      try {
        const { from } = ed.state.selection;
        const domAt = ed.view.domAtPos(from);
        let el: HTMLElement | null =
          domAt.node instanceof HTMLElement ? domAt.node : domAt.node.parentElement;
        while (el && el.tagName !== 'TABLE') {
          el = el.parentElement;
        }
        if (!el) {
          setTablePos(null);
          return;
        }
        const rect = el.getBoundingClientRect();
        const containerRect = scrollContainerRef.current?.getBoundingClientRect();
        if (containerRect && (rect.bottom < containerRect.top || rect.top > containerRect.bottom)) {
          setTablePos(null);
          return;
        }
        const top = Math.max(containerRect ? containerRect.top + 8 : 56, rect.top - 42);
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - 420));
        setTablePos({ top, left });
      } catch {
        setTablePos(null);
      }
    }, []);

    const detectSlashTrigger = useCallback(
      (ed: NonNullable<typeof editorRef.current>) => {
        if (readOnlyRef.current) {
          closeSlash();
          return;
        }
        const { selection } = ed.state;
        if (!selection.empty) {
          closeSlash();
          return;
        }
        const { $from } = selection;
        // Skip slash menu inside code blocks
        if ($from.parent.type.name === 'codeBlock') {
          closeSlash();
          return;
        }
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\0', '\ufffc');
        const match = textBefore.match(/(?:^|\s)\/([^\s/]*)$/);
        if (!match) {
          closeSlash();
          return;
        }
        const query = match[1] || '';
        const slashOffset = match[0].lastIndexOf('/');
        const matchStartInParent = (match.index ?? 0) + slashOffset;
        const rangeFrom = $from.start() + matchStartInParent;
        const rangeTo = selection.from;

        const coords = ed.view.coordsAtPos(rangeFrom);
        const position = clampMenuPosition(coords.bottom + 6, coords.left);
        const prev = slashStateRef.current;

        updateSlash({
          open: true,
          query,
          rangeFrom,
          rangeTo,
          selectedIndex: prev.open && prev.query === query ? prev.selectedIndex : 0,
          position,
        });
      },
      [closeSlash, updateSlash]
    );

    const extensions = useMemo(
      () => [
        StarterKit.configure({
          code: false,
          codeBlock: false,
          link: {
            openOnClick: false,
            autolink: true,
            HTMLAttributes: {
              rel: 'noopener noreferrer',
              target: '_blank',
            },
          },
        }),
        Markdown,
        HtmlCode,
        CustomCodeBlock,
        HtmlImage.configure({
          inline: false,
          allowBase64: false,
          HTMLAttributes: {
            class: 'rounded-lg border border-paper-border max-w-full h-auto',
            referrerpolicy: 'no-referrer',
          },
        }),
        HtmlBlockImage,
        HtmlInlineImage,
        HtmlTextStyle,
        HtmlHighlight,
        HtmlSubscript,
        HtmlSuperscript,
        HtmlLineBreak,
        AlignedBlock,
        DetailsBlock,
        HtmlStyleBlock.configure({ onEditHtml: handleEditHtml }),
        HtmlCssBlock.configure({ onEditHtml: handleEditHtml }),
        Table.configure({
          resizable: false,
        }),
        TableRow,
        TableHeader,
        TableCell,
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        Placeholder.configure({
          placeholder: '开始书写，或在行首输入 / 打开快捷命令菜单…',
        }),
        VideoEmbed,
        MathInline.configure({ onEditMath: handleEditMath }),
        MathBlock.configure({ onEditMath: handleEditMath }),
      ],
      [handleEditMath, handleEditHtml]
    );

    const editor = useEditor({
      extensions,
      editable: !readOnly,
      content: initialMarkdown,
      contentType: 'markdown',
      editorProps: {
        attributes: {
          class: 'tiptap-editor-prose focus:outline-none min-h-[calc(100vh-220px)]',
          spellcheck: 'false',
        },
        handleKeyDown(_view, event) {
          if (readOnlyRef.current) return false;
          if (slashStateRef.current.open) {
            const list = filteredCommandsRef.current;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              if (list.length > 0) {
                updateSlash({
                  ...slashStateRef.current,
                  selectedIndex: (slashStateRef.current.selectedIndex + 1) % list.length,
                });
              }
              return true;
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              if (list.length > 0) {
                updateSlash({
                  ...slashStateRef.current,
                  selectedIndex:
                    (slashStateRef.current.selectedIndex - 1 + list.length) % list.length,
                });
              }
              return true;
            }
            if (event.key === 'Enter' && list.length > 0) {
              event.preventDefault();
              const item = list[slashStateRef.current.selectedIndex] || list[0];
              executeSlashCommandRef.current(item);
              return true;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              closeSlash();
              return true;
            }
          }
          return false;
        },
        handlePaste(_view, event) {
          if (readOnlyRef.current) return false;
          const items = event.clipboardData?.items;
          if (!items) return false;
          const files: File[] = [];
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file') {
              const f = item.getAsFile();
              if (f && (f.type.startsWith('image/') || f.type === 'video/mp4')) {
                files.push(f);
              }
            }
          }
          if (files.length > 0) {
            event.preventDefault();
            void processFiles(files);
            return true;
          }

          // Convert pasted Markdown/LaTeX math blocks automatically
          const plain = event.clipboardData?.getData('text/plain') || '';
          const trimmedPlain = plain.trim();
          const hasMathBlockSyntax =
            trimmedPlain &&
            (/^\$\$[\s\S]+\$\$$/.test(trimmedPlain) ||
              /^\\\[[\s\S]+\\\]$/.test(trimmedPlain) ||
              /^\$(?!\$)[\s\S]*\n[\s\S]*\$$/.test(trimmedPlain) ||
              /\\begin\{(?:matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|cases|align\*?|equation\*?|gather\*?|split|array)\}/.test(
                trimmedPlain
              ));

          if (hasMathBlockSyntax && editorRef.current) {
            event.preventDefault();
            editorRef.current.commands.insertContent(trimmedPlain, { contentType: 'markdown' });
            return true;
          }

          return false;
        },
        handleDrop(_view, event) {
          if (readOnlyRef.current) return false;
          const dtFiles = event.dataTransfer?.files;
          if (!dtFiles || dtFiles.length === 0) return false;
          const files: File[] = [];
          for (let i = 0; i < dtFiles.length; i++) {
            const f = dtFiles[i];
            if (f.type.startsWith('image/') || f.type === 'video/mp4') {
              files.push(f);
            }
          }
          if (files.length === 0) return false;
          event.preventDefault();
          setDragOver(false);
          void processFiles(files);
          return true;
        },
      },
      onUpdate({ editor: ed }) {
        if (suppressUpdateRef.current || readOnlyRef.current) return;
        const md = ed.getMarkdown();
        onMarkdownChangeRef.current(md);
        detectSlashTrigger(ed);
        updateTableFloatingPos(ed);
      },
      onSelectionUpdate({ editor: ed }) {
        if (readOnlyRef.current) return;
        detectSlashTrigger(ed);
        updateTableFloatingPos(ed);
      },
      onBlur() {
        window.setTimeout(() => {
          closeSlash();
        }, 120);
      },
    });

    editorRef.current = editor;

    // Sync editable state without triggering document update / dirty flag
    useEffect(() => {
      if (!editor) return;
      if (editor.isEditable !== !readOnly) {
        editor.setEditable(!readOnly, false);
      }
      if (readOnly) {
        closeSlash();
        setTablePos(null);
        setDragOver(false);
        setMathModal((prev) => (prev.open ? { ...prev, open: false } : prev));
        setHtmlModal((prev) => (prev.open ? { ...prev, open: false } : prev));
      } else {
        setLightboxImage(null);
      }
    }, [editor, readOnly, closeSlash]);

    // Reload content only when noteKey changes (switching notes, restoring draft, or switching back from source)
    useEffect(() => {
      if (!editor) return;
      if (lastLoadedKeyRef.current === noteKey) return;
      lastLoadedKeyRef.current = noteKey;
      suppressUpdateRef.current = true;
      editor.commands.setContent(initialMarkdown, { contentType: 'markdown' });
      suppressUpdateRef.current = false;
      closeSlash();
      setTablePos(null);
      setLightboxImage(null);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }, [editor, noteKey, initialMarkdown, closeSlash]);

    // Reposition table floating bar on scroll
    const handleScroll = useCallback(() => {
      if (editor) {
        updateTableFloatingPos(editor);
      }
      if (onActiveHeadingChange && scrollContainerRef.current) {
        const container = scrollContainerRef.current;
        const containerTop = container.getBoundingClientRect().top;
        const headingEls = Array.from(
          container.querySelectorAll('.tiptap-editor-prose h1, .tiptap-editor-prose h2, .tiptap-editor-prose h3, .tiptap-editor-prose h4')
        );
        const counts = new Map<string, number>();
        let activeId: string | null = null;
        for (const el of headingEls) {
          const text = (el.textContent || '').trim();
          const base = slugifyHeading(text);
          const count = counts.get(base) || 0;
          counts.set(base, count + 1);
          const id = count === 0 ? base : `${base}-${count}`;
          if (el.getBoundingClientRect().top - containerTop <= 88) {
            activeId = id;
          }
        }
        onActiveHeadingChange(activeId);
      }
    }, [editor, updateTableFloatingPos, onActiveHeadingChange]);

    useImperativeHandle(
      ref,
      () => ({
        scrollToHeading(heading: OutlineHeading) {
          const container = scrollContainerRef.current;
          if (!container) return;
          const headingEls = Array.from(
            container.querySelectorAll('.tiptap-editor-prose h1, .tiptap-editor-prose h2, .tiptap-editor-prose h3, .tiptap-editor-prose h4')
          );
          const counts = new Map<string, number>();
          for (const el of headingEls) {
            const text = (el.textContent || '').trim();
            const base = slugifyHeading(text);
            const count = counts.get(base) || 0;
            counts.set(base, count + 1);
            const id = count === 0 ? base : `${base}-${count}`;
            if (id === heading.id) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              break;
            }
          }
        },
        insertAsset(asset: UploadedAsset) {
          insertUploadedAssets([asset]);
        },
        focus() {
          editorRef.current?.commands.focus();
        },
        getContentElement() {
          return canvasRef.current;
        },
      }),
      [insertUploadedAssets]
    );

    const handleConfirmMath = (latex: string, mode: 'inline' | 'block') => {
      if (!editor) return;
      if (mathModal.isNew) {
        if (mode === 'block') {
          editor
            .chain()
            .focus()
            .insertContent([{ type: 'mathBlock', attrs: { latex } }, { type: 'paragraph' }])
            .run();
        } else {
          editor
            .chain()
            .focus()
            .insertContent({ type: 'mathInline', attrs: { latex } })
            .run();
        }
      } else if (typeof mathModal.pos === 'number') {
        editor
          .chain()
          .focus()
          .command(({ tr }) => {
            const node = tr.doc.nodeAt(mathModal.pos!);
            if (node) {
              tr.setNodeMarkup(mathModal.pos!, undefined, { ...node.attrs, latex });
            }
            return true;
          })
          .run();
      }
      setMathModal((prev) => ({ ...prev, open: false }));
    };

    const handleDeleteMath = () => {
      if (!editor || typeof mathModal.pos !== 'number') return;
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(mathModal.pos!);
          if (node) {
            tr.delete(mathModal.pos!, mathModal.pos! + node.nodeSize);
          }
          return true;
        })
        .run();
      setMathModal((prev) => ({ ...prev, open: false }));
    };

    const handleConfirmHtml = (code: string) => {
      if (!editor || typeof htmlModal.pos !== 'number') return;
      const targetPos = htmlModal.pos;
      const attrKey = htmlModal.kind === 'css' ? 'css' : 'html';
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(targetPos);
          if (node) {
            if (!code) {
              tr.delete(targetPos, targetPos + node.nodeSize);
            } else {
              tr.setNodeMarkup(targetPos, undefined, { ...node.attrs, [attrKey]: code });
            }
          }
          return true;
        })
        .run();
      setHtmlModal((prev) => ({ ...prev, open: false }));
    };

    const handleDeleteHtml = () => {
      if (!editor || typeof htmlModal.pos !== 'number') return;
      const targetPos = htmlModal.pos;
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(targetPos);
          if (node) {
            tr.delete(targetPos, targetPos + node.nodeSize);
          }
          return true;
        })
        .run();
      setHtmlModal((prev) => ({ ...prev, open: false }));
    };

    const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
      if (!readOnlyRef.current) return;
      const target = e.target;
      if (target instanceof HTMLImageElement) {
        const src = target.currentSrc || target.getAttribute('src') || '';
        if (src) {
          e.preventDefault();
          e.stopPropagation();
          setLightboxImage({
            src,
            alt: target.getAttribute('alt') || '',
          });
        }
      }
    }, []);

    return (
      <div
        className="print-wysiwyg-shell flex-1 min-h-0 flex flex-col relative overflow-hidden bg-paper-bg"
        onDragOver={(e) => {
          if (readOnly) return;
          if (e.dataTransfer?.types.includes('Files')) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (readOnly) return;
          if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragOver(false);
          }
        }}
        onDrop={(e) => {
          if (readOnly) return;
          setDragOver(false);
          const dtFiles = e.dataTransfer?.files;
          if (!dtFiles || dtFiles.length === 0) return;
          const files = Array.from(dtFiles).filter(
            (f) => f.type.startsWith('image/') || f.type === 'video/mp4'
          );
          if (files.length > 0 && e.target === e.currentTarget) {
            e.preventDefault();
            void processFiles(files);
          }
        }}
      >
        {/* Yuque-style top formatting toolbar (hidden in Reading Mode & PDF Print) */}
        {!readOnly && (
          <div className="print:hidden shrink-0">
            <EditorToolbar
              editor={editor}
              uploading={uploading}
              onTriggerImageUpload={() => imageInputRef.current?.click()}
              onTriggerVideoUpload={() => videoInputRef.current?.click()}
              onOpenNewMath={() =>
                setMathModal({ open: true, mode: 'block', initialLatex: '', isNew: true })
              }
            />
          </div>
        )}

        {/* Hidden file inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            void processFiles(files);
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4"
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            void processFiles(files);
          }}
        />

        {/* Uploading inline subtle banner */}
        {!readOnly && uploading && (
          <div className="print:hidden px-4 py-1.5 bg-paper-accent-soft border-b border-paper-border flex items-center justify-center gap-2 text-[12.5px] text-paper-accent shrink-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>正在上传媒体文件至 Google Drive assets 目录…</span>
          </div>
        )}

        {/* Single-column warm-paper reading / writing canvas */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className={`print-scroll-container flex-1 min-h-0 overflow-y-auto px-5 sm:px-10 ${
            readOnly ? 'py-9 sm:py-12' : 'py-8 sm:py-10'
          }`}
        >
          <EditorReadOnlyContext.Provider value={readOnly}>
            <div
              ref={canvasRef}
              onClick={handleCanvasClick}
              className={`print-canvas max-w-[74ch] mx-auto ${HTML_SCOPE_CLASS} ${readOnly ? 'tiptap-readonly' : ''}`}
            >
              {/* Print-only document header (Note title, optional folder path & export date) */}
              {printHeader && (
                <header className="hidden print:block print-doc-header">
                  {printHeader.breadcrumb && (
                    <div className="print-doc-breadcrumb">{printHeader.breadcrumb}</div>
                  )}
                  <div className="print-doc-title-row">
                    <h1 className="print-doc-title">{printHeader.title}</h1>
                    <time className="print-doc-date">导出日期：{printHeader.date}</time>
                  </div>
                </header>
              )}
              <EditorContent editor={editor} />
            </div>
          </EditorReadOnlyContext.Provider>
        </div>

        {/* Drag-and-drop overlay */}
        {!readOnly && dragOver && (
          <div className="print:hidden pointer-events-none absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-paper-accent bg-paper-accent-soft/75 flex flex-col items-center justify-center gap-2 text-paper-accent backdrop-blur-[1px]">
            <Upload className="w-7 h-7" />
            <span className="text-sm font-medium">松开即可上传图片或 MP4 视频</span>
            <span className="text-xs opacity-80">单文件上限 20MB，自动存入 assets 目录</span>
          </div>
        )}

        {/* Slash command floating menu */}
        {!readOnly && (
          <div className="print:hidden">
            <SlashCommandMenu
              open={slashState.open}
              items={filteredCommands}
              selectedIndex={slashState.selectedIndex}
              position={slashState.position}
              onSelect={executeSlashCommand}
              onHover={(index) => updateSlash({ ...slashStateRef.current, selectedIndex: index })}
            />
          </div>
        )}

        {/* Table floating action bar */}
        {!readOnly && (
          <div className="print:hidden">
            <TableFloatingBar editor={editor} position={tablePos} />
          </div>
        )}

        {/* Math live-edit modal */}
        {!readOnly && (
          <div className="print:hidden">
            <MathModal
              open={mathModal.open}
              mode={mathModal.mode}
              initialLatex={mathModal.initialLatex}
              isNew={mathModal.isNew}
              onConfirm={handleConfirmMath}
              onDelete={!mathModal.isNew ? handleDeleteMath : undefined}
              onClose={() => setMathModal((prev) => ({ ...prev, open: false }))}
            />
          </div>
        )}

        {/* HTML / CSS live-edit modal */}
        {!readOnly && (
          <div className="print:hidden">
            <HtmlCodeModal
              open={htmlModal.open}
              kind={htmlModal.kind}
              initialCode={htmlModal.initialCode}
              onConfirm={handleConfirmHtml}
              onDelete={handleDeleteHtml}
              onClose={() => setHtmlModal((prev) => ({ ...prev, open: false }))}
            />
          </div>
        )}

        {/* Fullscreen image preview lightbox (Reading Mode) */}
        <div className="print:hidden">
          <ImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
        </div>
      </div>
    );
  }
);
