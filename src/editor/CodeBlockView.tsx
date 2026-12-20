import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useEditorReadOnly } from './EditorReadOnlyContext';

const LANGUAGE_OPTIONS = [
  { value: '', label: '纯文本' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'cpp', label: 'C++' },
  { value: 'c', label: 'C' },
  { value: 'java', label: 'Java' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'bash', label: 'Bash / Shell' },
  { value: 'json', label: 'JSON' },
  { value: 'xml', label: 'HTML / XML' },
  { value: 'css', label: 'CSS' },
  { value: 'sql', label: 'SQL' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'yaml', label: 'YAML' },
];

export function CodeBlockView({ node, updateAttributes }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const [copied, setCopied] = useState(false);
  const currentLang = (node.attrs.language as string) || '';

  const normalizedLang =
    currentLang === 'html'
      ? 'xml'
      : currentLang === 'ts'
        ? 'typescript'
        : currentLang === 'js'
          ? 'javascript'
          : currentLang === 'py'
            ? 'python'
            : currentLang === 'sh' || currentLang === 'shell'
              ? 'bash'
              : currentLang === 'c++'
                ? 'cpp'
                : currentLang === 'yml'
                  ? 'yaml'
                  : currentLang;

  const matchedOption = LANGUAGE_OPTIONS.find((opt) => opt.value === normalizedLang);
  const hasOption = Boolean(matchedOption);
  const displayLabel = matchedOption ? matchedOption.label : normalizedLang || '纯文本';

  const handleCopy = useCallback(async () => {
    const text = node.textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [node]);

  return (
    <NodeViewWrapper className="tiptap-code-block my-5 rounded-xl border border-paper-border overflow-hidden bg-[var(--code-bg)]">
      <div
        contentEditable={false}
        className="flex items-center justify-between px-3 py-1.5 bg-[var(--code-header)] border-b border-paper-border text-xs text-paper-muted select-none"
      >
        {readOnly ? (
          <span className="pl-1.5 py-0.5 font-mono text-[12px] text-paper-muted">
            {displayLabel}
          </span>
        ) : (
          <>
            <span className="hidden print:inline pl-1.5 py-0.5 font-mono text-[12px] text-paper-muted">
              {displayLabel}
            </span>
            <div className="relative inline-flex items-center print:hidden">
              <select
                value={normalizedLang}
                onChange={(e) => updateAttributes({ language: e.target.value || null })}
                aria-label="选择代码语言"
                className="appearance-none bg-transparent pl-1.5 pr-6 py-0.5 rounded-md font-mono text-[12px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover focus:outline-none focus:ring-1 focus:ring-paper-accent/50 cursor-pointer transition-colors"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value || 'plain'}
                    value={opt.value}
                    className="bg-paper-elevated text-paper-ink"
                  >
                    {opt.label}
                  </option>
                ))}
                {!hasOption && normalizedLang && (
                  <option value={normalizedLang} className="bg-paper-elevated text-paper-ink">
                    {normalizedLang}
                  </option>
                )}
              </select>
              <ChevronDown
                className="w-3 h-3 pointer-events-none absolute right-1.5 text-paper-faint"
                aria-hidden="true"
              />
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="print:hidden inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md hover:bg-paper-hover hover:text-paper-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-paper-accent" />
              <span className="text-paper-accent">已复制</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>复制</span>
            </>
          )}
        </button>
      </div>
      <pre className="m-0 px-4 py-3.5 overflow-x-auto font-mono text-[13.5px] leading-[1.68] bg-transparent">
        <code className={normalizedLang ? `language-${normalizedLang}` : ''}>
          <NodeViewContent className="contents" />
        </code>
      </pre>
    </NodeViewWrapper>
  );
}
