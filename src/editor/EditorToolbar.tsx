import type { Editor } from '@tiptap/react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  FileCode2,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Sigma,
  Strikethrough,
  Table,
  Video,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface EditorToolbarProps {
  editor: Editor | null;
  uploading: boolean;
  onTriggerImageUpload: () => void;
  onTriggerVideoUpload: () => void;
  onOpenNewMath: () => void;
}

const HEADING_OPTIONS = [
  { label: '正文', level: 0 as const },
  { label: '一级标题', level: 1 as const },
  { label: '二级标题', level: 2 as const },
  { label: '三级标题', level: 3 as const },
];

export function EditorToolbar({
  editor,
  uploading,
  onTriggerImageUpload,
  onTriggerVideoUpload,
  onOpenNewMath,
}: EditorToolbarProps) {
  const [headingOpen, setHeadingOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!headingOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setHeadingOpen(false);
      }
    };
    const onClose = () => setHeadingOpen(false);
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', onClose);
    };
  }, [headingOpen]);

  if (!editor) return null;

  const activeHeadingLevel = editor.isActive('heading', { level: 1 })
    ? 1
    : editor.isActive('heading', { level: 2 })
      ? 2
      : editor.isActive('heading', { level: 3 })
        ? 3
        : 0;

  const activeHeadingLabel =
    HEADING_OPTIONS.find((item) => item.level === activeHeadingLevel)?.label || '正文';

  const btnClass = (active = false) =>
    `inline-flex items-center justify-center h-7 w-7 rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper-accent/40 ${
      active
        ? 'bg-paper-accent-soft text-paper-accent'
        : 'text-paper-muted hover:text-paper-ink hover:bg-paper-hover'
    }`;

  const toggleHeadingMenu = () => {
    if (!headingOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPos({
        top: rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 140)),
      });
    }
    setHeadingOpen((v) => !v);
  };

  return (
    <div
      role="toolbar"
      aria-label="格式工具栏"
      onScroll={() => headingOpen && setHeadingOpen(false)}
      className="h-10 px-2.5 sm:px-3 border-b border-paper-border bg-paper-bg flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x shrink-0"
    >
      {/* Heading dropdown */}
      <div className="relative shrink-0" ref={dropdownRef}>
        <button
          ref={buttonRef}
          type="button"
          onClick={toggleHeadingMenu}
          aria-haspopup="menu"
          aria-expanded={headingOpen}
          className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[12.5px] font-medium text-paper-ink hover:bg-paper-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{activeHeadingLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 text-paper-faint" />
        </button>

        {headingOpen && (
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-50 w-[132px] py-1 rounded-xl bg-paper-elevated border border-paper-border shadow-md animate-fade-slide-in"
          >
            {HEADING_OPTIONS.map((opt) => {
              const isSelected = activeHeadingLevel === opt.level;
              return (
                <button
                  key={opt.level}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (opt.level === 0) {
                      editor.chain().focus().setParagraph().run();
                    } else {
                      editor.chain().focus().toggleHeading({ level: opt.level }).run();
                    }
                    setHeadingOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    opt.level === 1
                      ? 'font-serif text-[15px] font-semibold'
                      : opt.level === 2
                        ? 'font-serif text-[14px] font-semibold'
                        : opt.level === 3
                          ? 'text-[13px] font-semibold'
                          : 'text-[13px]'
                  } ${
                    isSelected
                      ? 'bg-paper-accent-soft text-paper-accent'
                      : 'text-paper-ink hover:bg-paper-hover'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <span className="w-px h-4 bg-paper-border mx-1 shrink-0" aria-hidden="true" />

      {/* Text marks */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        title="加粗（Ctrl+B）"
        aria-label="加粗"
        className={btnClass(editor.isActive('bold'))}
      >
        <Bold className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        title="斜体（Ctrl+I）"
        aria-label="斜体"
        className={btnClass(editor.isActive('italic'))}
      >
        <Italic className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        title="删除线"
        aria-label="删除线"
        className={btnClass(editor.isActive('strike'))}
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCode().run()}
        title="行内代码"
        aria-label="行内代码"
        className={btnClass(editor.isActive('code'))}
      >
        <Code className="w-3.5 h-3.5" />
      </button>

      <span className="w-px h-4 bg-paper-border mx-1 shrink-0" aria-hidden="true" />

      {/* Lists & quote */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        title="无序列表"
        aria-label="无序列表"
        className={btnClass(editor.isActive('bulletList'))}
      >
        <List className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        title="有序列表"
        aria-label="有序列表"
        className={btnClass(editor.isActive('orderedList'))}
      >
        <ListOrdered className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleTaskList().run()}
        title="任务列表"
        aria-label="任务列表"
        className={btnClass(editor.isActive('taskList'))}
      >
        <CheckSquare className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        title="引用块"
        aria-label="引用块"
        className={btnClass(editor.isActive('blockquote'))}
      >
        <Quote className="w-3.5 h-3.5" />
      </button>

      <span className="w-px h-4 bg-paper-border mx-1 shrink-0" aria-hidden="true" />

      {/* Blocks */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        title="代码块"
        aria-label="代码块"
        className={btnClass(editor.isActive('codeBlock'))}
      >
        <FileCode2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() =>
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
        title="插入表格"
        aria-label="插入表格"
        className={btnClass(editor.isActive('table'))}
      >
        <Table className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onOpenNewMath}
        title="插入 LaTeX 公式"
        aria-label="插入数学公式"
        className={btnClass(false)}
      >
        <Sigma className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="分割线"
        aria-label="分割线"
        className={btnClass(false)}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>

      <span className="w-px h-4 bg-paper-border mx-1 shrink-0" aria-hidden="true" />

      {/* Media upload */}
      <button
        type="button"
        onClick={onTriggerImageUpload}
        disabled={uploading}
        title="上传图片（PNG / JPG，≤ 20MB）"
        className="h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {uploading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-paper-accent" />
        ) : (
          <ImagePlus className="w-3.5 h-3.5" />
        )}
        <span className="hidden sm:inline">图片</span>
      </button>
      <button
        type="button"
        onClick={onTriggerVideoUpload}
        disabled={uploading}
        title="上传视频（MP4，≤ 20MB）"
        className="h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Video className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">视频</span>
      </button>
    </div>
  );
}
