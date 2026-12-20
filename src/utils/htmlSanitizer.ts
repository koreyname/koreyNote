import DOMPurify from 'dompurify';

export const HTML_SCOPE_CLASS = 'papernote-html-scope';

const UNSAFE_CSS_VALUE_RE = /expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding|behavior\s*:|<\s*\/?\s*style/i;

function sanitizeCssUrl(val: string): string {
  return val.replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (_match, _quote, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return `url("${trimmed.replace(/"/g, '%22')}")`;
    }
    return 'none';
  });
}

/**
 * Sanitizes inline CSS declarations (e.g. from style="...") while preserving
 * rich layout and visual styling (gradients, borders, shadows, flexbox, grid, typography).
 */
export function sanitizeInlineStyleString(rawStyle: string): string {
  if (!rawStyle || typeof rawStyle !== 'string') return '';
  const cleanedParts: string[] = [];

  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim();
    let val = decl.slice(colonIdx + 1).trim();
    if (!prop || !val) continue;

    // Allow standard CSS properties and custom properties (--var)
    if (!/^(?:--)?[a-zA-Z][a-zA-Z0-9-]*$/.test(prop)) continue;
    const lowerProp = prop.toLowerCase();
    if (lowerProp === 'behavior' || lowerProp === '-moz-binding') continue;
    if (UNSAFE_CSS_VALUE_RE.test(val)) continue;

    val = sanitizeCssUrl(val);

    // Prevent position: fixed from overlaying PaperNote's application chrome
    if (lowerProp === 'position' && /^fixed\b/i.test(val)) {
      val = val.replace(/^fixed\b/i, 'relative');
    }

    cleanedParts.push(`${prop}: ${val}`);
  }

  return cleanedParts.join('; ');
}

function splitTopLevelSelectors(selectorList: string): string[] {
  const result: string[] = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

function scopeSingleSelector(selector: string, scope: string): string {
  const trimmed = selector.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith(scope)) return trimmed;

  // Map :root, html, body to the note scope container so CSS variables & base rules work locally
  if (/^(?::root|html|body)$/i.test(trimmed)) {
    return scope;
  }
  if (/^(?::root|html|body)(?=[\s>+~.:[#])/i.test(trimmed)) {
    return trimmed.replace(/^(?::root|html|body)/i, scope);
  }
  return `${scope} ${trimmed}`;
}

function scopeCssBlocks(css: string, scope: string): string {
  let out = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    // Skip whitespace
    while (i < len && /\s/.test(css[i])) i++;
    if (i >= len) break;

    // Read prelude up to '{' or ';'
    const start = i;
    while (i < len && css[i] !== '{' && css[i] !== ';') {
      i++;
    }
    const prelude = css.slice(start, i).trim();

    if (i >= len) break;

    // Statement at-rule ending in ';' (e.g. @import, @charset, @namespace) -> drop for safety
    if (css[i] === ';') {
      i++;
      continue;
    }

    // Found '{' -> find matching '}'
    let depth = 1;
    const bodyStart = i + 1;
    i++;
    while (i < len && depth > 0) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    const body = css.slice(bodyStart, depth === 0 ? i - 1 : i);

    if (!prelude) continue;

    if (prelude.startsWith('@')) {
      const lowerAt = prelude.toLowerCase();
      if (
        lowerAt.startsWith('@media') ||
        lowerAt.startsWith('@supports') ||
        lowerAt.startsWith('@container')
      ) {
        const innerScoped = scopeCssBlocks(body, scope);
        if (innerScoped.trim()) {
          out += `${prelude} {\n${innerScoped}\n}\n`;
        }
      } else if (lowerAt.startsWith('@keyframes') || lowerAt.startsWith('@-webkit-keyframes')) {
        // Keep keyframes with sanitized declarations inside each stop
        const safeKeyframes = body.replace(/([^{}]+)\{([^{}]*)\}/g, (_m, stop: string, decls: string) => {
          const safeDecls = sanitizeInlineStyleString(decls);
          return safeDecls ? `${stop.trim()} { ${safeDecls}; }` : '';
        });
        if (safeKeyframes.trim()) {
          out += `${prelude} {\n${safeKeyframes}\n}\n`;
        }
      }
      // Drop @font-face, @import, @page, etc.
      continue;
    }

    const safeDecls = sanitizeInlineStyleString(body);
    if (!safeDecls) continue;

    const scopedSelectors = splitTopLevelSelectors(prelude)
      .map((s) => scopeSingleSelector(s, scope))
      .filter(Boolean);

    if (scopedSelectors.length > 0) {
      out += `${scopedSelectors.join(', ')} { ${safeDecls}; }\n`;
    }
  }

  return out;
}

/**
 * Sanitizes and scopes document <style> CSS strictly to `.papernote-html-scope`.
 */
export function sanitizeAndScopeCss(rawCss: string, scope = `.${HTML_SCOPE_CLASS}`): string {
  if (!rawCss || typeof rawCss !== 'string') return '';
  // Strip comments and closing style tags
  const stripped = rawCss
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<\s*\/?\s*style[^>]*>/gi, '');
  return scopeCssBlocks(stripped, scope);
}

export function countCssRules(rawCss: string): number {
  const scoped = sanitizeAndScopeCss(rawCss);
  const matches = scoped.match(/\{[^{}]*\}/g);
  return matches ? matches.length : 0;
}

/**
 * Extracts any embedded <style> blocks out of an HTML snippet so they can be
 * sanitized and scoped separately while DOMPurify handles the markup.
 */
export function extractEmbeddedStyles(rawHtml: string): { html: string; css: string } {
  const styles: string[] = [];
  const html = rawHtml.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, inner: string) => {
    if (inner.trim()) styles.push(inner);
    return '';
  });
  return { html, css: styles.join('\n') };
}

function upgradeInlineMarkdownInTextNode(textNode: Text): void {
  const text = textNode.nodeValue || '';
  if (!text.includes('**') && !text.includes('`')) return;

  const pattern = /(\*\*([^*\n]+?)\*\*|`([^`\n]+?)`)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  const frag = document.createDocumentFragment();
  let changed = false;

  while ((m = pattern.exec(text)) !== null) {
    if (m.index > lastIndex) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex, m.index)));
    }
    if (m[2] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = m[2];
      frag.appendChild(strong);
      changed = true;
    } else if (m[3] !== undefined) {
      const code = document.createElement('code');
      code.textContent = m[3];
      frag.appendChild(code);
      changed = true;
    }
    lastIndex = pattern.lastIndex;
  }

  if (!changed) return;
  if (lastIndex < text.length) {
    frag.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
  textNode.parentNode?.replaceChild(frag, textNode);
}

/**
 * Sanitizes rich HTML+CSS markup into a safe DOM DocumentFragment using DOMPurify
 * (no raw innerHTML injection, zero scripts/event handlers, strict URI & CSS filtering).
 */
export function sanitizeHtmlToFragment(rawHtml: string): {
  fragment: DocumentFragment;
  scopedCss: string;
} {
  const { html, css } = extractEmbeddedStyles(rawHtml);
  const scopedCss = css ? sanitizeAndScopeCss(css) : '';

  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      'script',
      'iframe',
      'object',
      'embed',
      'applet',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'option',
      'meta',
      'link',
      'base',
      'style',
      'svg',
      'math',
      'audio',
      'video',
    ],
    FORBID_ATTR: ['srcdoc', 'formaction', 'autofocus'],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i,
  }) as unknown as DocumentFragment;

  // Post-process elements in the sanitized fragment
  const elements = Array.from(fragment.querySelectorAll('*'));
  for (const el of elements) {
    if (!(el instanceof HTMLElement)) continue;

    // Sanitize inline style attribute
    const rawStyle = el.getAttribute('style');
    if (rawStyle !== null) {
      const safeStyle = sanitizeInlineStyleString(rawStyle);
      if (safeStyle) el.setAttribute('style', safeStyle);
      else el.removeAttribute('style');
    }

    // Sanitize class names
    const rawClass = el.getAttribute('class');
    if (rawClass !== null) {
      const safeClasses = rawClass
        .split(/\s+/)
        .filter((token) => /^[a-zA-Z0-9_-]+$/.test(token));
      if (safeClasses.length > 0) el.setAttribute('class', safeClasses.join(' '));
      else el.removeAttribute('class');
    }

    // Harden links
    if (el.tagName === 'A') {
      const href = (el.getAttribute('href') || '').trim();
      if (/^https?:/i.test(href)) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      } else if (href && !/^mailto:/i.test(href) && !href.startsWith('#')) {
        el.removeAttribute('href');
      }
    }

    // Harden images
    if (el.tagName === 'IMG') {
      const src = (el.getAttribute('src') || '').trim();
      if (!/^https?:\/\//i.test(src)) {
        el.remove();
        continue;
      }
      el.setAttribute('referrerpolicy', 'no-referrer');
      if (!el.style.maxWidth) {
        el.style.maxWidth = '100%';
      }
    }
  }

  // Gently render inline **bold** / `code` Markdown in text nodes outside <pre>/<code>
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parentTag = current.parentElement?.tagName;
    if (parentTag !== 'PRE' && parentTag !== 'CODE' && parentTag !== 'STYLE') {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }
  for (const tn of textNodes) {
    upgradeInlineMarkdownInTextNode(tn);
  }

  return { fragment, scopedCss };
}
