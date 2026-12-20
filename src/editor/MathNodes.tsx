import { InputRule, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { useEffect, useRef } from 'react';

export interface MathEditPayload {
  kind: 'inline' | 'block';
  latex: string;
  getPos: () => number | undefined;
}

export interface MathExtensionOptions {
  onEditMath?: (payload: MathEditPayload) => void;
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
  const latex = (node.attrs.latex as string) || '';
  const options = extension.options as MathExtensionOptions;

  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        options.onEditMath?.({ kind: 'inline', latex, getPos });
      }}
      title="点击编辑公式"
      className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md cursor-pointer transition-colors align-middle ${
        selected
          ? 'bg-paper-accent-soft ring-1 ring-paper-accent/50'
          : 'hover:bg-paper-hover'
      }`}
    >
      <MathRender latex={latex} displayMode={false} />
    </NodeViewWrapper>
  );
}

function MathBlockView({ node, getPos, selected, extension }: NodeViewProps) {
  const latex = (node.attrs.latex as string) || '';
  const options = extension.options as MathExtensionOptions;

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        options.onEditMath?.({ kind: 'block', latex, getPos });
      }}
      title="点击编辑 LaTeX 块级公式"
      className={`tiptap-math-block my-4 px-5 py-4 rounded-xl border text-center overflow-x-auto cursor-pointer transition-colors ${
        selected
          ? 'border-paper-accent bg-paper-accent-soft/40 ring-2 ring-paper-accent/20'
          : 'border-paper-border bg-paper-elevated hover:border-paper-accent/50'
      }`}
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
        find: /(?:^|[^$\\])\$([^\s$](?:[^$\n]*?[^\s$])?)\$$/,
        handler: ({ state, range, match }) => {
          const full = match[0];
          const latex = match[1];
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
    start: (src: string) => src.indexOf('$'),
    tokenize(src: string) {
      if (src.startsWith('$$')) return undefined;
      const match = src.match(/^\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/);
      if (!match) return undefined;
      return {
        type: 'mathInline',
        raw: match[0],
        latex: match[1].trim(),
      };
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
    return `$${node.attrs?.latex || ''}$`;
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

  markdownTokenName: 'mathBlock',

  markdownTokenizer: {
    name: 'mathBlock',
    level: 'block',
    start: (src: string) => src.indexOf('$$'),
    tokenize(src: string) {
      const match = src.match(/^\$\$([\s\S]+?)\$\$(?:\s*\n|$)/);
      if (!match) return undefined;
      return {
        type: 'mathBlock',
        raw: match[0],
        latex: match[1].trim(),
      };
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
    const expr = (node.attrs?.latex || '').trim();
    return `$$\n${expr}\n$$`;
  },
});
