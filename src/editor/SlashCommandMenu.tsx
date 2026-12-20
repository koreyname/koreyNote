import {
  CheckSquare,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  List,
  ListOrdered,
  Minus,
  Quote,
  Sigma,
  Table,
  Video,
} from 'lucide-react';

export interface SlashCommandItem {
  id: string;
  title: string;
  subtitle: string;
  keywords: string[];
  icon: typeof Heading1;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    title: '一级标题',
    subtitle: '大节主标题',
    keywords: ['h1', 'heading', 'title', 'bt', 'biaoti', '标题'],
    icon: Heading1,
  },
  {
    id: 'h2',
    title: '二级标题',
    subtitle: '章节小标题',
    keywords: ['h2', 'heading', 'subtitle', '标题'],
    icon: Heading2,
  },
  {
    id: 'h3',
    title: '三级标题',
    subtitle: '段落子标题',
    keywords: ['h3', 'heading', '标题'],
    icon: Heading3,
  },
  {
    id: 'bullet',
    title: '无序列表',
    subtitle: '圆点项目清单',
    keywords: ['ul', 'list', 'bullet', 'liebiao', '列表'],
    icon: List,
  },
  {
    id: 'ordered',
    title: '有序列表',
    subtitle: '编号步骤列表',
    keywords: ['ol', 'list', 'number', '编号', '列表'],
    icon: ListOrdered,
  },
  {
    id: 'task',
    title: '任务列表',
    subtitle: '可勾选待办事项',
    keywords: ['task', 'todo', 'check', 'daiban', '待办', '任务'],
    icon: CheckSquare,
  },
  {
    id: 'quote',
    title: '引用块',
    subtitle: '摘录或重点提示',
    keywords: ['quote', 'blockquote', 'yinyong', '引用'],
    icon: Quote,
  },
  {
    id: 'codeblock',
    title: '代码块',
    subtitle: '语法高亮与语言选择',
    keywords: ['code', 'pre', 'cpp', 'js', 'ts', 'py', 'daima', '代码'],
    icon: FileCode2,
  },
  {
    id: 'table',
    title: '表格',
    subtitle: '插入 3 × 3 数据表格',
    keywords: ['table', 'biaoge', '表格'],
    icon: Table,
  },
  {
    id: 'math',
    title: '数学公式',
    subtitle: 'LaTeX 块级公式',
    keywords: ['math', 'latex', 'katex', 'gongshi', '公式'],
    icon: Sigma,
  },
  {
    id: 'image',
    title: '上传图片',
    subtitle: '支持 PNG / JPG（≤ 20MB）',
    keywords: ['image', 'img', 'pic', 'png', 'jpg', 'tupian', '图片'],
    icon: ImagePlus,
  },
  {
    id: 'video',
    title: '上传视频',
    subtitle: '支持 MP4（≤ 20MB）',
    keywords: ['video', 'mp4', 'shipin', '视频'],
    icon: Video,
  },
  {
    id: 'hr',
    title: '分割线',
    subtitle: '插入水平分隔线',
    keywords: ['hr', 'divider', 'line', '分割线'],
    icon: Minus,
  },
];

interface SlashCommandMenuProps {
  open: boolean;
  items: SlashCommandItem[];
  selectedIndex: number;
  position: { top: number; left: number };
  onSelect: (item: SlashCommandItem) => void;
  onHover: (index: number) => void;
}

export function SlashCommandMenu({
  open,
  items,
  selectedIndex,
  position,
  onSelect,
  onHover,
}: SlashCommandMenuProps) {
  if (!open || items.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="斜杠命令菜单"
      style={{
        top: position.top,
        left: position.left,
      }}
      className="fixed z-50 w-[236px] max-h-[300px] overflow-y-auto py-1.5 rounded-xl bg-paper-elevated border border-paper-border shadow-lg animate-fade-slide-in"
    >
      <div className="px-3 py-1 text-[11px] text-paper-faint select-none">快速插入</div>
      {items.map((item, idx) => {
        const Icon = item.icon;
        const active = idx === selectedIndex;
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={active}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
            onMouseEnter={() => onHover(idx)}
            className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
              active ? 'bg-paper-accent-soft text-paper-ink' : 'text-paper-ink hover:bg-paper-hover'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                active
                  ? 'border-paper-accent/30 bg-paper-elevated text-paper-accent'
                  : 'border-paper-border bg-paper-bg text-paper-muted'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium leading-tight truncate">{item.title}</div>
              <div className="text-[11.5px] text-paper-faint leading-tight mt-0.5 truncate">
                {item.subtitle}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
