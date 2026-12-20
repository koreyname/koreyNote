import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { ExternalLink, Trash2, Video } from 'lucide-react';
import { useEditorReadOnly } from './EditorReadOnlyContext';

function sanitizeVideoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function VideoEmbedView({ node, deleteNode, selected }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const safeSrc = sanitizeVideoUrl(node.attrs.src);
  const title = (node.attrs.title as string) || '嵌入视频';

  return (
    <NodeViewWrapper
      className={`tiptap-video-block my-5 rounded-xl border transition-colors overflow-hidden bg-paper-elevated ${
        !readOnly && selected ? 'border-paper-accent ring-2 ring-paper-accent/25 print:ring-0 print:border-paper-border' : 'border-paper-border'
      }`}
      contentEditable={false}
    >
      <div className="flex items-center justify-between px-3.5 py-2 bg-[var(--code-header)] border-b border-paper-border text-xs text-paper-muted select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <Video className="w-3.5 h-3.5 text-paper-accent shrink-0" />
          <span className="truncate">{title}</span>
        </div>
        <div className="print:hidden flex items-center gap-1 shrink-0">
          {safeSrc && (
            <a
              href={safeSrc}
              target="_blank"
              rel="noopener noreferrer"
              title="在新窗口打开视频"
              className="p-1 rounded-md hover:bg-paper-hover hover:text-paper-ink transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={deleteNode}
              title="移除视频"
              aria-label="移除视频"
              className="p-1 rounded-md hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {safeSrc ? (
        <>
          <div className="print:hidden bg-black/5 dark:bg-black/30">
            <iframe
              src={safeSrc}
              title={title}
              width="100%"
              height="420"
              className="block w-full rounded-b-lg border-0"
              allow="autoplay"
              allowFullScreen
            />
          </div>
          <div className="hidden print:block px-3.5 py-2.5 text-[12px] text-paper-muted break-all">
            <span>嵌入视频链接：</span>
            <a href={safeSrc} className="underline">
              {safeSrc}
            </a>
          </div>
        </>
      ) : (
        <div className="h-32 flex items-center justify-center text-sm text-paper-faint">
          视频地址无效
        </div>
      )}
    </NodeViewWrapper>
  );
}

const IFRAME_BLOCK_REGEX = /^<iframe\b([^>]*)>\s*<\/iframe>(?:\s*\n|$)/i;

function extractAttr(attrs: string, name: string): string {
  const re = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = attrs.match(re);
  if (!match) return '';
  return (match[1] ?? match[2] ?? match[3] ?? '').trim();
}

export const VideoEmbed = Node.create({
  name: 'videoEmbed',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: '' },
      title: { default: '嵌入视频' },
      height: { default: '420' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'iframe[src]',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          const src = sanitizeVideoUrl(el.getAttribute('src'));
          if (!src) return false;
          return {
            src,
            title: el.getAttribute('title') || '嵌入视频',
            height: el.getAttribute('height') || '420',
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const safeSrc = sanitizeVideoUrl(HTMLAttributes.src);
    return [
      'iframe',
      mergeAttributes({
        src: safeSrc,
        width: '100%',
        height: HTMLAttributes.height || '420',
        class: 'rounded-lg border',
        allow: 'autoplay',
        allowfullscreen: 'true',
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VideoEmbedView);
  },

  markdownTokenName: 'videoEmbed',

  markdownTokenizer: {
    name: 'videoEmbed',
    level: 'block',
    start: (src: string) => src.search(/<iframe\b/i),
    tokenize(src: string) {
      const match = src.match(IFRAME_BLOCK_REGEX);
      if (!match) return undefined;
      const srcUrl = sanitizeVideoUrl(extractAttr(match[1], 'src'));
      if (!srcUrl) return undefined;
      const title = extractAttr(match[1], 'title') || '嵌入视频';
      const height = extractAttr(match[1], 'height') || '420';
      return {
        type: 'videoEmbed',
        raw: match[0],
        src: srcUrl,
        title,
        height,
      };
    },
  },

  parseMarkdown(token) {
    return {
      type: 'videoEmbed',
      attrs: {
        src: sanitizeVideoUrl((token as { src?: string }).src),
        title: (token as { title?: string }).title || '嵌入视频',
        height: (token as { height?: string }).height || '420',
      },
    };
  },

  renderMarkdown(node) {
    const safeSrc = sanitizeVideoUrl(node.attrs?.src);
    if (!safeSrc) return '';
    return `<iframe src="${safeSrc}" width="100%" height="420" class="rounded-lg border" allow="autoplay" allowfullscreen></iframe>`;
  },
});
