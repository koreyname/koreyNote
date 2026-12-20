import { Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ApiConfig, DriveNode, NodeType } from '../types';
import { stripMdExtension } from '../utils/markdown';

/* -------------------------------------------------------------------------
 * Settings Modal
 * ------------------------------------------------------------------------- */
interface SettingsModalProps {
  open: boolean;
  initialConfig: ApiConfig | null;
  connecting: boolean;
  errorMessage: string | null;
  onSave: (config: ApiConfig) => void;
  onClear?: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  initialConfig,
  connecting,
  errorMessage,
  onSave,
  onClear,
  onClose,
}: SettingsModalProps) {
  const [apiUrl, setApiUrl] = useState(initialConfig?.apiUrl || '');
  const [token, setToken] = useState(initialConfig?.token || '');
  const [showToken, setShowToken] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setApiUrl(initialConfig?.apiUrl || '');
      setToken(initialConfig?.token || '');
      setLocalError(null);
      setShowToken(false);
    }
  }, [open, initialConfig]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !connecting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, connecting, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedUrl = apiUrl.trim();
    if (!trimmedUrl) {
      setLocalError('请输入 Google Apps Script Web App URL');
      return;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('invalid protocol');
      }
    } catch {
      setLocalError('请输入有效的 http/https 接口地址');
      return;
    }
    if (!token.trim()) {
      setLocalError('请输入访问密码（Secret Token）');
      return;
    }
    setLocalError(null);
    onSave({ apiUrl: trimmedUrl, token: token.trim() });
  };

  const displayError = localError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 dark:bg-black/60 backdrop-blur-[2px]"
      onClick={() => !connecting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-[480px] rounded-2xl bg-paper-elevated border border-paper-border shadow-lg animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-4 border-b border-paper-border flex items-center justify-between">
          <div>
            <h2
              id="settings-modal-title"
              className="font-serif text-lg font-semibold text-paper-ink"
            >
              连接设置
            </h2>
            <p className="text-xs text-paper-muted mt-0.5">
              配置 Google Apps Script Web App 地址与访问密码，凭证仅保存在本地浏览器。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={connecting}
            aria-label="关闭设置"
            className="p-1.5 rounded-lg text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gas-api-url" className="text-[13px] font-medium text-paper-ink">
              接口地址（API URL）
            </label>
            <input
              id="gas-api-url"
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              autoFocus
              className="w-full h-10 px-3 rounded-lg bg-paper-bg border border-paper-border text-[13.5px] font-mono text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="gas-token" className="text-[13px] font-medium text-paper-ink">
              访问密码（Secret Token）
            </label>
            <div className="relative flex items-center">
              <input
                id="gas-token"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="输入后端校验使用的密钥"
                className="w-full h-10 pl-3 pr-10 rounded-lg bg-paper-bg border border-paper-border text-[13.5px] font-mono text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? '隐藏密码' : '显示密码'}
                className="p-1.5 rounded-md text-paper-faint hover:text-paper-ink absolute right-1.5 cursor-pointer"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {displayError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-[13px] text-[var(--danger)] leading-snug">
              {displayError}
            </div>
          )}

          <p className="text-[12px] text-paper-faint leading-relaxed">
            所有同步请求均以 <code className="font-mono">POST</code> 与{' '}
            <code className="font-mono">text/plain;charset=utf-8</code> 发送，避免触发 Google Apps
            Script 跨域预检报错。
          </p>

          <div className="pt-2 flex items-center justify-between gap-3">
            {initialConfig && onClear ? (
              <button
                type="button"
                onClick={onClear}
                disabled={connecting}
                className="text-[13px] text-[var(--danger)] hover:underline cursor-pointer disabled:opacity-50"
              >
                清除配置
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={connecting}
                className="text-[13px] text-paper-muted hover:text-paper-ink transition-colors cursor-pointer disabled:opacity-50"
              >
                先体验示例笔记
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={connecting}
                className="h-9 px-4 rounded-lg border border-paper-border text-[13px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={connecting}
                className="h-9 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[13px] font-medium hover:bg-paper-accent-hover transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {connecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{connecting ? '连接中...' : '保存并连接'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Create Note / Folder Modal
 * ------------------------------------------------------------------------- */
interface CreateItemModalProps {
  open: boolean;
  type: NodeType;
  parentName?: string;
  submitting: boolean;
  onConfirm: (name: string) => void;
  onClose: () => void;
}

export function CreateItemModal({
  open,
  type,
  parentName,
  submitting,
  onConfirm,
  onClose,
}: CreateItemModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const isFile = type === 'file';
  const title = isFile ? '新建笔记' : '新建项目（文件夹）';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(isFile ? '请输入笔记名称' : '请输入项目文件夹名称');
      return;
    }
    if (/[\\/]/.test(trimmed)) {
      setError('名称中不能包含斜杠字符');
      return;
    }
    setError(null);
    onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 dark:bg-black/60 backdrop-blur-[2px]"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-modal-title"
        className="w-full max-w-[400px] rounded-2xl bg-paper-elevated border border-paper-border shadow-lg animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-3.5 border-b border-paper-border flex items-center justify-between">
          <div>
            <h2 id="create-modal-title" className="font-serif text-lg font-semibold text-paper-ink">
              {title}
            </h2>
            {parentName && (
              <p className="text-xs text-paper-muted mt-0.5 truncate max-w-[290px]">
                位置：{parentName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-lg text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="create-item-name" className="text-[13px] font-medium text-paper-ink">
              {isFile ? '笔记文件名' : '文件夹名称'}
            </label>
            <input
              id="create-item-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isFile ? '例如：周报记录（自动补全 .md）' : '例如：读书笔记'}
              autoFocus
              className="w-full h-10 px-3 rounded-lg bg-paper-bg border border-paper-border text-[13.5px] text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent transition-colors"
            />
            {isFile && (
              <p className="text-[12px] text-paper-faint">未填写后缀时将自动添加 .md</p>
            )}
          </div>

          {error && <p className="text-[12.5px] text-[var(--danger)]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 px-4 rounded-lg border border-paper-border text-[13px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[13px] font-medium hover:bg-paper-accent-hover transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? '创建中...' : '创建'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Confirm Delete Modal
 * ------------------------------------------------------------------------- */
interface ConfirmDeleteModalProps {
  open: boolean;
  node: DriveNode | null;
  deleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDeleteModal({
  open,
  node,
  deleting,
  onConfirm,
  onClose,
}: ConfirmDeleteModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, deleting, onClose]);

  if (!open || !node) return null;

  const isFolder = node.type === 'folder';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 dark:bg-black/60 backdrop-blur-[2px]"
      onClick={() => !deleting && onClose()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        className="w-full max-w-[400px] rounded-2xl bg-paper-elevated border border-paper-border shadow-lg animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-4">
          <h2 id="delete-modal-title" className="font-serif text-lg font-semibold text-paper-ink">
            确认删除{isFolder ? '文件夹' : '笔记'}？
          </h2>
          <p className="text-[13.5px] text-paper-muted mt-2 leading-relaxed">
            即将删除 <span className="font-medium text-paper-ink">「{node.name}」</span>
            {isFolder ? ' 及其中的全部内容。' : '。'}
            此操作将直接同步至 Google Drive（移至回收站或删除），请确认是否继续。
          </p>
        </div>

        <div className="px-6 pb-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="h-9 px-4 rounded-lg border border-paper-border text-[13px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="h-9 px-4 rounded-lg bg-[var(--danger)] text-white text-[13px] font-medium hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{deleting ? '删除中...' : '确认删除'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Rename File / Folder Modal
 * ------------------------------------------------------------------------- */
interface RenameModalProps {
  open: boolean;
  node: DriveNode | null;
  submitting: boolean;
  errorMessage: string | null;
  onConfirm: (newName: string) => void;
  onClose: () => void;
}

export function RenameModal({
  open,
  node,
  submitting,
  errorMessage,
  onConfirm,
  onClose,
}: RenameModalProps) {
  const [name, setName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && node) {
      const initial = node.type === 'file' ? stripMdExtension(node.name) : node.name;
      setName(initial);
      setLocalError(null);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [open, node]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open || !node) return null;

  const isFile = node.type === 'file';
  const originalBase = isFile ? stripMdExtension(node.name) : node.name;
  const displayError = localError || errorMessage;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError(isFile ? '请输入笔记名称' : '请输入文件夹名称');
      return;
    }
    if (/[\\/]/.test(trimmed)) {
      setLocalError('名称中不能包含 / 或 \\ 等非法字符');
      return;
    }
    const compareBase = isFile ? stripMdExtension(trimmed) : trimmed;
    if (compareBase === originalBase) {
      setLocalError(null);
      onClose();
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 dark:bg-black/60 backdrop-blur-[2px]"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-modal-title"
        className="w-full max-w-[400px] rounded-2xl bg-paper-elevated border border-paper-border shadow-lg animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-3.5 border-b border-paper-border flex items-center justify-between">
          <h2 id="rename-modal-title" className="font-serif text-lg font-semibold text-paper-ink">
            重命名{isFile ? '笔记' : '文件夹'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-lg text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rename-item-input" className="text-[13px] font-medium text-paper-ink">
              新名称
            </label>
            <input
              ref={inputRef}
              id="rename-item-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder={isFile ? '输入新的笔记名称（自动补全 .md）' : '输入新的文件夹名称'}
              className="w-full h-10 px-3 rounded-lg bg-paper-bg border border-paper-border text-[13.5px] text-paper-ink placeholder:text-paper-faint focus:outline-none focus:border-paper-accent transition-colors"
            />
            {isFile && (
              <p className="text-[12px] text-paper-faint">保存后后端将自动补全 .md 后缀</p>
            )}
          </div>

          {displayError && (
            <div className="px-3 py-2 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-[12.5px] text-[var(--danger)] leading-snug">
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 px-4 rounded-lg border border-paper-border text-[13px] font-medium text-paper-muted hover:text-paper-ink hover:bg-paper-hover transition-colors cursor-pointer disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-paper-accent text-[#FAF7F2] dark:text-[#151311] text-[13px] font-medium hover:bg-paper-accent-hover transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? '重命名中...' : '确认'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
