import katex from 'katex';
import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

interface MathModalProps {
  open: boolean;
  mode: 'inline' | 'block';
  initialLatex: string;
  isNew: boolean;
  onConfirm: (latex: string, mode: 'inline' | 'block') => void;
  onDelete?: () => void;
  onClose: () => void;
}

const QUICK_SNIPPETS = [
  { label: '分数', code: '\\frac{a}{b}' },
  { label: '根号', code: '\\sqrt{x}' },
  { label: '求和', code: '\\sum_{i=1}^{n} i' },
  { label: '积分', code: '\\int_{0}^{1} f(x)\\,dx' },
  { label: '极限', code: '\\lim_{x \\to \\infty}' },
  { label: '上下标', code: 'x_{i}^{2}' },
];

export function MathModal({
  open,
  mode: initialMode,
  initialLatex,
  isNew,
  onConfirm,
  onDelete,
  onClose,
}: MathModalProps) {
  const [latex, setLatex] = useState(initialLatex);
  const [mode, setMode] = useState<'inline' | 'block'>(initialMode);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setLatex(initialLatex);
      setMode(initialMode);
    }
  }, [open, initialLatex, initialMode]);

  useEffect(() => {
    if (!open || !previewRef.current) return;
    const el = previewRef.current;
    const trimmed = latex.trim();
    if (!trimmed) {
      el.textContent = '实时预览区域';
      return;
    }
    try {
      katex.render(trimmed, el, {
        displayMode: mode === 'block',
        throwOnError: false,
        strict: false,
      });
    } catch {
      el.textContent = trimmed;
    }
  }, [open, latex, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleInsertSnippet = (snippet: string) => {
    const ta = inputRef.current;
    if (!ta) {
      setLatex((prev) => `${prev}${snippet}`);
      return;
    }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const next = latex.slice(0, start) + snippet + latex.slice(end);
    setLatex(next);
    window.requestAnimationFrame(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = latex.trim();
    if (!trimmed) return;
    onConfirm(trimmed, mode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 dark:bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="math-modal-title"
        className="w-full max-w-[500px] rounded-2xl bg-paper-elevated border border-paper-border shadow-lg animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-3.5 border-b border-paper-border flex items-center justify-between">
          <h2 id="math-modal-title" className="font-serif text-lg font-semibold text-paper-ink">
            {isNew ? '插入数学公式' : '编辑数学公式'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-lg text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 flex flex-col gap-4">
          {isNew && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-paper-sidebar border border-paper-border w-fit">
              <button
                type="button"
                onClick={() => setMode('block')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'block'
                    ? 'bg-paper-elevated text-paper-ink shadow-xs'
                    : 'text-paper-muted hover:text-paper-ink'
                }`}
              >
                块级公式（$$...$$）
              </button>
              <button
                type="button"
                onClick={() => setMode('inline')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'inline'
                    ? 'bg-paper-elevated text-paper-ink shadow-xs'
                    : 'text-paper-muted hover:text-paper-ink'
                }`}
              >
                行内公式（$...$）
              </button>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="math-latex-input" className="text-[13px] font-medium text-paper-ink">
                LaTeX 源码
              </label>
              <div className="flex items-center gap-1 flex-wrap">
                {QUICK_SNIPPETS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleInsertSnippet(item.code)}
                    className="px-1.5 py-0.5 rounded text-[11.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={inputRef}
              id="math-latex-input"
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
              rows={3}
              autoFocus
              placeholder="例如：E = mc^2 或 \frac{1}{\sqrt{2\pi}}"
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  const trimmed = latex.trim();
                  if (trimmed) onConfirm(trimmed, mode);
                }
              }}
              className="w-full p-3 rounded-lg bg-paper-bg border border-paper-border font-mono text-[13.5px] text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent resize-y"
            />
          </div>

          <div className="rounded-xl bg-paper-bg border border-paper-border px-4 py-4 min-h-[72px] flex items-center justify-center overflow-x-auto">
            <div ref={previewRef} className="text-paper-ink text-[15px]" />
          </div>

          <div className="flex items-center justify-between pt-1">
            {!isNew && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 text-[13px] text-[var(--danger)] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除公式</span>
              </button>
            ) : (
              <span className="text-[12px] text-paper-faint">按 Ctrl+Enter 快速确认</span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-lg border border-paper-border text-[13px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!latex.trim()}
                className="h-9 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[13px] font-medium hover:bg-paper-accent-hover transition-colors cursor-pointer disabled:opacity-50"
              >
                确定
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
