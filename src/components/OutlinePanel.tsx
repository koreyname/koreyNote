import { ListTree, X } from 'lucide-react';
import type { OutlineHeading } from '../types';

interface OutlinePanelProps {
  headings: OutlineHeading[];
  activeId: string | null;
  onSelect: (heading: OutlineHeading) => void;
  onClose: () => void;
}

export function OutlinePanel({ headings, activeId, onSelect, onClose }: OutlinePanelProps) {
  return (
    <aside
      aria-label="文章大纲目录"
      className="w-[240px] shrink-0 border-l border-paper-border bg-paper-sidebar/95 sm:bg-paper-sidebar/70 flex flex-col h-full overflow-hidden safe-pt safe-pr"
    >
      <div className="h-11 px-3.5 flex items-center justify-between border-b border-paper-border shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-paper-muted whitespace-nowrap">
          <ListTree className="w-3.5 h-3.5" aria-hidden="true" />
          <span>文章大纲</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起大纲"
          title="收起大纲"
          className="p-1 rounded-md text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-3 px-2.5">
        {headings.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-paper-faint leading-relaxed">
            暂无标题结构
            <br />
            使用 # / ## 添加标题后自动生成目录
          </div>
        ) : (
          <nav className="flex flex-col gap-0.5">
            {headings.map((h) => {
              const isActive = activeId === h.id;
              const indentClass =
                h.level === 1
                  ? 'pl-2 font-medium'
                  : h.level === 2
                    ? 'pl-4'
                    : h.level === 3
                      ? 'pl-7 text-[12.5px]'
                      : 'pl-10 text-[12px]';
              return (
                <button
                  key={`${h.id}-${h.line}`}
                  type="button"
                  onClick={() => onSelect(h)}
                  title={h.text}
                  className={`w-full text-left py-1.5 pr-2 rounded-md text-[13px] leading-snug truncate transition-colors cursor-pointer ${indentClass} ${
                    isActive
                      ? 'bg-paper-accent-soft text-paper-accent font-medium'
                      : 'text-paper-muted hover:text-paper-ink hover:bg-paper-hover'
                  }`}
                >
                  {h.text}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div className="px-3.5 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] border-t border-paper-border text-[12px] text-paper-faint tabular-nums shrink-0">
        共 {headings.length} 个标题
      </div>
    </aside>
  );
}
