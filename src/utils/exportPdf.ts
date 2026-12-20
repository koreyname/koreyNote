import { jsPDF } from 'jspdf';
import { domToCanvas } from 'modern-screenshot';
import { HTML_SCOPE_CLASS } from './htmlSanitizer';

export interface PdfExportOptions {
  sourceElement: HTMLElement;
  title: string;
  breadcrumb?: string;
  date: string;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_MM = 14;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_MM * 2; // 182mm
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_MM * 2; // 269mm

const LOGICAL_WIDTH_PX = 720;
const PAGE_HEIGHT_PX = Math.floor(LOGICAL_WIDTH_PX * (CONTENT_HEIGHT_MM / CONTENT_WIDTH_MM)); // ~1064px
const CAPTURE_SCALE = 2;

// 1x1 transparent PNG used as fallback if an external cross-origin image cannot be read
const TRANSPARENT_PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

interface PageBlock {
  top: number;
  bottom: number;
  isHeading: boolean;
}

interface PageSlice {
  startY: number;
  endY: number;
}

function sanitizePdfFilename(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '未命名笔记';
}

function waitFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
      } else {
        window.requestAnimationFrame(() => step(remaining - 1));
      }
    };
    step(count);
  });
}

/**
 * Strips editor-only UI chrome and reveals print-only fallbacks inside the cloned DOM tree.
 */
function prepareClonedTreeForPdf(root: HTMLElement): void {
  // Remove elements explicitly hidden during print (copy buttons, dropdowns, iframe players, edit badges)
  const hiddenInPrint = Array.from(root.querySelectorAll('.print\\:hidden'));
  for (const el of hiddenInPrint) {
    el.remove();
  }

  // Reveal elements explicitly shown only in print (static language label, expanded details, video URL)
  const showInPrintBlock = Array.from(root.querySelectorAll('.print\\:block'));
  for (const el of showInPrintBlock) {
    if (el instanceof HTMLElement) {
      el.classList.remove('hidden');
      el.style.display = 'block';
    }
  }

  const showInPrintInline = Array.from(root.querySelectorAll('.print\\:inline'));
  for (const el of showInPrintInline) {
    if (el instanceof HTMLElement) {
      el.classList.remove('hidden');
      el.style.display = 'inline';
    }
  }

  // Expand any collapsed details body even if styled via utility class
  const detailsBlocks = Array.from(root.querySelectorAll('.tiptap-details-block > div:last-child'));
  for (const body of detailsBlocks) {
    if (body instanceof HTMLElement) {
      body.classList.remove('hidden');
      body.style.display = 'block';
    }
  }

  // Remove interactive selection rings, focus outlines, and empty editor placeholders
  const selected = Array.from(root.querySelectorAll('.ProseMirror-selectednode, .selectedCell'));
  for (const el of selected) {
    el.classList.remove('ProseMirror-selectednode', 'selectedCell');
  }
  const editorProse = root.querySelector('.tiptap-editor-prose');
  if (editorProse instanceof HTMLElement) {
    editorProse.removeAttribute('contenteditable');
    editorProse.style.minHeight = '0';
  }

  // Avoid keeping any duplicate print-doc-header cloned from the hidden screen DOM
  const existingHeaders = Array.from(root.querySelectorAll('.print-doc-header'));
  for (const h of existingHeaders) {
    h.remove();
  }

  // Normalize image loading & prevent oversized images from exceeding a single A4 page
  const images = Array.from(root.querySelectorAll('img'));
  for (const img of images) {
    img.removeAttribute('loading');
    img.style.maxWidth = '100%';
    img.style.maxHeight = `${Math.floor(PAGE_HEIGHT_PX * 0.88)}px`;
    img.style.objectFit = 'contain';
  }

  // Sync checked visual state on task list checkboxes
  const checkboxes = Array.from(root.querySelectorAll('input[type="checkbox"]'));
  for (const cb of checkboxes) {
    if (cb instanceof HTMLInputElement && cb.checked) {
      cb.setAttribute('checked', 'checked');
    }
  }
}

function buildPrintHeaderElement(title: string, breadcrumb: string | undefined, date: string): HTMLElement {
  const header = document.createElement('header');
  header.className = 'print-doc-header';
  header.style.display = 'block';

  if (breadcrumb) {
    const bc = document.createElement('div');
    bc.className = 'print-doc-breadcrumb';
    bc.textContent = breadcrumb;
    header.appendChild(bc);
  }

  const titleRow = document.createElement('div');
  titleRow.className = 'print-doc-title-row';

  const h1 = document.createElement('h1');
  h1.className = 'print-doc-title';
  h1.textContent = title;
  titleRow.appendChild(h1);

  const time = document.createElement('time');
  time.className = 'print-doc-date';
  time.textContent = `导出日期：${date}`;
  titleRow.appendChild(time);

  header.appendChild(titleRow);
  return header;
}

/**
 * Measures atomic visual blocks relative to `flowRoot` so page breaks never slice
 * through headings, math blocks, code blocks, quotes, images, table rows, or HTML cards.
 */
function collectAtomicBlocks(flowRoot: HTMLElement): PageBlock[] {
  const rootRect = flowRoot.getBoundingClientRect();
  const blocks: PageBlock[] = [];

  const getRelRange = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    return {
      top: Math.max(0, rect.top - rootRect.top),
      bottom: Math.max(0, rect.bottom - rootRect.top),
      height: rect.height,
    };
  };

  const pushElement = (el: Element) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.tagName === 'STYLE') return;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;

    const range = getRelRange(el);
    if (range.height <= 0.5) return;

    const tag = el.tagName;
    const isHeading = /^H[1-6]$/.test(tag) || el.classList.contains('print-doc-header');

    // If a table is tall, split at table row boundaries so rows aren't cut in half
    if (tag === 'TABLE' && range.height > PAGE_HEIGHT_PX * 0.45) {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (rows.length > 0) {
        for (const row of rows) {
          if (!(row instanceof HTMLElement)) continue;
          const r = getRelRange(row);
          if (r.height > 0.5) {
            blocks.push({ top: r.top, bottom: r.bottom, isHeading: false });
          }
        }
        return;
      }
    }

    // If a list is taller than a chunk, split between list items
    if ((tag === 'UL' || tag === 'OL') && range.height > PAGE_HEIGHT_PX * 0.45) {
      const items = Array.from(el.children).filter((c) => c.tagName === 'LI');
      if (items.length > 1) {
        for (const item of items) {
          pushElement(item);
        }
        return;
      }
    }

    // If a custom HTML/CSS wrapper is taller than one page, descend into its direct children
    if (el.classList.contains('tiptap-html-css-content') && range.height > PAGE_HEIGHT_PX * 0.92) {
      const innerChildren = Array.from(el.children);
      if (innerChildren.length > 1) {
        for (const child of innerChildren) {
          pushElement(child);
        }
        return;
      }
    }

    blocks.push({
      top: range.top,
      bottom: range.bottom,
      isHeading,
    });
  };

  // Top header + children inside .tiptap-editor-prose
  const header = flowRoot.querySelector(':scope > .print-doc-header');
  if (header) pushElement(header);

  const prose = flowRoot.querySelector('.tiptap-editor-prose');
  if (prose) {
    for (const child of Array.from(prose.children)) {
      pushElement(child);
    }
  } else {
    for (const child of Array.from(flowRoot.children)) {
      if (child !== header) pushElement(child);
    }
  }

  return blocks.sort((a, b) => a.top - b.top);
}

/**
 * Computes smart non-overlapping vertical slices [startY, endY] that respect page height,
 * prevent orphaned headings, and avoid slicing atomic blocks whenever possible.
 */
function computeSmartPageSlices(totalHeight: number, blocks: PageBlock[]): PageSlice[] {
  if (totalHeight <= PAGE_HEIGHT_PX) {
    return [{ startY: 0, endY: Math.max(1, Math.ceil(totalHeight)) }];
  }

  const slices: PageSlice[] = [];
  let pageStart = 0;
  let i = 0;

  while (pageStart < totalHeight - 2) {
    const pageLimit = pageStart + PAGE_HEIGHT_PX;
    if (pageLimit >= totalHeight) {
      slices.push({ startY: pageStart, endY: Math.ceil(totalHeight) });
      break;
    }

    let breakY = pageLimit;

    // Advance to the first block crossing or starting after pageStart
    while (i < blocks.length && blocks[i].bottom <= pageStart + 1) {
      i++;
    }

    let lastSafeBottom = pageStart;
    let foundBreak = false;

    for (let j = i; j < blocks.length; j++) {
      const b = blocks[j];
      const next = blocks[j + 1];

      // Block extends past current page bottom
      if (b.bottom > pageLimit) {
        const blockHeight = b.bottom - b.top;
        // If this block starts well inside the page and fits on a single page, push it to next page
        if (b.top > pageStart + 24 && blockHeight <= PAGE_HEIGHT_PX * 0.96) {
          breakY = lastSafeBottom > pageStart + 24 ? (lastSafeBottom + b.top) / 2 : b.top;
          // Don't leave the previous heading stranded at the bottom of the page
          if (j > i && blocks[j - 1].isHeading && blocks[j - 1].top > pageStart + 24) {
            breakY = Math.max(pageStart + 1, blocks[j - 1].top - 6);
          }
          foundBreak = true;
        }
        break;
      }

      // If this block is a heading and the next block overflows the page, push heading to next page too
      if (b.isHeading && next && next.bottom > pageLimit && b.top > pageStart + 24) {
        breakY = Math.max(pageStart + 1, b.top - 6);
        foundBreak = true;
        break;
      }

      lastSafeBottom = Math.max(lastSafeBottom, b.bottom);
    }

    // Clamp & guarantee forward progress even for very tall single elements
    const safeBreak = foundBreak
      ? Math.min(pageLimit, Math.max(pageStart + 16, Math.round(breakY)))
      : Math.ceil(pageLimit);

    slices.push({ startY: pageStart, endY: safeBreak });
    pageStart = safeBreak;
  }

  return slices.filter((s) => s.endY - s.startY >= 4);
}

/**
 * Generates and immediately downloads a clean pure-white A4 PDF file in the browser.
 * Works inside sandboxed iframes (such as AI Studio preview), desktop browsers, and mobile WebViews.
 */
export async function exportNoteToPdf({
  sourceElement,
  title,
  breadcrumb,
  date,
}: PdfExportOptions): Promise<string> {
  const safeName = sanitizePdfFilename(title);
  const filename = `${safeName}.pdf`;

  // Create off-screen pure-white print staging container
  const host = document.createElement('div');
  host.className = 'pdf-export-root';
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.width = `${LOGICAL_WIDTH_PX}px`;
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#1c1917';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';

  const viewport = document.createElement('div');
  viewport.className = 'pdf-export-root';
  viewport.style.position = 'relative';
  viewport.style.width = `${LOGICAL_WIDTH_PX}px`;
  viewport.style.overflow = 'hidden';
  viewport.style.backgroundColor = '#ffffff';

  const flowRoot = document.createElement('div');
  flowRoot.className = `${HTML_SCOPE_CLASS} pdf-export-flow`;
  flowRoot.style.position = 'relative';
  flowRoot.style.top = '0';
  flowRoot.style.width = `${LOGICAL_WIDTH_PX}px`;
  flowRoot.style.backgroundColor = '#ffffff';
  flowRoot.style.boxSizing = 'border-box';

  const cloned = sourceElement.cloneNode(true) as HTMLElement;
  // Remove outer padding/max-width constraints from cloned container
  cloned.style.maxWidth = 'none';
  cloned.style.width = '100%';
  cloned.style.margin = '0';
  cloned.style.padding = '0';
  prepareClonedTreeForPdf(cloned);

  const printHeader = buildPrintHeaderElement(safeName, breadcrumb, date);
  flowRoot.appendChild(printHeader);
  flowRoot.appendChild(cloned);

  viewport.appendChild(flowRoot);
  host.appendChild(viewport);
  document.body.appendChild(host);

  try {
    // Wait for fonts (including KaTeX math fonts, Lora serif, JetBrains Mono) before measuring & rendering
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    }
    await waitFrames(3);

    const totalHeight = Math.max(flowRoot.scrollHeight, flowRoot.getBoundingClientRect().height);
    const blocks = collectAtomicBlocks(flowRoot);
    const slices = computeSmartPageSlices(totalHeight, blocks);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const totalPages = slices.length;

    for (let idx = 0; idx < totalPages; idx++) {
      const slice = slices[idx];
      const sliceHeight = Math.max(1, Math.ceil(slice.endY - slice.startY));

      viewport.style.height = `${sliceHeight}px`;
      flowRoot.style.top = `${-slice.startY}px`;
      await waitFrames(1);

      const canvas = await domToCanvas(viewport, {
        scale: CAPTURE_SCALE,
        width: LOGICAL_WIDTH_PX,
        height: sliceHeight,
        backgroundColor: '#ffffff',
        timeout: 10000,
        fetch: {
          placeholderImage: TRANSPARENT_PX,
          requestInit: { mode: 'cors' },
        },
      });

      const imgData = canvas.toDataURL('image/png');
      const renderedHeightMm = (sliceHeight / LOGICAL_WIDTH_PX) * CONTENT_WIDTH_MM;

      if (idx > 0) {
        pdf.addPage('a4', 'portrait');
      }

      pdf.addImage(
        imgData,
        'PNG',
        MARGIN_MM,
        MARGIN_MM,
        CONTENT_WIDTH_MM,
        Math.min(CONTENT_HEIGHT_MM, renderedHeightMm),
        undefined,
        'FAST'
      );

      // Subtle vector page number in the bottom margin
      pdf.setFontSize(8.5);
      pdf.setTextColor(140, 140, 140);
      pdf.text(`${idx + 1} / ${totalPages}`, A4_WIDTH_MM / 2, A4_HEIGHT_MM - 6.5, {
        align: 'center',
      });
    }

    pdf.save(filename);
    return filename;
  } finally {
    host.remove();
  }
}
