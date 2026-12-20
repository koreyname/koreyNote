import { Code2, Paintbrush, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  HTML_SCOPE_CLASS,
  sanitizeAndScopeCss,
  sanitizeHtmlToFragment,
} from '../utils/htmlSanitizer';

export interface HtmlEditPayload {
  kind: 'html' | 'css';
  code: string;
  getPos: () => number | undefined;
}

interface HtmlCodeModalProps {
  open: boolean;
  kind: 'html' | 'css';
  initialCode: string;
  onConfirm: (code: string) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function HtmlCodeModal({
  open,
  kind,
  initialCode,
  onConfirm,
  onDelete,
  onClose,
}: HtmlCodeModalProps) {
  const [code, setCode] = useState(initialCode);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const styleRef = useRef<HTMLStyleElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setCode(initialCode);
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 30);
    }
  }, [open, initialCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Live sanitized preview for HTML blocks
  useEffect(() => {
    if (!open || kind !== 'html') return;
    const el = previewRef.current;
    if (!el) return;
    const { fragment, scopedCss } = sanitizeHtmlToFragment(code);
    el.replaceChildren(fragment);
    if (styleRef.current) {
      styleRef.current.textContent = scopedCss;
    }
  }, [open, kind, code]);

  if (!open) return null;

  const isCss = kind === 'css';
  const scopedPreviewCss = isCss ? sanitizeAndScopeCss(code) : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isCss ? '编辑自定义 CSS 样式表' : '编辑 HTML/CSS 卡片源码'}
      className="fixed inset-0 z-50 bg-black/45 dark:bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-4 animate-fade-slide-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl border border-paper-border bg-paper-elevated shadow-xl flex flex-col overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-paper-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-paper-ink">
            {isCss ? (
              <Paintbrush className="w-4 h-4 text-paper-accent" />
            ) : (
              <Code2 className="w-4 h-4 text-paper-accent" />
            )}
            <h2 className="text-[15px] font-semibold">
              {isCss ? '编辑文档 CSS 样式表' : '编辑 HTML / CSS 区块'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-lg text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="html-code-textarea"
                className="text-[12.5px] font-medium text-paper-muted"
              >
                {isCss ? 'CSS 规则（自动限定作用于当前笔记画布）' : 'HTML / 内联 CSS 源码'}
              </label>
              <span className="text-[11.5px] text-paper-faint">
                Ctrl+Enter / Cmd+Enter 确认
              </span>
            </div>
            <textarea
              id="html-code-textarea"
              ref={textareaRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  onConfirm(code.trim());
                }
              }}
              spellCheck={false}
              rows={isCss ? 10 : 8}
              placeholder={
                isCss
                  ? '.hero { background: linear-gradient(135deg, #1e3a8a, #2563eb); color: #fff; }'
                  : '<div style="background: #f8fafc; padding: 20px; border-radius: 12px;">...</div>'
              }
              className="w-full rounded-xl border border-paper-border bg-[var(--code-bg)] px-3.5 py-3 font-mono text-[13px] leading-[1.65] text-paper-ink placeholder:text-paper-faint focus:outline-none focus:ring-2 focus:ring-paper-accent/35 resize-y"
            />
          </div>

          {!isCss ? (
            <div>
              <p className="text-[12.5px] font-medium text-paper-muted mb-1.5">实时效果预览</p>
              <div className="rounded-xl border border-paper-border bg-paper-bg p-4 overflow-x-auto">
                <style ref={styleRef} />
                <div ref={previewRef} className={`${HTML_SCOPE_CLASS} tiptap-html-css-content`} />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-paper-border bg-paper-bg px-3.5 py-2.5 text-[12px] text-paper-muted">
              已启用安全作用域隔离：{scopedPreviewCss ? '样式规则合法，将作用于当前笔记内容区。' : '当前暂无有效 CSS 规则。'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-paper-border flex items-center justify-between gap-3 shrink-0 bg-paper-bg/60">
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="h-8 px-3 rounded-lg text-[12.5px] text-[var(--danger)] hover:bg-[var(--danger-soft)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>移除该区块</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg border border-paper-border bg-paper-elevated text-[13px] text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => onConfirm(code.trim())}
              className="h-8 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[13px] font-medium hover:bg-paper-accent-hover transition-colors cursor-pointer"
            >
              应用修改
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
