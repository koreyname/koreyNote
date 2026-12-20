import type { Editor } from '@tiptap/react';
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns2,
  Rows2,
  TableProperties,
  Trash2,
} from 'lucide-react';

interface TableFloatingBarProps {
  editor: Editor | null;
  position: { top: number; left: number } | null;
}

export function TableFloatingBar({ editor, position }: TableFloatingBarProps) {
  if (!editor || !position || !editor.isActive('table')) return null;

  const btn =
    'h-7 px-1.5 rounded-md inline-flex items-center gap-1 text-[11.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <div
      role="toolbar"
      aria-label="表格操作条"
      style={{ top: position.top, left: position.left }}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-40 flex items-center gap-0.5 px-1.5 py-1 max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar rounded-xl bg-paper-elevated border border-paper-border shadow-md animate-fade-slide-in"
    >
      <button
        type="button"
        className={btn}
        title="在上方插入行"
        onClick={() => editor.chain().focus().addRowBefore().run()}
      >
        <ArrowUpToLine className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">上插行</span>
      </button>
      <button
        type="button"
        className={btn}
        title="在下方插入行"
        onClick={() => editor.chain().focus().addRowAfter().run()}
      >
        <ArrowDownToLine className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">下插行</span>
      </button>
      <button
        type="button"
        className={btn}
        title="删除当前行"
        onClick={() => editor.chain().focus().deleteRow().run()}
      >
        <Rows2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">删行</span>
      </button>

      <span className="w-px h-4 bg-paper-border mx-0.5 shrink-0" aria-hidden="true" />

      <button
        type="button"
        className={btn}
        title="在左侧插入列"
        onClick={() => editor.chain().focus().addColumnBefore().run()}
      >
        <ArrowLeftToLine className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">左插列</span>
      </button>
      <button
        type="button"
        className={btn}
        title="在右侧插入列"
        onClick={() => editor.chain().focus().addColumnAfter().run()}
      >
        <ArrowRightToLine className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">右插列</span>
      </button>
      <button
        type="button"
        className={btn}
        title="删除当前列"
        onClick={() => editor.chain().focus().deleteColumn().run()}
      >
        <Columns2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">删列</span>
      </button>

      <span className="w-px h-4 bg-paper-border mx-0.5 shrink-0" aria-hidden="true" />

      <button
        type="button"
        className={btn}
        title="切换表头行"
        onClick={() => editor.chain().focus().toggleHeaderRow().run()}
      >
        <TableProperties className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="删除表格"
        aria-label="删除表格"
        onClick={() => editor.chain().focus().deleteTable().run()}
        className="h-7 px-1.5 rounded-md inline-flex items-center text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors shrink-0 cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
