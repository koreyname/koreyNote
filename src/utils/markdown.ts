import type { DriveNode, OutlineHeading, TextStats } from '../types';

export function slugifyHeading(text: string, index?: number): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const base = cleaned || 'section';
  return typeof index === 'number' && index > 0 ? `${base}-${index}` : base;
}

/**
 * 提取 Markdown 正文中的 H1-H4 标题用于文章大纲导航，跳过代码块内的 # 注释。
 */
export function extractHeadings(markdown: string): OutlineHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: OutlineHeading[] = [];
  const counts = new Map<string, number>();
  let inFence = false;
  let fenceChar = '';
  let inStyle = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!inFence) {
      if (inStyle) {
        if (/<\/style\s*>/i.test(trimmed)) {
          inStyle = false;
        }
        continue;
      }
      if (/^<style(?:\s|>)/i.test(trimmed)) {
        if (!/<\/style\s*>/i.test(trimmed)) {
          inStyle = true;
        }
        continue;
      }
    }

    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2]
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/<\/?[a-zA-Z][^>]*>/g, '')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/(\*\*|__|\*|_|~~)/g, '')
        .trim();

      if (!text) continue;
      const rawSlug = slugifyHeading(text);
      const count = counts.get(rawSlug) || 0;
      counts.set(rawSlug, count + 1);
      const id = count === 0 ? rawSlug : `${rawSlug}-${count}`;

      headings.push({
        id,
        text,
        level,
        line: i + 1,
      });
    }
  }

  return headings;
}

/**
 * 统计中英文混排字数、字符数、行数及预计阅读分钟数。
 */
export function computeTextStats(markdown: string): TextStats {
  if (!markdown) {
    return { words: 0, chars: 0, lines: 1, readMinutes: 1 };
  }
  const lines = markdown.split(/\r?\n/).length;
  const plainText = markdown
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '');
  const chars = plainText.replace(/\r?\n/g, '').length;

  // 移除 HTML 标签和纯符号后统计中文字符 + 英文/数字词数
  const cjkMatches = plainText.match(/[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  const withoutCjk = plainText.replace(
    /[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af]/g,
    ' '
  );
  const latinMatches = withoutCjk.match(/[A-Za-z0-9_'-]+/g);
  const latinCount = latinMatches ? latinMatches.length : 0;

  const words = cjkCount + latinCount;
  const readMinutes = Math.max(1, Math.ceil(words / 280));

  return { words, chars, lines, readMinutes };
}

export function ensureMdExtension(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '未命名笔记.md';
  return /\.md$/i.test(trimmed) ? trimmed : `${trimmed}.md`;
}

export function stripMdExtension(name: string): string {
  return name.replace(/\.md$/i, '');
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes()
  ).padStart(2, '0')}`;
}

export function sortTreeNodes(nodes: DriveNode[]): DriveNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'folder' ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
  });
}

export function filterDriveTree(
  node: DriveNode | null,
  query: string
): { filtered: DriveNode | null; autoExpandedIds: Set<string> } {
  const autoExpandedIds = new Set<string>();
  if (!node) return { filtered: null, autoExpandedIds };

  const q = query.trim().toLowerCase();
  if (!q) return { filtered: node, autoExpandedIds };

  const walk = (current: DriveNode): DriveNode | null => {
    const nameMatch = current.name.toLowerCase().includes(q);
    if (current.type === 'file') {
      return nameMatch ? current : null;
    }

    const matchedChildren: DriveNode[] = [];
    for (const child of current.children || []) {
      const result = walk(child);
      if (result) {
        matchedChildren.push(result);
      }
    }

    if (matchedChildren.length > 0) {
      autoExpandedIds.add(current.id);
      return { ...current, children: matchedChildren };
    }

    if (nameMatch) {
      return { ...current, children: current.children || [] };
    }

    return null;
  };

  const filtered = walk(node);
  return { filtered, autoExpandedIds };
}

export function findNodePath(root: DriveNode | null, targetId: string): string[] {
  if (!root || !targetId) return [];
  const path: string[] = [];

  const dfs = (node: DriveNode): boolean => {
    path.push(node.name);
    if (node.id === targetId) return true;
    if (node.children) {
      for (const child of node.children) {
        if (dfs(child)) return true;
      }
    }
    path.pop();
    return false;
  };

  return dfs(root) ? path : [];
}

export function findNodeById(root: DriveNode | null, targetId: string): DriveNode | null {
  if (!root || !targetId) return null;
  if (root.id === targetId) return root;
  for (const child of root.children || []) {
    const found = findNodeById(child, targetId);
    if (found) return found;
  }
  return null;
}

export function collectSubtreeIds(node: DriveNode): string[] {
  const ids = [node.id];
  if (node.children) {
    for (const child of node.children) {
      ids.push(...collectSubtreeIds(child));
    }
  }
  return ids;
}

export function findParentFolderId(root: DriveNode | null, targetId: string): string | undefined {
  if (!root || !targetId) return undefined;
  const dfs = (node: DriveNode): string | undefined => {
    for (const child of node.children || []) {
      if (child.id === targetId) {
        return node.id;
      }
      if (child.type === 'folder') {
        const found = dfs(child);
        if (found) return found;
      }
    }
    return undefined;
  };
  return dfs(root) || root.id;
}

export function renameNodeInTree(
  root: DriveNode | null,
  targetId: string,
  newName: string
): DriveNode | null {
  if (!root) return null;
  if (root.id === targetId) {
    return { ...root, name: newName };
  }
  if (!root.children) return root;

  let changed = false;
  const nextChildren = root.children.map((child) => {
    const updated = renameNodeInTree(child, targetId, newName);
    if (updated !== child) changed = true;
    return updated || child;
  });

  return changed ? { ...root, children: nextChildren } : root;
}
