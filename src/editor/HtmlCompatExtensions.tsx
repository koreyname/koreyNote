import {
  Extension,
  Mark,
  Node,
  markInputRule,
  markPasteRule,
  mergeAttributes,
  type JSONContent,
} from '@tiptap/core';
import Image from '@tiptap/extension-image';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ChevronRight, Code2, Paintbrush } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HtmlEditPayload } from '../components/HtmlCodeModal';
import {
  HTML_SCOPE_CLASS,
  countCssRules,
  sanitizeAndScopeCss,
  sanitizeHtmlToFragment,
  sanitizeInlineStyleString,
} from '../utils/htmlSanitizer';
import { useEditorReadOnly } from './EditorReadOnlyContext';

export interface HtmlBlockExtensionOptions {
  onEditHtml?: (payload: HtmlEditPayload) => void;
}

// ============================================================================
// Security & Style Sanitization Helpers (Strict Allowlist)
// ============================================================================

const SAFE_NAMED_COLORS = new Set([
  'black',
  'white',
  'gray',
  'grey',
  'silver',
  'red',
  'darkred',
  'crimson',
  'coral',
  'salmon',
  'tomato',
  'firebrick',
  'indianred',
  'maroon',
  'orange',
  'darkorange',
  'gold',
  'yellow',
  'olive',
  'green',
  'darkgreen',
  'forestgreen',
  'seagreen',
  'lime',
  'teal',
  'cyan',
  'aqua',
  'blue',
  'darkblue',
  'navy',
  'royalblue',
  'steelblue',
  'dodgerblue',
  'skyblue',
  'indigo',
  'purple',
  'violet',
  'magenta',
  'fuchsia',
  'pink',
  'deeppink',
  'hotpink',
  'brown',
  'chocolate',
  'sienna',
  'peru',
  'tan',
  'slategray',
  'slategrey',
  'dimgray',
  'dimgrey',
  'darkgray',
  'darkgrey',
  'lightgray',
  'lightgrey',
]);

function parseRgbChannels(color: string): [number, number, number, number] | null {
  const lower = color.trim().toLowerCase();
  if (lower === 'black') return [0, 0, 0, 1];
  if (lower === 'white') return [255, 255, 255, 1];

  const hexMatch = lower.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return [r, g, b, a];
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  }

  const rgbMatch = lower.match(
    /^rgba?\(\s*(\d{1,3})\s*(?:,|\s)\s*(\d{1,3})\s*(?:,|\s)\s*(\d{1,3})(?:\s*(?:,|\/)\s*(0|1|0?\.\d+|\d{1,3}%))?\s*\)$/
  );
  if (rgbMatch) {
    const r = Math.min(255, parseInt(rgbMatch[1], 10));
    const g = Math.min(255, parseInt(rgbMatch[2], 10));
    const b = Math.min(255, parseInt(rgbMatch[3], 10));
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = rgbMatch[4].endsWith('%')
        ? parseFloat(rgbMatch[4]) / 100
        : parseFloat(rgbMatch[4]);
    }
    return [r, g, b, a];
  }

  return null;
}

export function sanitizeCssColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (/[;{}<>'"\\]|url\s*\(|expression\s*\(/i.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (SAFE_NAMED_COLORS.has(lower)) return lower;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) {
    return trimmed;
  }
  if (
    /^rgba?\(\s*\d{1,3}%?\s*(?:,\s*\d{1,3}%?\s*){2}(?:,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i.test(
      trimmed
    ) ||
    /^rgba?\(\s*\d{1,3}%?\s+\d{1,3}%?\s+\d{1,3}%?(?:\s*\/\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i.test(
      trimmed
    ) ||
    /^hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return null;
}

/**
 * Treat exported default black / near-black ink (e.g. Yuque's rgb(0, 0, 0), #262626, #333)
 * as unstyled default theme ink so dark mode stays readable and saved Markdown stays clean.
 */
export function isDefaultInkColor(color: string): boolean {
  const channels = parseRgbChannels(color);
  if (!channels) return false;
  const [r, g, b, a] = channels;
  if (a < 0.75) return false;
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  return spread <= 12 && r <= 68 && g <= 68 && b <= 68;
}

export function isDefaultPaperBackground(color: string): boolean {
  const lower = color.trim().toLowerCase();
  if (lower === 'transparent' || lower === 'inherit' || lower === 'initial' || lower === 'none') {
    return true;
  }
  const channels = parseRgbChannels(color);
  if (!channels) return false;
  const [r, g, b, a] = channels;
  if (a <= 0.02) return true;
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  return spread <= 8 && r >= 248 && g >= 248 && b >= 248;
}

export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeDimension(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw <= 4000) {
    return `${Math.round(raw)}px`;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const numMatch = trimmed.match(/^(\d+(?:\.\d+)?)$/);
  if (numMatch) {
    const n = parseFloat(numMatch[1]);
    return n > 0 && n <= 4000 ? `${Math.round(n)}px` : null;
  }
  const pxMatch = trimmed.match(/^(\d+(?:\.\d+)?)px$/);
  if (pxMatch) {
    const n = parseFloat(pxMatch[1]);
    return n > 0 && n <= 4000 ? `${Math.round(n)}px` : null;
  }
  const pctMatch = trimmed.match(/^(\d+(?:\.\d+)?)%$/);
  if (pctMatch) {
    const n = parseFloat(pctMatch[1]);
    return n > 0 && n <= 100 ? `${n}%` : null;
  }
  return null;
}

export function sanitizeAlign(raw: unknown): 'left' | 'center' | 'right' | null {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'left' || lower === 'center' || lower === 'right') {
    return lower;
  }
  return null;
}

function sanitizeClassNames(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter((token) => /^[a-zA-Z0-9_-]+$/.test(token));
  return tokens.length > 0 ? tokens.join(' ') : null;
}

function extractHtmlAttr(attrs: string, name: string): string {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
  const match = attrs.match(re);
  if (!match) return '';
  return (match[1] ?? match[2] ?? match[3] ?? '').trim();
}

function extractInlineStyles(
  attrs: string,
  tagName = 'span'
): {
  color: string | null;
  backgroundColor: string | null;
  textAlign: 'left' | 'center' | 'right' | null;
  width: string | null;
  height: string | null;
  className: string | null;
  extraStyle: string | null;
} {
  let rawColor = extractHtmlAttr(attrs, 'color');
  let rawBg = '';
  let rawAlign = extractHtmlAttr(attrs, 'align');
  let rawWidth = extractHtmlAttr(attrs, 'width');
  let rawHeight = extractHtmlAttr(attrs, 'height');
  const className = sanitizeClassNames(extractHtmlAttr(attrs, 'class'));

  const extraDecls: string[] = [];
  const styleAttr = extractHtmlAttr(attrs, 'style');
  if (styleAttr) {
    const safeStyle = sanitizeInlineStyleString(styleAttr);
    for (const decl of safeStyle.split(';')) {
      const colonIdx = decl.indexOf(':');
      if (colonIdx === -1) continue;
      const prop = decl.slice(0, colonIdx).trim();
      const lowerProp = prop.toLowerCase();
      const val = decl.slice(colonIdx + 1).trim();
      if (!val) continue;

      if (lowerProp === 'color') rawColor = val;
      else if (lowerProp === 'background-color') rawBg = val;
      else if (lowerProp === 'text-align') rawAlign = val;
      else if (lowerProp === 'width' && !rawWidth) rawWidth = val;
      else if (lowerProp === 'height' && !rawHeight) rawHeight = val;
      else extraDecls.push(`${prop}: ${val}`);
    }
  }

  const safeColor = sanitizeCssColor(rawColor);
  const safeBg = sanitizeCssColor(rawBg);
  const backgroundColor = safeBg && !isDefaultPaperBackground(safeBg) ? safeBg : null;
  const extraStyle = extraDecls.length > 0 ? extraDecls.join('; ') : null;

  // Strip meaningless default black ink on plain <font>/<span> with no other styling
  const hasRichVisualStyle = Boolean(backgroundColor || extraStyle || className);
  const stripBlack =
    safeColor &&
    isDefaultInkColor(safeColor) &&
    (tagName === 'font' || !hasRichVisualStyle);
  const color = safeColor && !stripBlack ? safeColor : null;

  return {
    color,
    backgroundColor,
    textAlign: sanitizeAlign(rawAlign),
    width: sanitizeDimension(rawWidth),
    height: sanitizeDimension(rawHeight),
    className,
    extraStyle,
  };
}

function hasOnlyAlignStyling(attrs: string): boolean {
  if (extractHtmlAttr(attrs, 'class')) return false;
  const styleAttr = extractHtmlAttr(attrs, 'style');
  if (!styleAttr) return true;
  const safe = sanitizeInlineStyleString(styleAttr);
  if (!safe) return true;
  for (const decl of safe.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    if (prop && prop !== 'text-align') return false;
  }
  return true;
}

/**
 * Balanced linear-time matcher for paired HTML tags at the start of `src`.
 */
function matchBalancedTag(
  src: string,
  allowedTags: string[],
  options?: { allowBlankLines?: boolean }
): { raw: string; tagName: string; attrs: string; inner: string } | null {
  const tagPattern = allowedTags.join('|');
  const openRe = new RegExp(`^<(${tagPattern})(?=\\s|>|\\/)([^>]*)>`, 'i');
  const openMatch = src.match(openRe);
  if (!openMatch) return null;

  if (openMatch[0].endsWith('/>')) return null;

  const tagName = openMatch[1].toLowerCase();
  const attrs = openMatch[2] || '';
  const openLen = openMatch[0].length;
  const tagScanner = new RegExp(`<(\\/?)${tagName}(?=\\s|>|\\/)[^>]*>`, 'gi');
  tagScanner.lastIndex = openLen;

  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = tagScanner.exec(src)) !== null) {
    const isClosing = m[1] === '/';
    const isSelfClosing = !isClosing && m[0].endsWith('/>');
    if (isSelfClosing) continue;

    if (isClosing) {
      depth--;
      if (depth === 0) {
        const inner = src.slice(openLen, m.index);
        if (!options?.allowBlankLines && /\r?\n[ \t]*\r?\n/.test(inner)) {
          return null;
        }
        return {
          raw: src.slice(0, m.index + m[0].length),
          tagName,
          attrs,
          inner,
        };
      }
    } else {
      depth++;
    }
  }

  return null;
}

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function mergeMarkIntoNodes(
  nodes: JSONContent[],
  mark: { type: string; attrs?: Record<string, unknown> }
): JSONContent[] {
  return nodes.map((node) => {
    if (node.type === 'text') {
      const existing = Array.isArray(node.marks) ? node.marks : [];
      const hasSame = existing.some((m) => m.type === mark.type);
      return {
        ...node,
        marks: hasSame ? existing : [mark, ...existing],
      };
    }
    if (Array.isArray(node.content)) {
      return {
        ...node,
        content: mergeMarkIntoNodes(node.content, mark),
      };
    }
    return node;
  });
}

// ============================================================================
// 0. HtmlCode Mark (Inline `code` that cleanly unwraps Yuque <font> wrappers)
// ============================================================================

const CODE_INPUT_FINDER = (text: string) => {
  const match = /`([^`]+)`(?!`)$/.exec(text);
  if (!match) return null;
  if (match.index > 0 && text[match.index - 1] === '`') return null;
  return {
    index: match.index,
    text: match[0],
    replaceWith: match[1],
  };
};

const CODE_PASTE_FINDER = (text: string) => {
  const regex = /`([^`]+)`(?!`)/g;
  const matches: Array<{ index: number; text: string; replaceWith: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > 0 && text[match.index - 1] === '`') continue;
    matches.push({
      index: match.index,
      text: match[0],
      replaceWith: match[1],
    });
  }
  return matches;
};

function shortestUnusedBacktickRun(text: string): number {
  const runs = new Set((text.match(/`+/g) || []).map((run) => run.length));
  let length = 1;
  while (runs.has(length)) length += 1;
  return length;
}

/**
 * Unwraps Yuque/WYSIWYG-exported `<font>...</font>` wrappers (and pure-black
 * default-ink `<span style="color:rgb(0,0,0);">...</span>` wrappers) that end
 * up literally inside Markdown inline backticks like:
 *   `<font style="color:rgb(0, 0, 0);">ovo_map.ckpt</font>`
 * Leaves ordinary HTML code examples (`<div>`, `<script>`, `<span>` without
 * default black color, etc.) completely untouched.
 */
export function unwrapExportedFontInCodespan(rawText: string): Array<{
  text: string;
  color: string | null;
  backgroundColor: string | null;
}> {
  if (!rawText || !/<(?:font|span)(?=\s|>)/i.test(rawText)) {
    return [{ text: rawText, color: null, backgroundColor: null }];
  }

  const segments: Array<{ text: string; color: string | null; backgroundColor: string | null }> = [];
  let i = 0;
  let plainBuf = '';

  const flushPlain = () => {
    if (plainBuf) {
      segments.push({ text: plainBuf, color: null, backgroundColor: null });
      plainBuf = '';
    }
  };

  while (i < rawText.length) {
    const slice = rawText.slice(i);
    if (slice[0] === '<') {
      const matched = matchBalancedTag(slice, ['font', 'span'], { allowBlankLines: true });
      if (matched) {
        const parsed = extractInlineStyles(matched.attrs, matched.tagName);
        const isFontTag = matched.tagName === 'font';
        const isDefaultBlackSpan =
          matched.tagName === 'span' &&
          !parsed.color &&
          !parsed.backgroundColor &&
          !parsed.className &&
          !parsed.extraStyle &&
          /\bstyle\s*=/i.test(matched.attrs) &&
          /(?:^|[;\s"'])color\s*:/i.test(matched.attrs);

        if (isFontTag || isDefaultBlackSpan) {
          const innerSegments = unwrapExportedFontInCodespan(matched.inner);
          flushPlain();
          for (const seg of innerSegments) {
            segments.push({
              text: seg.text,
              color: seg.color || parsed.color,
              backgroundColor: seg.backgroundColor || parsed.backgroundColor,
            });
          }
          i += matched.raw.length;
          continue;
        }
      }
    }

    plainBuf += rawText[i];
    i += 1;
  }

  flushPlain();
  if (segments.length === 0) {
    return [{ text: '', color: null, backgroundColor: null }];
  }

  // Merge adjacent segments that share identical color styling
  const merged: typeof segments = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.color === seg.color && prev.backgroundColor === seg.backgroundColor) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged.length > 0 ? merged : [{ text: '', color: null, backgroundColor: null }];
}

export const HtmlCode = Mark.create({
  name: 'code',

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  excludes: '_',
  code: true,
  exitable: true,

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return null;
          const safe = sanitizeCssColor(el.style.color || '');
          return safe && !isDefaultInkColor(safe) ? safe : null;
        },
        renderHTML: () => ({}),
      },
      backgroundColor: {
        default: null,
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return null;
          const safe = sanitizeCssColor(el.style.backgroundColor || '');
          return safe && !isDefaultPaperBackground(safe) ? safe : null;
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'code' }];
  },

  renderHTML({ HTMLAttributes }) {
    const { color, backgroundColor, ...rest } = HTMLAttributes;
    const styles: string[] = [];
    const safeColor = sanitizeCssColor(color);
    const safeBg = sanitizeCssColor(backgroundColor);
    if (safeColor && !isDefaultInkColor(safeColor)) {
      styles.push(`color: ${safeColor}`);
    }
    if (safeBg && !isDefaultPaperBackground(safeBg)) {
      styles.push(`background-color: ${safeBg}`);
    }
    const extra: Record<string, string> = {};
    if (styles.length > 0) {
      extra.style = styles.join('; ');
    }
    return ['code', mergeAttributes(this.options.HTMLAttributes, rest, extra), 0];
  },

  markdownTokenName: 'codespan',

  parseMarkdown(token) {
    const rawText = (token as { text?: string }).text || '';
    const segments = unwrapExportedFontInCodespan(rawText);
    return segments.map((seg) => ({
      type: 'text',
      text: seg.text,
      marks: [
        {
          type: 'code',
          ...(seg.color || seg.backgroundColor
            ? {
                attrs: {
                  color: seg.color || null,
                  backgroundColor: seg.backgroundColor || null,
                },
              }
            : {}),
        },
      ],
    }));
  },

  renderMarkdown(node, helpers, context) {
    if (!node.content) return '';
    const metaText =
      typeof (context?.meta as { markText?: unknown } | undefined)?.markText === 'string'
        ? ((context?.meta as { markText: string }).markText || '')
        : '';
    const inner = helpers.renderChildren(node.content);
    const fence = '`'.repeat(shortestUnusedBacktickRun(metaText || inner));
    const padding = inner.startsWith('`') || inner.endsWith('`') ? ' ' : '';
    const codeMd = `${fence}${padding}${inner}${padding}${fence}`;

    const safeColor = sanitizeCssColor(node.attrs?.color);
    const safeBg = sanitizeCssColor(node.attrs?.backgroundColor);
    const styles: string[] = [];
    if (safeColor && !isDefaultInkColor(safeColor)) {
      styles.push(`color: ${safeColor}`);
    }
    if (safeBg && !isDefaultPaperBackground(safeBg)) {
      styles.push(`background-color: ${safeBg}`);
    }
    if (styles.length > 0) {
      return `<span style="${escapeAttrValue(styles.join('; '))};">${codeMd}</span>`;
    }
    return codeMd;
  },

  addKeyboardShortcuts() {
    return {
      'Mod-e': () => this.editor.commands.toggleMark(this.name),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: CODE_INPUT_FINDER,
        type: this.type,
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: CODE_PASTE_FINDER,
        type: this.type,
      }),
    ];
  },
});

// ============================================================================
// 1. HtmlTextStyle Mark (<font> / <span> with smart black-ink stripping + badges/class)
// ============================================================================

export const HtmlTextStyle = Mark.create({
  name: 'htmlTextStyle',

  addAttributes() {
    return {
      color: { default: null, renderHTML: () => ({}) },
      backgroundColor: { default: null, renderHTML: () => ({}) },
      className: { default: null, renderHTML: () => ({}) },
      extraStyle: { default: null, renderHTML: () => ({}) },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'font',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          const attrs = [
            el.getAttribute('color') ? `color="${el.getAttribute('color')}"` : '',
            el.getAttribute('style') ? `style="${el.getAttribute('style')}"` : '',
            el.getAttribute('class') ? `class="${el.getAttribute('class')}"` : '',
          ]
            .filter(Boolean)
            .join(' ');
          const parsed = extractInlineStyles(attrs, 'font');
          if (!parsed.color && !parsed.backgroundColor && !parsed.className && !parsed.extraStyle) {
            return false;
          }
          return {
            color: parsed.color,
            backgroundColor: parsed.backgroundColor,
            className: parsed.className,
            extraStyle: parsed.extraStyle,
          };
        },
      },
      {
        tag: 'span[style], span[class]',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          if (el.hasAttribute('data-math-inline')) return false;
          const attrs = [
            el.getAttribute('style') ? `style="${el.getAttribute('style')}"` : '',
            el.getAttribute('class') ? `class="${el.getAttribute('class')}"` : '',
          ]
            .filter(Boolean)
            .join(' ');
          const parsed = extractInlineStyles(attrs, 'span');
          if (!parsed.color && !parsed.backgroundColor && !parsed.className && !parsed.extraStyle) {
            return false;
          }
          return {
            color: parsed.color,
            backgroundColor: parsed.backgroundColor,
            className: parsed.className,
            extraStyle: parsed.extraStyle,
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const styles: string[] = [];
    const attrs: Record<string, string> = {};
    if (HTMLAttributes.color) {
      styles.push(`color: ${HTMLAttributes.color}`);
    }
    if (HTMLAttributes.backgroundColor) {
      styles.push(`background-color: ${HTMLAttributes.backgroundColor}`);
      attrs['data-html-bg'] = 'true';
    }
    if (HTMLAttributes.extraStyle) {
      const safeExtra = sanitizeInlineStyleString(String(HTMLAttributes.extraStyle));
      if (safeExtra) styles.push(safeExtra);
    }
    const safeClass = sanitizeClassNames(HTMLAttributes.className);
    if (safeClass) {
      attrs.class = safeClass;
    }
    if (styles.length > 0) {
      attrs.style = styles.join('; ');
    }
    return ['span', mergeAttributes(attrs), 0];
  },

  markdownTokenName: 'htmlTextStyle',

  markdownTokenizer: {
    name: 'htmlTextStyle',
    level: 'inline',
    start: (src: string) => src.search(/<(?:font|span)(?=\s|>)/i),
    tokenize(src: string, _tokens, lexer) {
      const matched = matchBalancedTag(src, ['font', 'span']);
      if (!matched) return undefined;

      const parsed = extractInlineStyles(matched.attrs, matched.tagName);
      const innerTokens = lexer.inlineTokens(matched.inner);

      return {
        type: 'htmlTextStyle',
        raw: matched.raw,
        color: parsed.color,
        backgroundColor: parsed.backgroundColor,
        className: parsed.className,
        extraStyle: parsed.extraStyle,
        tokens: innerTokens,
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as {
      color?: string | null;
      backgroundColor?: string | null;
      className?: string | null;
      extraStyle?: string | null;
      tokens?: unknown[];
    };
    const children = helpers.parseInline((t.tokens || []) as never[]) as JSONContent[];
    // Default black / unstyled <font> or <span> is unwrapped cleanly
    if (!t.color && !t.backgroundColor && !t.className && !t.extraStyle) {
      return children;
    }
    return mergeMarkIntoNodes(children, {
      type: 'htmlTextStyle',
      attrs: {
        color: t.color || null,
        backgroundColor: t.backgroundColor || null,
        className: t.className || null,
        extraStyle: t.extraStyle || null,
      },
    });
  },

  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node);
    const styles: string[] = [];
    const color = sanitizeCssColor(node.attrs?.color);
    const bg = sanitizeCssColor(node.attrs?.backgroundColor);
    const extraStyle = node.attrs?.extraStyle
      ? sanitizeInlineStyleString(String(node.attrs.extraStyle))
      : '';
    const className = sanitizeClassNames(node.attrs?.className);

    const hasRich = Boolean(bg || extraStyle || className);
    if (color && (hasRich || !isDefaultInkColor(color))) {
      styles.push(`color: ${color}`);
    }
    if (bg && !isDefaultPaperBackground(bg)) {
      styles.push(`background-color: ${bg}`);
    }
    if (extraStyle) {
      styles.push(extraStyle);
    }

    if (styles.length === 0 && !className) return content;
    const attrParts: string[] = [];
    if (className) attrParts.push(`class="${escapeAttrValue(className)}"`);
    if (styles.length > 0) attrParts.push(`style="${escapeAttrValue(styles.join('; '))};"`);
    return `<span ${attrParts.join(' ')}>${content}</span>`;
  },
});

// ============================================================================
// 2. HtmlHighlight (<mark>), HtmlSubscript (<sub>), HtmlSuperscript (<sup>)
// ============================================================================

export const HtmlHighlight = Mark.create({
  name: 'htmlHighlight',

  addAttributes() {
    return {
      backgroundColor: {
        default: null,
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return null;
          const safe = sanitizeCssColor(el.style.backgroundColor || '');
          return safe && !isDefaultPaperBackground(safe) ? safe : null;
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'mark' }];
  },

  renderHTML({ HTMLAttributes }) {
    const bg = sanitizeCssColor(HTMLAttributes.backgroundColor);
    const attrs: Record<string, string> = { class: 'tiptap-mark' };
    if (bg && !isDefaultPaperBackground(bg)) {
      attrs.style = `background-color: ${bg}`;
    }
    return ['mark', attrs, 0];
  },

  markdownTokenName: 'htmlHighlight',

  markdownTokenizer: {
    name: 'htmlHighlight',
    level: 'inline',
    start: (src: string) => src.search(/<mark(?=\s|>)/i),
    tokenize(src: string, _tokens, lexer) {
      const matched = matchBalancedTag(src, ['mark']);
      if (!matched) return undefined;
      const { backgroundColor } = extractInlineStyles(matched.attrs, 'mark');
      return {
        type: 'htmlHighlight',
        raw: matched.raw,
        backgroundColor,
        tokens: lexer.inlineTokens(matched.inner),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as { backgroundColor?: string | null; tokens?: unknown[] };
    const children = helpers.parseInline((t.tokens || []) as never[]) as JSONContent[];
    return mergeMarkIntoNodes(children, {
      type: 'htmlHighlight',
      attrs: {
        backgroundColor: t.backgroundColor || null,
      },
    });
  },

  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node);
    const bg = sanitizeCssColor(node.attrs?.backgroundColor);
    if (bg && !isDefaultPaperBackground(bg)) {
      return `<mark style="background-color: ${bg};">${content}</mark>`;
    }
    return `<mark>${content}</mark>`;
  },
});

export const HtmlSubscript = Mark.create({
  name: 'htmlSubscript',

  parseHTML() {
    return [{ tag: 'sub' }];
  },

  renderHTML() {
    return ['sub', 0];
  },

  markdownTokenName: 'htmlSubscript',

  markdownTokenizer: {
    name: 'htmlSubscript',
    level: 'inline',
    start: (src: string) => src.search(/<sub(?=\s|>)/i),
    tokenize(src: string, _tokens, lexer) {
      const matched = matchBalancedTag(src, ['sub']);
      if (!matched) return undefined;
      return {
        type: 'htmlSubscript',
        raw: matched.raw,
        tokens: lexer.inlineTokens(matched.inner),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as { tokens?: unknown[] };
    const children = helpers.parseInline((t.tokens || []) as never[]) as JSONContent[];
    return mergeMarkIntoNodes(children, { type: 'htmlSubscript' });
  },

  renderMarkdown(node, helpers) {
    return `<sub>${helpers.renderChildren(node)}</sub>`;
  },
});

export const HtmlSuperscript = Mark.create({
  name: 'htmlSuperscript',

  parseHTML() {
    return [{ tag: 'sup' }];
  },

  renderHTML() {
    return ['sup', 0];
  },

  markdownTokenName: 'htmlSuperscript',

  markdownTokenizer: {
    name: 'htmlSuperscript',
    level: 'inline',
    start: (src: string) => src.search(/<sup(?=\s|>)/i),
    tokenize(src: string, _tokens, lexer) {
      const matched = matchBalancedTag(src, ['sup']);
      if (!matched) return undefined;
      return {
        type: 'htmlSuperscript',
        raw: matched.raw,
        tokens: lexer.inlineTokens(matched.inner),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as { tokens?: unknown[] };
    const children = helpers.parseInline((t.tokens || []) as never[]) as JSONContent[];
    return mergeMarkIntoNodes(children, { type: 'htmlSuperscript' });
  },

  renderMarkdown(node, helpers) {
    return `<sup>${helpers.renderChildren(node)}</sup>`;
  },
});

// ============================================================================
// 3. HtmlLineBreak (<br> / <br/> -> Tiptap built-in hardBreak)
// ============================================================================

export const HtmlLineBreak = Extension.create({
  name: 'htmlLineBreak',

  markdownTokenName: 'htmlLineBreak',

  markdownTokenizer: {
    name: 'htmlLineBreak',
    level: 'inline',
    start: (src: string) => src.search(/<br\s*\/?>/i),
    tokenize(src: string) {
      const match = src.match(/^<br\s*\/?>/i);
      if (!match) return undefined;
      return {
        type: 'htmlLineBreak',
        raw: match[0],
      };
    },
  },

  parseMarkdown() {
    return {
      type: 'hardBreak',
    };
  },
});

// ============================================================================
// 4. HtmlImage (Extended Image with safe width/height & <img> Markdown parsing)
// ============================================================================

const HTML_IMG_BLOCK_RE = /^[ \t]*<img\b([^>]*?)\s*\/?>[ \t]*(?:\r?\n|$)/i;
const HTML_IMG_INLINE_RE = /^<img\b([^>]*?)\s*\/?>/i;

export const HtmlImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return null;
          return sanitizeDimension(el.getAttribute('width') || el.style.width || '');
        },
        renderHTML: () => ({}),
      },
      height: {
        default: null,
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return null;
          return sanitizeDimension(el.getAttribute('height') || el.style.height || '');
        },
        renderHTML: () => ({}),
      },
    };
  },

  renderHTML({ HTMLAttributes }) {
    const { width, height, ...rest } = HTMLAttributes;
    const safeWidth = sanitizeDimension(width);
    const safeHeight = sanitizeDimension(height);
    const styleParts: string[] = [];
    if (safeWidth) styleParts.push(`width: ${safeWidth}`);
    if (safeHeight) styleParts.push(`height: ${safeHeight}`);
    const extra: Record<string, string> = {};
    if (styleParts.length > 0) {
      extra.style = styleParts.join('; ');
    }
    return ['img', mergeAttributes(this.options.HTMLAttributes, rest, extra)];
  },

  parseMarkdown(token, helpers) {
    const t = token as {
      href?: string;
      src?: string;
      text?: string;
      alt?: string;
      title?: string | null;
      width?: string | null;
      height?: string | null;
    };
    const safeSrc = sanitizeImageUrl(t.href || t.src);
    if (!safeSrc) {
      return helpers.createNode('paragraph', {}, []);
    }
    return {
      type: 'image',
      attrs: {
        src: safeSrc,
        alt: t.text || t.alt || '',
        title: t.title || null,
        width: sanitizeDimension(t.width),
        height: sanitizeDimension(t.height),
      },
    };
  },

  renderMarkdown(node) {
    const safeSrc = sanitizeImageUrl(node.attrs?.src);
    if (!safeSrc) return '';
    const alt = String(node.attrs?.alt || '');
    const width = sanitizeDimension(node.attrs?.width);
    const height = sanitizeDimension(node.attrs?.height);
    if (width || height) {
      const parts = [`src="${escapeAttrValue(safeSrc)}"`];
      if (alt) parts.push(`alt="${escapeAttrValue(alt)}"`);
      if (width) parts.push(`width="${width.replace(/px$/, '')}"`);
      if (height) parts.push(`height="${height.replace(/px$/, '')}"`);
      return `<img ${parts.join(' ')} />`;
    }
    const title = node.attrs?.title ? ` "${String(node.attrs.title)}"` : '';
    return `![${alt}](${safeSrc}${title})`;
  },
});

export const HtmlBlockImage = Extension.create({
  name: 'htmlBlockImage',

  markdownTokenName: 'htmlBlockImage',

  markdownTokenizer: {
    name: 'htmlBlockImage',
    level: 'block',
    start: (src: string) => {
      const match = src.match(/(?:^|\n)[ \t]*<img\b/i);
      if (!match || match.index === undefined) return -1;
      return match.index + (src[match.index] === '\n' ? 1 : 0);
    },
    tokenize(src: string) {
      const match = src.match(HTML_IMG_BLOCK_RE);
      if (!match) return undefined;
      const attrs = match[1] || '';
      const srcUrl = sanitizeImageUrl(extractHtmlAttr(attrs, 'src'));
      if (!srcUrl) return undefined;
      const alt = extractHtmlAttr(attrs, 'alt');
      const title = extractHtmlAttr(attrs, 'title') || null;
      const { width, height } = extractInlineStyles(attrs, 'img');
      return {
        type: 'htmlBlockImage',
        raw: match[0],
        src: srcUrl,
        alt,
        title,
        width,
        height,
      };
    },
  },

  parseMarkdown(token) {
    const t = token as {
      src?: string;
      alt?: string;
      title?: string | null;
      width?: string | null;
      height?: string | null;
    };
    const safeSrc = sanitizeImageUrl(t.src);
    if (!safeSrc) return [];
    return {
      type: 'image',
      attrs: {
        src: safeSrc,
        alt: t.alt || '',
        title: t.title || null,
        width: sanitizeDimension(t.width),
        height: sanitizeDimension(t.height),
      },
    };
  },
});

export const HtmlInlineImage = Extension.create({
  name: 'htmlInlineImage',

  markdownTokenName: 'htmlInlineImage',

  markdownTokenizer: {
    name: 'htmlInlineImage',
    level: 'inline',
    start: (src: string) => src.search(/<img\b/i),
    tokenize(src: string) {
      const match = src.match(HTML_IMG_INLINE_RE);
      if (!match) return undefined;
      const attrs = match[1] || '';
      const srcUrl = sanitizeImageUrl(extractHtmlAttr(attrs, 'src'));
      if (!srcUrl) return undefined;
      const alt = extractHtmlAttr(attrs, 'alt');
      const title = extractHtmlAttr(attrs, 'title') || null;
      const { width, height } = extractInlineStyles(attrs, 'img');
      return {
        type: 'htmlInlineImage',
        raw: match[0],
        src: srcUrl,
        alt,
        title,
        width,
        height,
      };
    },
  },

  parseMarkdown(token) {
    const t = token as {
      src?: string;
      alt?: string;
      title?: string | null;
      width?: string | null;
      height?: string | null;
    };
    const safeSrc = sanitizeImageUrl(t.src);
    if (!safeSrc) return [];
    return {
      type: 'image',
      attrs: {
        src: safeSrc,
        alt: t.alt || '',
        title: t.title || null,
        width: sanitizeDimension(t.width),
        height: sanitizeDimension(t.height),
      },
    };
  },
});

// ============================================================================
// 5. AlignedBlock Node (Plain <center>, <div align="...">, <p align="..."> without custom CSS)
// ============================================================================

export const AlignedBlock = Node.create({
  name: 'alignedBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      align: {
        default: 'center',
        parseHTML: (el) => {
          if (!(el instanceof HTMLElement)) return 'center';
          if (el.tagName === 'CENTER') return 'center';
          return sanitizeAlign(el.getAttribute('align') || el.style.textAlign) || 'center';
        },
        renderHTML: (attrs) => {
          const align = sanitizeAlign(attrs.align) || 'center';
          return {
            'data-align': align,
            style: `text-align: ${align}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'center',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          if (el.getAttribute('style') || el.getAttribute('class')) return false;
          return { align: 'center' };
        },
      },
      {
        tag: 'div[data-align]',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          const align = sanitizeAlign(el.getAttribute('data-align'));
          return align ? { align } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ class: 'tiptap-aligned-block' }, HTMLAttributes), 0];
  },

  markdownTokenName: 'alignedBlock',

  markdownTokenizer: {
    name: 'alignedBlock',
    level: 'block',
    start: (src: string) => {
      const re = /(?:^|\n)[ \t]*<(?:center|div|p)(?=\s|>)/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src)) !== null) {
        const idx = m.index + (src[m.index] === '\n' ? 1 : 0);
        const slice = src.slice(idx);
        const header = slice.match(/^[ \t]*<(center|div|p)([^>]*)>/i);
        if (!header) continue;
        const tag = header[1].toLowerCase();
        const attrs = header[2] || '';
        if (!hasOnlyAlignStyling(attrs)) continue;
        if (tag === 'center') return idx;
        if (extractInlineStyles(attrs, tag).textAlign) return idx;
      }
      return -1;
    },
    tokenize(src: string, _tokens, lexer) {
      const leading = src.match(/^[ \t]*/)?.[0] || '';
      const trimmedSrc = src.slice(leading.length);
      const matched = matchBalancedTag(trimmedSrc, ['center', 'div', 'p'], {
        allowBlankLines: true,
      });
      if (!matched) return undefined;
      if (!hasOnlyAlignStyling(matched.attrs)) return undefined;

      const align =
        matched.tagName === 'center'
          ? 'center'
          : extractInlineStyles(matched.attrs, matched.tagName).textAlign;

      if (!align) return undefined;

      const afterTag = trimmedSrc.slice(matched.raw.length);
      const trailingMatch = afterTag.match(/^[ \t]*(?:\r?\n|$)/);
      const raw = leading + matched.raw + (trailingMatch ? trailingMatch[0] : '');

      const innerTrimmed = matched.inner.trim();
      const childTokens = innerTrimmed ? lexer.blockTokens(innerTrimmed) : [];

      return {
        type: 'alignedBlock',
        raw,
        align,
        tokens: childTokens,
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as { align?: string; tokens?: unknown[] };
    const align = sanitizeAlign(t.align) || 'center';
    const children = helpers.parseChildren((t.tokens || []) as never[]);
    return {
      type: 'alignedBlock',
      attrs: { align },
      content: children.length > 0 ? children : [{ type: 'paragraph' }],
    };
  },

  renderMarkdown(node, helpers) {
    const align = sanitizeAlign(node.attrs?.align) || 'center';
    const body = helpers.renderChildren(node, '\n\n').trim();
    if (!body) return '';
    return `<div align="${align}">\n\n${body}\n\n</div>`;
  },
});

// ============================================================================
// 6. DetailsBlock Node (<details><summary>...</summary>...</details>)
// ============================================================================

function DetailsBlockView({ node, updateAttributes }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const [isOpen, setIsOpen] = useState<boolean>(Boolean(node.attrs.defaultOpen));
  const summary = (node.attrs.summary as string) || '点击展开';

  return (
    <NodeViewWrapper className="tiptap-details-block my-4 rounded-xl border border-paper-border bg-paper-elevated overflow-hidden">
      <div
        contentEditable={false}
        onClick={() => {
          if (readOnly) setIsOpen((v) => !v);
        }}
        className={`flex items-center gap-2 px-3.5 py-2.5 bg-[var(--code-header)]/70 select-none ${
          readOnly ? 'cursor-pointer hover:bg-paper-hover/70 transition-colors' : ''
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((v) => !v);
          }}
          aria-expanded={isOpen}
          aria-label={isOpen ? '收起折叠内容' : '展开折叠内容'}
          className="p-0.5 rounded text-paper-muted hover:text-paper-ink transition-colors shrink-0 cursor-pointer"
        >
          <ChevronRight
            className={`w-4 h-4 transition-transform duration-150 ${isOpen ? 'rotate-90' : 'print:rotate-90'}`}
          />
        </button>

        {readOnly ? (
          <span className="text-[14px] font-medium text-paper-ink leading-snug">{summary}</span>
        ) : (
          <>
            <span className="hidden print:inline text-[14px] font-medium text-paper-ink leading-snug">
              {summary}
            </span>
            <input
              type="text"
              value={summary}
              onChange={(e) => updateAttributes({ summary: e.target.value })}
              onClick={(e) => e.stopPropagation()}
              placeholder="折叠块标题…"
              aria-label="折叠块标题"
              className="print:hidden flex-1 min-w-0 bg-transparent text-[14px] font-medium text-paper-ink placeholder:text-paper-faint focus:outline-none"
            />
          </>
        )}
      </div>

      <div
        className={
          isOpen
            ? 'px-4 py-3 border-t border-paper-border'
            : 'hidden print:block px-4 py-3 border-t border-paper-border'
        }
      >
        <NodeViewContent className="tiptap-details-body" />
      </div>
    </NodeViewWrapper>
  );
}

export const DetailsBlock = Node.create({
  name: 'detailsBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      summary: { default: '点击展开' },
      defaultOpen: { default: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'details',
        getAttrs: (el) => {
          if (!(el instanceof HTMLElement)) return false;
          const summaryEl = el.querySelector(':scope > summary');
          return {
            summary: summaryEl?.textContent?.trim() || '点击展开',
            defaultOpen: el.hasAttribute('open'),
          };
        },
        contentElement: (el) => {
          const clone = el.cloneNode(true) as HTMLElement;
          clone.querySelector(':scope > summary')?.remove();
          return clone;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs: Record<string, string> = {};
    if (HTMLAttributes.defaultOpen) attrs.open = 'open';
    return ['details', mergeAttributes(attrs), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DetailsBlockView);
  },

  markdownTokenName: 'detailsBlock',

  markdownTokenizer: {
    name: 'detailsBlock',
    level: 'block',
    start: (src: string) => {
      const match = src.match(/(?:^|\n)[ \t]*<details(?=\s|>)/i);
      if (!match || match.index === undefined) return -1;
      return match.index + (src[match.index] === '\n' ? 1 : 0);
    },
    tokenize(src: string, _tokens, lexer) {
      const leading = src.match(/^[ \t]*/)?.[0] || '';
      const trimmedSrc = src.slice(leading.length);
      const matched = matchBalancedTag(trimmedSrc, ['details'], { allowBlankLines: true });
      if (!matched) return undefined;

      const defaultOpen = /\bopen\b/i.test(matched.attrs);
      let body = matched.inner;
      let summary = '点击展开';

      const summaryMatch = body.match(/^\s*<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
      if (summaryMatch) {
        summary = summaryMatch[1].replace(/<[^>]+>/g, '').trim() || '点击展开';
        body = body.slice(summaryMatch[0].length);
      }

      const afterTag = trimmedSrc.slice(matched.raw.length);
      const trailingMatch = afterTag.match(/^[ \t]*(?:\r?\n|$)/);
      const raw = leading + matched.raw + (trailingMatch ? trailingMatch[0] : '');

      const bodyTrimmed = body.trim();
      const childTokens = bodyTrimmed ? lexer.blockTokens(bodyTrimmed) : [];

      return {
        type: 'detailsBlock',
        raw,
        summary,
        defaultOpen,
        tokens: childTokens,
      };
    },
  },

  parseMarkdown(token, helpers) {
    const t = token as { summary?: string; defaultOpen?: boolean; tokens?: unknown[] };
    const children = helpers.parseChildren((t.tokens || []) as never[]);
    return {
      type: 'detailsBlock',
      attrs: {
        summary: t.summary || '点击展开',
        defaultOpen: Boolean(t.defaultOpen),
      },
      content: children.length > 0 ? children : [{ type: 'paragraph' }],
    };
  },

  renderMarkdown(node, helpers) {
    const summary = escapeHtmlText(String(node.attrs?.summary || '点击展开'));
    const openAttr = node.attrs?.defaultOpen ? ' open' : '';
    const body = helpers.renderChildren(node, '\n\n').trim();
    return `<details${openAttr}>\n<summary>${summary}</summary>\n\n${body}\n</details>`;
  },
});

// ============================================================================
// 7. HtmlStyleBlock Node (Scoped <style>...</style> for Document Custom CSS)
// ============================================================================

function HtmlStyleBlockView({ node, getPos, selected, extension }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const css = (node.attrs.css as string) || '';
  const options = extension.options as HtmlBlockExtensionOptions;
  const styleRef = useRef<HTMLStyleElement | null>(null);

  useEffect(() => {
    const el = styleRef.current;
    if (!el) return;
    // Double-class scope guarantees document <style> beats PaperNote prose resets
    el.textContent = sanitizeAndScopeCss(css, `.${HTML_SCOPE_CLASS}.${HTML_SCOPE_CLASS}`);
  }, [css]);

  const ruleCount = countCssRules(css);

  if (readOnly) {
    return (
      <NodeViewWrapper as="div" contentEditable={false} className="h-0 overflow-hidden m-0 p-0">
        <style ref={styleRef} />
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper as="div" contentEditable={false} className="my-3 print:my-0 print:h-0 print:overflow-hidden">
      <style ref={styleRef} />
      <div
        onClick={(e: React.MouseEvent) => {
          e.stopPropagation();
          options.onEditHtml?.({ kind: 'css', code: css, getPos });
        }}
        title="点击编辑文档自定义 CSS 样式表"
        className={`print:hidden px-3.5 py-2 rounded-lg border flex items-center justify-between gap-3 text-[12.5px] cursor-pointer transition-colors select-none ${
          selected
            ? 'border-paper-accent bg-paper-accent-soft/50 text-paper-ink ring-2 ring-paper-accent/20'
            : 'border-paper-border bg-[var(--code-bg)] text-paper-muted hover:border-paper-accent/50 hover:text-paper-ink'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Paintbrush className="w-3.5 h-3.5 text-paper-accent shrink-0" />
          <span className="truncate font-medium">
            文档自定义 CSS 样式表（已加载 {ruleCount} 条规则，仅作用于本篇笔记）
          </span>
        </div>
        <span className="text-[12px] text-paper-accent whitespace-nowrap shrink-0">点击编辑</span>
      </div>
    </NodeViewWrapper>
  );
}

export const HtmlStyleBlock = Node.create<HtmlBlockExtensionOptions>({
  name: 'htmlStyleBlock',
  group: 'block',
  atom: true,
  selectable: true,

  addOptions() {
    return {
      onEditHtml: undefined,
    };
  },

  addAttributes() {
    return {
      css: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-html-style-block]',
        getAttrs: (el) => ({
          css: el instanceof HTMLElement ? el.getAttribute('data-css') || '' : '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', { 'data-html-style-block': 'true', 'data-css': HTMLAttributes.css || '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(HtmlStyleBlockView);
  },

  markdownTokenName: 'htmlStyleBlock',

  markdownTokenizer: {
    name: 'htmlStyleBlock',
    level: 'block',
    start: (src: string) => {
      const match = src.match(/(?:^|\n)[ \t]*<style(?=\s|>)/i);
      if (!match || match.index === undefined) return -1;
      return match.index + (src[match.index] === '\n' ? 1 : 0);
    },
    tokenize(src: string) {
      const leading = src.match(/^[ \t]*/)?.[0] || '';
      const trimmedSrc = src.slice(leading.length);
      const matched = matchBalancedTag(trimmedSrc, ['style'], { allowBlankLines: true });
      if (!matched) return undefined;

      const afterTag = trimmedSrc.slice(matched.raw.length);
      const trailingMatch = afterTag.match(/^[ \t]*(?:\r?\n|$)/);
      const raw = leading + matched.raw + (trailingMatch ? trailingMatch[0] : '');

      return {
        type: 'htmlStyleBlock',
        raw,
        css: matched.inner.trim(),
      };
    },
  },

  parseMarkdown(token) {
    return {
      type: 'htmlStyleBlock',
      attrs: {
        css: (token as { css?: string }).css || '',
      },
    };
  },

  renderMarkdown(node) {
    const css = String(node.attrs?.css || '').trim();
    if (!css) return '';
    return `<style>\n${css}\n</style>`;
  },
});

// ============================================================================
// 8. HtmlCssBlock Node (Rich Styled HTML/CSS Cards, Banners, Grids & Tables)
// ============================================================================

const RICH_CONTAINER_TAGS = [
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'nav',
  'figure',
  'table',
];

const STYLED_ONLY_TAGS = [
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'ul',
  'ol',
  'center',
];

const ALL_HTML_CSS_BLOCK_TAGS = [...RICH_CONTAINER_TAGS, ...STYLED_ONLY_TAGS];

function shouldCaptureAsHtmlCssBlock(tagName: string, attrs: string): boolean {
  const lower = tagName.toLowerCase();
  if (lower === 'div') {
    // Plain <div align="..."> without custom CSS or class stays with AlignedBlock
    const hasAlign = Boolean(extractHtmlAttr(attrs, 'align'));
    if (hasAlign && hasOnlyAlignStyling(attrs)) return false;
    return true;
  }
  if (RICH_CONTAINER_TAGS.includes(lower)) {
    return true;
  }
  // Typography tags only become HtmlCssBlock when carrying custom style or class
  const hasStyle = Boolean(extractHtmlAttr(attrs, 'style'));
  const hasClass = Boolean(extractHtmlAttr(attrs, 'class'));
  if (!hasStyle && !hasClass) return false;
  if ((lower === 'p' || lower === 'center') && hasOnlyAlignStyling(attrs)) return false;
  return true;
}

function HtmlCssBlockView({ node, getPos, selected, extension }: NodeViewProps) {
  const readOnly = useEditorReadOnly();
  const html = (node.attrs.html as string) || '';
  const options = extension.options as HtmlBlockExtensionOptions;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const styleRef = useRef<HTMLStyleElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const { fragment, scopedCss } = sanitizeHtmlToFragment(html);
    el.replaceChildren(fragment);
    if (styleRef.current) {
      styleRef.current.textContent = scopedCss
        ? sanitizeAndScopeCss(scopedCss, `.${HTML_SCOPE_CLASS}.${HTML_SCOPE_CLASS}`)
        : '';
    }
  }, [html]);

  if (readOnly) {
    return (
      <NodeViewWrapper as="div" contentEditable={false} className="my-4">
        <style ref={styleRef} />
        <div ref={containerRef} className="tiptap-html-css-content" />
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        options.onEditHtml?.({ kind: 'html', code: html, getPos });
      }}
      title="点击编辑 HTML / CSS 源码"
      className={`group relative my-4 rounded-xl transition-all cursor-pointer print:ring-0 print:ring-offset-0 ${
        selected
          ? 'ring-2 ring-paper-accent/50 ring-offset-2 ring-offset-paper-bg'
          : 'hover:ring-1 hover:ring-paper-accent/45 hover:ring-offset-2 hover:ring-offset-paper-bg'
      }`}
    >
      <style ref={styleRef} />
      <div className="print:hidden pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2 z-10 px-2 py-1 rounded-md bg-paper-elevated/95 border border-paper-border shadow-xs text-[11.5px] font-medium text-paper-accent inline-flex items-center gap-1 select-none">
        <Code2 className="w-3 h-3" />
        <span>编辑 HTML</span>
      </div>
      <div ref={containerRef} className="tiptap-html-css-content" />
    </NodeViewWrapper>
  );
}

export const HtmlCssBlock = Node.create<HtmlBlockExtensionOptions>({
  name: 'htmlCssBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      onEditHtml: undefined,
    };
  },

  addAttributes() {
    return {
      html: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-html-css-block]',
        getAttrs: (el) => ({
          html: el instanceof HTMLElement ? el.getAttribute('data-html') || '' : '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', { 'data-html-css-block': 'true', 'data-html': HTMLAttributes.html || '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(HtmlCssBlockView);
  },

  markdownTokenName: 'htmlCssBlock',

  markdownTokenizer: {
    name: 'htmlCssBlock',
    level: 'block',
    start: (src: string) => {
      const tagGroup = ALL_HTML_CSS_BLOCK_TAGS.join('|');
      const re = new RegExp(`(?:^|\\n)[ \\t]*<(${tagGroup})(?=\\s|>)([^>]*)>`, 'gi');
      let m: RegExpExecArray | null;
      while ((m = re.exec(src)) !== null) {
        const tag = m[1];
        const attrs = m[2] || '';
        if (!shouldCaptureAsHtmlCssBlock(tag, attrs)) continue;
        return m.index + (src[m.index] === '\n' ? 1 : 0);
      }
      return -1;
    },
    tokenize(src: string) {
      const leading = src.match(/^[ \t]*/)?.[0] || '';
      const trimmedSrc = src.slice(leading.length);
      const matched = matchBalancedTag(trimmedSrc, ALL_HTML_CSS_BLOCK_TAGS, {
        allowBlankLines: true,
      });
      if (!matched) return undefined;
      if (!shouldCaptureAsHtmlCssBlock(matched.tagName, matched.attrs)) return undefined;

      const afterTag = trimmedSrc.slice(matched.raw.length);
      const trailingMatch = afterTag.match(/^[ \t]*(?:\r?\n|$)/);
      const raw = leading + matched.raw + (trailingMatch ? trailingMatch[0] : '');

      return {
        type: 'htmlCssBlock',
        raw,
        html: matched.raw.trim(),
      };
    },
  },

  parseMarkdown(token) {
    return {
      type: 'htmlCssBlock',
      attrs: {
        html: (token as { html?: string }).html || '',
      },
    };
  },

  renderMarkdown(node) {
    return String(node.attrs?.html || '').trim();
  },
});
