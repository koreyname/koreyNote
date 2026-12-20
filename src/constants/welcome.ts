export const WELCOME_NOTE_ID = '__welcome_note__';
export const WELCOME_NOTE_NAME = '欢迎使用小镇笔记.md';

export const WELCOME_MARKDOWN = `# 欢迎使用小镇笔记（TownNote）

小镇笔记现已升级为语雀风格的**所见即所得实时编辑器**。在温润护眼的暖纸画布上直接书写，所见即最终排版；需要查看原文时，可随时点击右上角切换为「源码模式」。

> **当前处于示例预览模式**。点击左侧边栏底部的「设置」填入你的 \`API URL\` 与 \`Secret Token\`，即可同步 Google Drive 目录并解锁 PNG/JPG 图片与 MP4 视频上传能力。

## 实时语法与快捷操作

- **实时语法转换**：行首输入 \`# \` 转为标题，\`> \` 转为引用块，\`- \` 转为无序列表，\`\` \`\`\`cpp \`\` 回车即生成带语言选择的语法高亮代码块。
- **斜杠命令菜单**：在空行或行首输入 \`/\`，支持方向键上下选择，快速插入标题、表格、公式、代码块、图片或视频。
- **表格悬浮操作条**：点击下方表格的任意单元格，表格上方会自动出现增删行列操作条。
- **点击编辑公式**：文档中的行内公式与块级公式均实时渲染，点击任意公式即可弹窗编辑 LaTeX 源码。
- **拖拽 / 粘贴上传**：连接后端后，可点击工具栏图标、直接拖拽文件，或使用 \`Ctrl + V\` 粘贴剪贴板截图，自动上传至 Google Drive 的 \`assets\` 目录。

## 待办体验清单

- [x] 体验单栏所见即所得实时排版
- [x] 尝试在空白行输入 \`/\` 呼出斜杠命令菜单
- [x] 点击下方数学公式弹窗修改 LaTeX 源码
- [ ] 在设置中配置 Google Apps Script 地址与密码
- [ ] 试着拖入一张 PNG/JPG 图片或 MP4 视频

## 后端接口速览

| 操作 | \`action\` 参数 | 关键字段 | 说明 |
| :--- | :--- | :--- | :--- |
| 获取目录树 | \`list\` | \`token\` | 返回文件夹与 \`.md\` 树形结构 |
| 读取笔记 | \`read\` | \`fileId\` | 加载指定笔记正文并渲染进编辑器 |
| 保存 / 新建 | \`save\` | \`fileId\` 或 \`folderId\`, \`name\`, \`content\` | 将编辑器内容序列化为标准 Markdown 保存 |
| 新建项目 | \`createFolder\` | \`parentId\`, \`name\` | 创建子文件夹 |
| 删除节点 | \`delete\` | \`id\`, \`type\` | 删除文件或文件夹（二次确认） |
| 上传媒体 | \`uploadAsset\` | \`folderId\`, \`fileName\`, \`mimeType\`, \`base64\` | 上传图片或 MP4 视频（上限 20MB） |

## 语法高亮代码块

点击代码块右上角下拉菜单即可随时切换编程语言，右侧按钮支持一键复制：

\`\`\`typescript
export async function uploadAsset(apiUrl: string, token: string, base64: string) {
  const res = await fetch(apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      token,
      action: 'uploadAsset',
      fileName: \`\${Date.now()}_screenshot.png\`,
      mimeType: 'image/png',
      base64,
    }),
  });
  return res.json();
}
\`\`\`

## 数学公式（点击即可编辑）

行内公式示例：质能方程 $E = mc^2$ 与欧拉恒等式 $e^{i\\pi} + 1 = 0$。

$$
f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} \\exp\\left(-\\frac{(x - \\mu)^2}{2\\sigma^2}\\right)
$$

## 快捷键参考

- \`Ctrl + S\` / \`Cmd + S\`：手动保存当前笔记至 Google Drive
- \`/\`：在行首打开斜杠命令菜单
- \`Ctrl + V\` / \`Cmd + V\`：粘贴剪贴板截图并自动上传
`;
