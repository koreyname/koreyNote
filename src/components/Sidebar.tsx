import {
  ChevronDown,
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Moon,
  PanelLeftClose,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo } from 'react';
import type { DriveNode, ThemeMode } from '../types';
import { filterDriveTree, sortTreeNodes } from '../utils/markdown';

interface SidebarProps {
  open: boolean;
  configured: boolean;
  tree: DriveNode | null;
  loading: boolean;
  activeNoteId: string | null;
  expandedIds: Set<string>;
  draftIds: Set<string>;
  searchQuery: string;
  theme: ThemeMode;
  onSearchChange: (q: string) => void;
  onToggleExpand: (id: string) => void;
  onSelectFile: (node: DriveNode) => void;
  onSelectWelcome: () => void;
  onCreateNote: (parentId?: string, parentName?: string) => void;
  onCreateFolder: (parentId?: string, parentName?: string) => void;
  onRenameNode: (node: DriveNode) => void;
  onDeleteNode: (node: DriveNode) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onCollapse: () => void;
}

export function Sidebar({
  open,
  configured,
  tree,
  loading,
  activeNoteId,
  expandedIds,
  draftIds,
  searchQuery,
  theme,
  onSearchChange,
  onToggleExpand,
  onSelectFile,
  onSelectWelcome,
  onCreateNote,
  onCreateFolder,
  onRenameNode,
  onDeleteNode,
  onRefresh,
  onOpenSettings,
  onToggleTheme,
  onCollapse,
}: SidebarProps) {
  const { filtered, autoExpandedIds } = useMemo(
    () => filterDriveTree(tree, searchQuery),
    [tree, searchQuery]
  );

  const isExpanded = (id: string) => expandedIds.has(id) || autoExpandedIds.has(id);

  const renderTree = (
    node: DriveNode,
    depth: number,
    isRoot: boolean,
    parentFolderId?: string,
    parentFolderName?: string
  ) => {
    const paddingLeft = 10 + depth * 14;

    if (node.type === 'folder') {
      const expanded = isRoot ? true : isExpanded(node.id);
      const children = sortTreeNodes(node.children || []);

      return (
        <div key={node.id}>
          {!isRoot && (
            <div
              className="group flex items-center gap-1 pr-1.5 py-1.5 rounded-lg text-[13.5px] text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer select-none"
              style={{ paddingLeft }}
              onClick={() => onToggleExpand(node.id)}
            >
              <span className="w-4 h-4 flex items-center justify-center text-paper-faint shrink-0">
                {expanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </span>
              {expanded ? (
                <FolderOpen className="w-4 h-4 text-paper-accent shrink-0" />
              ) : (
                <Folder className="w-4 h-4 text-paper-muted shrink-0" />
              )}
              <span className="flex-1 truncate font-medium ml-1">{node.name}</span>

              <div
                className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onCreateNote(node.id, node.name)}
                  title={`在「${node.name}」下新建笔记`}
                  aria-label={`在 ${node.name} 下新建笔记`}
                  className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFolder(node.id, node.name)}
                  title={`在「${node.name}」下新建子文件夹`}
                  aria-label={`在 ${node.name} 下新建子文件夹`}
                  className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRenameNode(node)}
                  title={`重命名文件夹「${node.name}」`}
                  aria-label={`重命名文件夹 ${node.name}`}
                  className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteNode(node)}
                  title={`删除文件夹「${node.name}」`}
                  aria-label={`删除文件夹 ${node.name}`}
                  className="p-1 rounded-md text-paper-muted hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {expanded && (
            <div className="flex flex-col gap-0.5">
              {children.length === 0 ? (
                <div
                  className="py-1 text-xs text-paper-faint select-none"
                  style={{ paddingLeft: paddingLeft + (isRoot ? 10 : 28) }}
                >
                  空文件夹
                </div>
              ) : (
                children.map((child) =>
                  renderTree(child, isRoot ? 0 : depth + 1, false, node.id, node.name)
                )
              )}
            </div>
          )}
        </div>
      );
    }

    const isActive = activeNoteId === node.id;
    const hasDraft = draftIds.has(node.id);

    return (
      <div
        key={node.id}
        onClick={() => onSelectFile(node)}
        className={`group flex items-center gap-1.5 pr-1.5 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer select-none ${
          isActive
            ? 'bg-paper-active text-paper-ink font-medium'
            : 'text-paper-muted hover:text-paper-ink hover:bg-paper-hover'
        }`}
        style={{ paddingLeft: paddingLeft + 18 }}
      >
        <FileText
          className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-paper-accent' : 'text-paper-faint'}`}
        />
        <span className="flex-1 truncate" title={node.name}>
          {node.name}
        </span>

        {hasDraft && (
          <span
            className="text-[11px] text-[var(--warn)] shrink-0 group-hover:hidden"
            title="有未同步的本地草稿"
          >
            草稿
          </span>
        )}

        <div
          className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onCreateNote(parentFolderId, parentFolderName)}
            title="在同级目录新建笔记"
            aria-label="在同级目录新建笔记"
            className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onCreateFolder(parentFolderId, parentFolderName)}
            title="在同级目录新建子文件夹"
            aria-label="在同级目录新建子文件夹"
            className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRenameNode(node)}
            title={`重命名「${node.name}」`}
            aria-label={`重命名 ${node.name}`}
            className="p-1 rounded-md text-paper-muted hover:text-paper-ink hover:bg-paper-active transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(node)}
            title={`删除「${node.name}」`}
            aria-label={`删除 ${node.name}`}
            className="p-1 rounded-md text-paper-muted hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile drawer backdrop (< 768px) */}
      <div
        className={`print:hidden fixed inset-0 z-30 bg-black/30 dark:bg-black/55 md:hidden transition-opacity duration-200 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCollapse}
        aria-hidden="true"
      />

      <aside
        aria-label="笔记目录侧边栏"
        className={`print:hidden fixed md:static inset-y-0 left-0 z-40 h-full w-[min(288px,84vw)] md:w-[272px] shrink-0 bg-paper-sidebar border-r border-paper-border flex flex-col safe-pt safe-pl transition-transform duration-200 ease-out shadow-xl md:shadow-none ${
          open ? 'translate-x-0' : '-translate-x-full md:hidden'
        }`}
      >
        {/* Top brand & collapse */}
        <div className="h-13 px-3.5 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onSelectWelcome}
            className="flex items-baseline gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper-accent/50 rounded-md px-1 py-0.5"
          >
            <span className="font-serif text-[18px] font-semibold tracking-tight text-paper-ink">
              小镇笔记
            </span>
            <span className="text-[12px] text-paper-faint font-normal">TownNote</span>
          </button>

          <button
            type="button"
            onClick={onCollapse}
            title="折叠侧边栏"
            aria-label="折叠侧边栏"
            className="p-1.5 rounded-lg text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Action buttons row */}
        <div className="px-3 pb-2.5 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onCreateNote(tree?.id, tree?.name)}
            disabled={!configured}
            title={configured ? '新建笔记' : '请先在设置中配置接口地址'}
            className="flex-1 h-8 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-paper-elevated border border-paper-border text-[12.5px] font-medium text-paper-ink hover:bg-paper-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5 shrink-0" />
            <span>新建笔记</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateFolder(tree?.id, tree?.name)}
            disabled={!configured}
            title={configured ? '新建项目（文件夹）' : '请先在设置中配置接口地址'}
            aria-label="新建项目"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-paper-elevated border border-paper-border text-paper-muted hover:text-paper-ink hover:bg-paper-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={!configured || loading}
            title={configured ? '刷新目录' : '请先在设置中配置接口地址'}
            aria-label="刷新目录"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-paper-elevated border border-paper-border text-paper-muted hover:text-paper-ink hover:bg-paper-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Local search input */}
        <div className="px-3 pb-2.5 shrink-0">
          <div className="relative flex items-center">
            <Search
              className="w-3.5 h-3.5 text-paper-faint absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜索文件名..."
              aria-label="按文件名过滤"
              className="w-full h-8 pl-8 pr-7 rounded-lg bg-paper-elevated/80 border border-paper-border text-[13px] text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="清空搜索"
                className="p-0.5 rounded text-paper-faint hover:text-paper-ink absolute right-2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Tree area */}
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {!configured ? (
            <div className="px-2 py-2 flex flex-col gap-3">
              <button
                type="button"
                onClick={onSelectWelcome}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13.5px] transition-colors cursor-pointer ${
                  activeNoteId === '__welcome_note__'
                    ? 'bg-paper-active text-paper-ink font-medium'
                    : 'text-paper-muted hover:text-paper-ink hover:bg-paper-hover'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-paper-accent shrink-0" />
                <span className="truncate">欢迎使用小镇笔记.md</span>
              </button>

              <div className="mx-1 mt-2 p-3.5 rounded-xl bg-paper-elevated/70 border border-paper-border text-xs text-paper-muted leading-relaxed">
                <p className="font-medium text-paper-ink mb-1">尚未连接 Google Drive</p>
                <p className="mb-3">
                  配置 Google Apps Script 接口地址与访问密码后，即可同步你的云端目录树。
                </p>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full h-8 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] font-medium hover:bg-paper-accent-hover transition-colors cursor-pointer"
                >
                  前往配置
                </button>
              </div>
            </div>
          ) : loading && !tree ? (
            <div className="px-2 py-2 flex flex-col gap-2" aria-label="目录加载中">
              {[72, 58, 84, 65, 50, 76].map((w, i) => (
                <div
                  key={i}
                  className="h-7 rounded-lg bg-paper-hover/80 animate-pulse"
                  style={{ width: `${w}%` }}
                />
              ))}
            </div>
          ) : !filtered ? (
            <div className="px-3 py-10 text-center text-xs text-paper-faint leading-relaxed">
              {searchQuery ? (
                <>
                  未找到包含「{searchQuery}」的文件
                  <br />
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="mt-2 text-paper-accent hover:underline cursor-pointer"
                  >
                    清除搜索条件
                  </button>
                </>
              ) : (
                <>
                  目录暂时为空
                  <br />
                  点击「刷新目录」或新建你的第一篇笔记
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {tree && (
                <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between text-[12px] text-paper-faint">
                  <span className="truncate font-medium">{tree.name || '云端笔记'}</span>
                </div>
              )}
              {renderTree(filtered, 0, true, tree?.id, tree?.name)}
            </div>
          )}
        </div>

        {/* Bottom footer: Settings & Theme */}
        <div className="p-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+0.625rem)] border-t border-paper-border flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex-1 h-9 px-2.5 inline-flex items-center gap-2 rounded-lg text-[13.5px] text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>设置</span>
            {!configured && (
              <span className="ml-auto text-[11px] text-[var(--warn)]">未配置</span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? '切换为暖纸浅色' : '切换为护眼深色'}
            aria-label={theme === 'dark' ? '切换为暖纸浅色' : '切换为护眼深色'}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>
    </>
  );
}
