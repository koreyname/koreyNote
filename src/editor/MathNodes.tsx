import { InputRule, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { useEffect, useRef } from 'react';
import { useEditorReadOnly } from './EditorReadOnlyContext';

export interface MathEditPayload {
  kind: 'inline' | 'block';
  latex: string;
  getPos: () => number | undefined;
}

export interface MathExtensionOptions {
  onEditMath?: (payload: MathEditPayload) => void;
}

const MATH_ENV_NAMES =
  'matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|cases|align\\*?|equation\\*?|gather\\*?|split|array';

const BLOCK_DOUBLE_DOLLAR_RE = /^[ \t]*\$\$([\s\S]+?)\$\$[ \t]*(?:\r?\n|$)/;
const BLOCK_BRACKET_RE = /^[ \t]*\\\[([\s\S]+?)\\\][ \t]*(?:\r?\n|$)/;
const BLOCK_MULTILINE_DOLLAR_RE =
  /^[ \t]*\$(?!\$)((?:(?!\n[ \t]*\n)[^$])*\n(?:(?!\n[ \t]*\n)[^$])*)\$[ \t]*(?:\r?\n|$)/;
const BLOCK_RAW_ENV_RE = new RegExp(
  `^[ \\t]*(\\\\begin\\{(${MATH_ENV_NAMES})\\}[\\s\\S]+?\\\\end\\{\\2\\})[ \\t]*(?:\\r?\\n|$)`
);

const INLINE_DOUBLE_DOLLAR_RE = /^\$\$([\s\S]+?)\$\$/;
const INLINE_PAREN_RE = /^\\\(([\s\S]+?)\\\)/;
const INLINE_DOLLAR_RE = /^\$(?!\$)([^\n$]+?)\$/;

function looksLikeMath(expr: string, after = ''): boolean {
  const trimmed = expr.trim();
  if (!trimmed) return false;

  const isCurrencyRange = /^\d[\d.,]*\s*[-–—~～]$/.test(trimmed);
  const hasStrongMathSyntax = !isCurrencyRange && /[\\=^_{}+\-*/<>]/.test(trimmed);
  if (hasStrongMathSyntax) return true;

  const followedByDigit = /^\d/.test(after);
  // Avoid matching plain currency spans like "$5 for apples and $10", "共 $50，实付 $10", "$5-$10"
  if (
    /^\d[\d.,]*(?:\s|[,，。；;、）)\]】()~～\-–—])/.test(trimmed) ||
    isCurrencyRange ||
    (followedByDigit && (/\s/.test(trimmed) || /^\d/.test(trimmed)))
  ) {
    return false;
  }

  return true;
}

function looksLikeBlockMath(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed) return false;
  // Multiline single-$ blocks must contain at least one LaTeX/math signal
  return /[\\=^_{}&+\-*/<>]/.test(trimmed);
}

function MathRender({ latex, displayMode }: { latex: string; displayMode: boolean }) {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const expr = latex.trim();
    if (!expr) {
      el.textContent = displayMode ? '点击输入 LaTeX 公式' : '公式';
      return;
    }
    try {
      katex.render(expr, el, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      el.textContent = expr;
    }
  }, [latex, displayMode]);

  return <span ref={ref} />;
}

function MathInlineView({ node, getPos, selected, extension }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const latex = (node.attrs.latex as string) || '';
  const options = extension.options as MathExtensionOptions;

  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      onClick={
        readOnly
          ? undefined
          : (e: React.MouseEvent) => {
              e.stopPropagation();
              options.onEditMath?.({ kind: 'inline', latex, getPos });
            }
      }
      title={readOnly ? undefined : '点击编辑公式'}
      className={
        readOnly
          ? 'inline-flex items-center px-0.5 align-middle'
          : `inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md cursor-pointer transition-colors align-middle ${
              selected
                ? 'bg-paper-accent-soft ring-1 ring-paper-accent/50'
                : 'hover:bg-paper-hover'
            }`
      }
    >
      <MathRender latex={latex} displayMode={false} />
    </NodeViewWrapper>
  );
}

function MathBlockView({ node, getPos, selected, extension }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const latex = (node.attrs.latex as string) || '';
  const options = extension.options as MathExtensionOptions;

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      onClick={
        readOnly
          ? undefined
          : (e: React.MouseEvent) => {
              e.stopPropagation();
              options.onEditMath?.({ kind: 'block', latex, getPos });
            }
      }
      title={readOnly ? undefined : '点击编辑 LaTeX 块级公式'}
      className={
        readOnly
          ? 'tiptap-math-block my-4 px-5 py-4 rounded-xl border border-paper-border bg-paper-elevated text-center overflow-x-auto'
          : `tiptap-math-block my-4 px-5 py-4 rounded-xl border text-center overflow-x-auto cursor-pointer transition-colors ${
              selected
                ? 'border-paper-accent bg-paper-accent-soft/40 ring-2 ring-paper-accent/20'
                : 'border-paper-border bg-paper-elevated hover:border-paper-accent/50'
            }`
      }
    >
      <MathRender latex={latex} displayMode={true} />
    </NodeViewWrapper>
  );
}

export const MathInline = Node.create<MathExtensionOptions>({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      onEditMath: undefined,
    };
  },

  addAttributes() {
    return {
      latex: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-math-inline]',
        getAttrs: (el) => ({
          latex: el instanceof HTMLElement ? el.getAttribute('data-latex') || '' : '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', { 'data-math-inline': 'true', 'data-latex': HTMLAttributes.latex || '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathInlineView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /(?:^|[^$\\])\$([^\n$]+?)\$$/,
        handler: ({ state, range, match }) => {
          const full = match[0];
          const latex = (match[1] || '').trim();
          if (!looksLikeMath(latex)) return null;
          const offset = full.startsWith('$') ? 0 : 1;
          const start = range.from + offset;
          const node = this.type.create({ latex });
          state.tr.replaceWith(start, range.to, node);
        },
      }),
    ];
  },

  markdownTokenName: 'mathInline',

  markdownTokenizer: {
    name: 'mathInline',
    level: 'inline',
    start: (src: string) => {
      const idxDollar = src.indexOf('$');
      const idxParen = src.indexOf('\\(');
      if (idxDollar === -1) return idxParen;
      if (idxParen === -1) return idxDollar;
      return Math.min(idxDollar, idxParen);
    },
    tokenize(src: string) {
      // 1. Mid-paragraph $$...$$
      const doubleMatch = src.match(INLINE_DOUBLE_DOLLAR_RE);
      if (doubleMatch && doubleMatch[1].trim()) {
        return {
          type: 'mathInline',
          raw: doubleMatch[0],
          latex: doubleMatch[1].trim(),
        };
      }

      // 2. LaTeX \( ... \) inline delimiter
      const parenMatch = src.match(INLINE_PAREN_RE);
      if (parenMatch && parenMatch[1].trim()) {
        return {
          type: 'mathInline',
          raw: parenMatch[0],
          latex: parenMatch[1].trim(),
        };
      }

      // 3. Single $ ... $ (supports optional spaces like "$ \mathbf{a} $" and trailing digits like "${\phi} $3 维")
      const singleMatch = src.match(INLINE_DOLLAR_RE);
      if (singleMatch && looksLikeMath(singleMatch[1], src.slice(singleMatch[0].length))) {
        return {
          type: 'mathInline',
          raw: singleMatch[0],
          latex: singleMatch[1].trim(),
        };
      }

      return undefined;
    },
  },

  parseMarkdown(token) {
    return {
      type: 'mathInline',
      attrs: {
        latex: (token as { latex?: string }).latex || '',
      },
    };
  },

  renderMarkdown(node) {
    return `$${String(node.attrs?.latex || '').trim()}$`;
  },
});

export const MathBlock = Node.create<MathExtensionOptions>({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      onEditMath: undefined,
    };
  },

  addAttributes() {
    return {
      latex: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-math-block]',
        getAttrs: (el) => ({
          latex: el instanceof HTMLElement ? el.getAttribute('data-latex') || '' : '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', { 'data-math-block': 'true', 'data-latex': HTMLAttributes.latex || '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$(.+?)\$\$$/,
        handler: ({ state, range, match }) => {
          const latex = (match[1] || '').trim();
          if (!latex) return null;
          const node = this.type.create({ latex });
          state.tr.replaceWith(range.from, range.to, node);
        },
      }),
    ];
  },

  markdownTokenName: 'mathBlock',

  markdownTokenizer: {
    name: 'mathBlock',
    level: 'block',
    start: (src: string) => {
      const lineStartRe = new RegExp(
        `(?:^|\\n)([ \\t]*(?:\\$\\$|\\\\\\[|\\\\begin\\{(?:${MATH_ENV_NAMES})\\}|\\$(?!\\$)))`,
        'g'
      );
      let m: RegExpExecArray | null;
      while ((m = lineStartRe.exec(src)) !== null) {
        const candidateStart = m.index + (src[m.index] === '\n' ? 1 : 0);
        const slice = src.slice(candidateStart);
        if (
          BLOCK_DOUBLE_DOLLAR_RE.test(slice) ||
          BLOCK_BRACKET_RE.test(slice) ||
          BLOCK_RAW_ENV_RE.test(slice) ||
          (BLOCK_MULTILINE_DOLLAR_RE.test(slice) &&
            looksLikeBlockMath(slice.match(BLOCK_MULTILINE_DOLLAR_RE)?.[1] || ''))
        ) {
          return candidateStart;
        }
      }
      return -1;
    },
    tokenize(src: string) {
      // 1. Standard $$ ... $$ block (allows leading/trailing spaces)
      const doubleMatch = src.match(BLOCK_DOUBLE_DOLLAR_RE);
      if (doubleMatch && doubleMatch[1].trim()) {
        return {
          type: 'mathBlock',
          raw: doubleMatch[0],
          latex: doubleMatch[1].trim(),
        };
      }

      // 2. LaTeX \[ ... \] display math block
      const bracketMatch = src.match(BLOCK_BRACKET_RE);
      if (bracketMatch && bracketMatch[1].trim()) {
        return {
          type: 'mathBlock',
          raw: bracketMatch[0],
          latex: bracketMatch[1].trim(),
        };
      }

      // 3. Multi-line single $ ... $ block (prevents '=' lines from becoming Setext headings
      //    and preserves matrix line breaks '\\' from Markdown escaping)
      const multiDollarMatch = src.match(BLOCK_MULTILINE_DOLLAR_RE);
      if (multiDollarMatch && looksLikeBlockMath(multiDollarMatch[1])) {
        return {
          type: 'mathBlock',
          raw: multiDollarMatch[0],
          latex: multiDollarMatch[1].trim(),
        };
      }

      // 4. Bare \begin{bmatrix}...\end{bmatrix} (or matrix/cases/align/equation...) block
      const envMatch = src.match(BLOCK_RAW_ENV_RE);
      if (envMatch && envMatch[1].trim()) {
        return {
          type: 'mathBlock',
          raw: envMatch[0],
          latex: envMatch[1].trim(),
        };
      }

      return undefined;
    },
  },

  parseMarkdown(token) {
    return {
      type: 'mathBlock',
      attrs: {
        latex: (token as { latex?: string }).latex || '',
      },
    };
  },

  renderMarkdown(node) {
    const expr = String(node.attrs?.latex || '').trim();
    return `$$\n${expr}\n$$`;
  },
});
