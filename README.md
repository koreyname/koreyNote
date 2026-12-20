<div align="center">
  <img src="public/logo.svg" alt="小镇笔记 TownNote Logo" width="108" height="108" />

  <h1>小镇笔记 · TownNote</h1>

  <p>
    现代、极简、暖纸护眼风格的在线 Markdown 笔记工作台。<br />
    语雀风所见即所得实时编辑 · 直连 Google Drive 同步 · 零服务器成本
  </p>

  <p>
    <a href="#一绑定-google-drive--部署-google-apps-script">绑定 Google Drive</a> ·
    <a href="#二本地运行与前端部署">本地运行与部署</a> ·
    <a href="#三核心特性">核心特性</a> ·
    <a href="#四后端接口规范">接口规范</a> ·
    <a href="#五常见问题排查">常见问题</a>
  </p>
</div>

---

## 一、绑定 Google Drive 与部署 Google Apps Script

本应用**不需要**申请 Google Cloud OAuth 客户端或配置任何登录流程，只需在 [script.google.com](https://script.google.com/) 部署一个极简的 Web App 脚本作为接口，即可安全读写你自己的 Google Drive。

### 第 1 步：在 Google Drive 创建笔记根目录

1. 打开 [Google Drive](https://drive.google.com/)，新建一个文件夹（例如 `TownNote`）。
2. 进入该文件夹，查看浏览器地址栏 URL：
   ```text
   https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz123456
   ```
3. 复制 `folders/` 后面的那一串字符，这就是你的 **`ROOT_FOLDER_ID`**。

### 第 2 步：在 script.google.com 创建项目并粘贴代码

1. 打开 [https://script.google.com/](https://script.google.com/)，点击左上角 **「新项目（New project）」**。
2. 将编辑器中默认的 `Code.gs` 内容清空，完整粘贴以下代码，并修改顶部的两个常量：
   - `ROOT_FOLDER_ID`：填入第 1 步复制的文件夹 ID
   - `SECRET_TOKEN`：自定义一个强访问密码（连接前端时需要填写相同的密码）

```javascript
// ==================== 请修改以下两项配置 ====================
const ROOT_FOLDER_ID = 'YOUR_GOOGLE_DRIVE_FOLDER_ID'; // 你的 Google Drive 根文件夹 ID
const SECRET_TOKEN = 'YOUR_SECRET_TOKEN';             // 自定义访问密码（勿泄漏给他人）
// ==========================================================

const ASSETS_FOLDER_NAME = 'assets';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    success: true,
    message: 'PaperNote Google Apps Script API is running.',
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (!body.token || body.token !== SECRET_TOKEN) {
      return jsonResponse({ success: false, error: '访问密码（Secret Token）错误' });
    }

    switch (body.action) {
      case 'list': {
        const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
        return jsonResponse({ success: true, data: buildTree(root) });
      }

      case 'read': {
        if (!body.fileId) {
          return jsonResponse({ success: false, error: '缺少 fileId 参数' });
        }
        const file = DriveApp.getFileById(body.fileId);
        return jsonResponse({
          success: true,
          data: {
            id: file.getId(),
            name: file.getName(),
            content: file.getBlob().getDataAsString('UTF-8'),
          },
        });
      }

      case 'save': {
        const content = typeof body.content === 'string' ? body.content : '';
        if (body.fileId) {
          const existing = DriveApp.getFileById(body.fileId);
          existing.setContent(content);
          return jsonResponse({
            success: true,
            id: existing.getId(),
            name: existing.getName(),
          });
        }
        const targetFolderId = body.folderId || ROOT_FOLDER_ID;
        const folder = DriveApp.getFolderById(targetFolderId);
        const rawName = (body.name || '未命名笔记.md').trim();
        const fileName = /\.md$/i.test(rawName) ? rawName : rawName + '.md';
        const created = folder.createFile(fileName, content, 'text/markdown');
        return jsonResponse({
          success: true,
          id: created.getId(),
          name: created.getName(),
        });
      }

      case 'createFolder': {
        const folderName = (body.name || '').trim();
        if (!folderName) {
          return jsonResponse({ success: false, error: '文件夹名称不能为空' });
        }
        const parent = DriveApp.getFolderById(body.parentId || ROOT_FOLDER_ID);
        const createdFolder = parent.createFolder(folderName);
        return jsonResponse({
          success: true,
          id: createdFolder.getId(),
          name: createdFolder.getName(),
        });
      }

      case 'delete': {
        if (!body.id) {
          return jsonResponse({ success: false, error: '缺少 id 参数' });
        }
        if (body.type === 'folder') {
          DriveApp.getFolderById(body.id).setTrashed(true);
        } else {
          DriveApp.getFileById(body.id).setTrashed(true);
        }
        return jsonResponse({ success: true });
      }

      case 'rename': {
        if (!body.id || !body.newName) {
          return jsonResponse({ success: false, error: '缺少 id 或 newName 参数' });
        }
        const trimmedName = String(body.newName).trim();
        if (!trimmedName || /[\\/]/.test(trimmedName)) {
          return jsonResponse({ success: false, error: '名称不能为空或包含斜杠字符' });
        }
        if (body.type === 'folder') {
          const targetFolder = DriveApp.getFolderById(body.id);
          targetFolder.setName(trimmedName);
          return jsonResponse({
            success: true,
            id: targetFolder.getId(),
            name: targetFolder.getName(),
          });
        }
        const finalFileName = /\.md$/i.test(trimmedName) ? trimmedName : trimmedName + '.md';
        const targetFile = DriveApp.getFileById(body.id);
        targetFile.setName(finalFileName);
        return jsonResponse({
          success: true,
          id: targetFile.getId(),
          name: targetFile.getName(),
        });
      }

      case 'uploadAsset': {
        if (!body.base64) {
          return jsonResponse({ success: false, error: '缺少 base64 文件内容' });
        }
        const parentFolder = DriveApp.getFolderById(body.folderId || ROOT_FOLDER_ID);
        const assetsFolder = getOrCreateSubFolder(parentFolder, ASSETS_FOLDER_NAME);
        const mimeType = body.mimeType || 'image/png';
        const fileName = body.fileName || (Date.now() + '_asset');

        const decoded = Utilities.base64Decode(body.base64);
        const blob = Utilities.newBlob(decoded, mimeType, fileName);
        const file = assetsFolder.createFile(blob);

        // 设置为「知道链接的任何人可查看」，以便前端图片/视频正常预览
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

        const isVideo = mimeType.indexOf('video/') === 0;
        const fileId = file.getId();
        const url = isVideo
          ? 'https://drive.google.com/file/d/' + fileId + '/preview'
          : 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1600';

        return jsonResponse({
          success: true,
          id: fileId,
          name: file.getName(),
          type: isVideo ? 'video' : 'image',
          url: url,
        });
      }

      default:
        return jsonResponse({ success: false, error: '未知操作：' + body.action });
    }
  } catch (err) {
    return jsonResponse({
      success: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function getOrCreateSubFolder(parentFolder, name) {
  const iter = parentFolder.getFoldersByName(name);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(name);
}

function buildTree(folder) {
  const children = [];

  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    const sub = subFolders.next();
    if (sub.getName() === ASSETS_FOLDER_NAME) continue;
    children.push(buildTree(sub));
  }

  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (/\.md$/i.test(file.getName())) {
      children.push({
        id: file.getId(),
        name: file.getName(),
        type: 'file',
      });
    }
  }

  return {
    id: folder.getId(),
    name: folder.getName(),
    type: 'folder',
    children: children,
  };
}
```

### 第 3 步：部署为 Web 应用（关键配置）

1. 点击右上角 **「部署（Deploy）」→「新建部署（New deployment）」**。
2. 点击左侧齿轮图标「选择类型」，勾选 **「Web 应用（Web app）」**。
3. **关键权限设置**：
   - **执行身份（Execute as）**：选择 **「我（Me）」**
   - **谁可以访问（Who has access）**：选择 **「所有人（Anyone）」**
   > 说明：选择「所有人」仅代表接口地址可被你的浏览器跨域访问，实际所有读写操作均受 `SECRET_TOKEN` 校验保护。
4. 点击 **「部署（Deploy）」**。首次部署会提示授权 Google Drive 访问权限：
   - 点击「授权访问（Authorize access）」→ 选择你的 Google 账号
   - 若出现「Google 尚未验证此应用」，点击 **「高级（Advanced）」→「转至 xxx（不安全）」→「允许（Allow）」**
5. 复制生成的 **Web 应用网址**（以 `/exec` 结尾）：
   ```text
   https://script.google.com/macros/s/AKfycb.../exec
   ```

### 第 4 步：在小镇笔记中填写配置

1. 打开「小镇笔记 TownNote」，首次访问会自动弹出 **「连接设置」** 弹窗（也可点击左侧边栏底部 **「设置」** 打开）。
2. 填入 **接口地址（API URL）**（第 3 步的 `/exec` 地址）和 **访问密码（Secret Token）**（第 2 步自定义的密钥）。
3. 点击 **「保存并连接」**，连接成功后自动拉取你的 Google Drive 目录树。

> 凭证仅保存在你当前浏览器的 `localStorage` 中，不会上传到任何第三方服务器。

---

## 二、本地运行与前端部署

### 环境要求

- Node.js 18 或更高版本
- npm（或 bun / pnpm）

### 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器
npm run dev

# 3. 类型检查
npm run lint

# 4. 构建生产版本（产物输出至 dist/）
npm run build

# 5. 本地预览生产构建
npm run preview
```

### 一键部署为在线静态站点

本项目为纯前端 React + Vite 单页应用，打包后可免费托管在任意静态平台：

- **Vercel**：导入 GitHub 仓库 → Framework Preset 选择 `Vite` → Build Command `npm run build` → Output Directory `dist` → 部署即可。
- **Netlify**：导入仓库 → Build command `npm run build` → Publish directory `dist`。
- **Cloudflare Pages**：连接仓库 → 构建命令 `npm run build` → 输出目录 `dist`。
- **GitHub Pages**：在 `vite.config.ts` 中配置 `base: '/你的仓库名/'` 后通过 GitHub Actions 发布 `dist` 目录。

> 所有静态部署平台均**无需配置任何后端环境变量**，用户在浏览器界面中自行填写自己的 Google Apps Script URL 与 Token 即可使用。

---

## 三、核心特性

- **语雀风格所见即所得编辑器（Tiptap v3）**：默认单栏实时排版，支持与 **Markdown 源码模式** 一键切换，完整双向序列化。
- **实时语法转换（Input Rules）**：行首输入 `# ` 转标题、`> ` 转引用、`- ` 转列表、`- [ ] ` 转任务清单、```` ```cpp ```` 回车生成带语言下拉框与语法高亮的代码块。
- **`/` 斜杠命令菜单**：在行首或空白处输入 `/` 呼出悬浮菜单，支持方向键上下选择、回车快速插入标题、列表、引用、代码块、表格、公式、图片与视频。
- **表格悬浮操作条**：点击任意表格单元格时自动浮现操作条，支持上下插行、删行、左右插列、删列、表头开关与删除表格。
- **LaTeX 数学公式**：支持行内 `$...$` 与块级 `$$...$$` 实时 KaTeX 渲染，点击公式即可弹窗编辑源码并实时预览。
- **图片与 MP4 视频直传**：支持工具栏上传、拖拽到编辑区以及 `Ctrl+V / Cmd+V` 粘贴剪贴板截图，自动存入当前笔记所在目录的 `assets/` 子文件夹（前端校验 20MB 上限）；图片保存为 `![name](url)`，视频以 `<iframe ...></iframe>` 嵌入并在重开文件后无损还原。
- **暖纸护眼双主题**：默认温润宣纸米白画布，支持一键切换护眼深色模式。
- **手动保存 + 本地草稿防丢失**：按 `Ctrl+S` / `Cmd+S` 同步云端，编辑时自动缓存本地草稿，刷新或重开时可恢复或放弃。
- **目录树与文章大纲**：左侧可折叠目录树（含本地文件名搜索、悬停新建/删除与二次确认）与右侧可折叠标题大纲联动定位，底部静默展示字数 / 字符 / 行数 / 预计阅读时长。

---

## 四、后端接口规范

为了避免触发浏览器的 CORS `OPTIONS` 预检请求，前端所有请求均严格遵循以下格式：

- **请求方法**：`POST`
- **重定向上下文**：`redirect: 'follow'`
- **请求头**：`Content-Type: text/plain;charset=utf-8`（**请勿**使用 `application/json`）
- **请求体**：JSON 字符串，每次请求均携带 `token` 字段

| 操作 | `action` | 请求参数 | 响应示例 |
| :--- | :--- | :--- | :--- |
| 获取目录树 | `list` | `token` | `{ "success": true, "data": { "id", "name", "type": "folder", "children": [...] } }` |
| 读取笔记 | `read` | `token`, `fileId` | `{ "success": true, "data": { "id", "name", "content" } }` |
| 更新已有笔记 | `save` | `token`, `fileId`, `content` | `{ "success": true, "id", "name" }` |
| 新建笔记 | `save` | `token`, `folderId?`, `name`, `content` | `{ "success": true, "id", "name" }` |
| 新建项目文件夹 | `createFolder` | `token`, `parentId?`, `name` | `{ "success": true, "id", "name" }` |
| 删除文件/文件夹 | `delete` | `token`, `id`, `type` (`"file"` \| `"folder"`) | `{ "success": true }` |
| 重命名文件/文件夹 | `rename` | `token`, `id`, `type` (`"file"` \| `"folder"`), `newName` | `{ "success": true, "id", "name" }` |
| 上传图片/视频 | `uploadAsset` | `token`, `folderId?`, `fileName`, `mimeType`, `base64` | `{ "success": true, "id", "name", "type": "image" \| "video", "url" }` |

---

## 五、快捷键参考

| 快捷键 | 功能 |
| :--- | :--- |
| `Ctrl + S` / `Cmd + S` | 手动保存当前笔记至 Google Drive |
| `/` | 在所见即所得模式下呼出斜杠命令菜单 |
| `↑` / `↓` / `Enter` / `Esc` | 在斜杠命令菜单中切换、确认或关闭 |
| `Ctrl + V` / `Cmd + V` | 粘贴剪贴板截图并自动上传（已连接后端时） |
| `Tab` | 源码模式下插入两个空格缩进 |

---

## 六、常见问题排查

### 1. 提示「无法连接后端接口」或 CORS 报错
- 确认 Google Apps Script 部署时，「谁可以访问」选择的是 **「所有人（Anyone）」**，而不是「仅我自己」。
- 确认填写的 `API URL` 是以 `/exec` 结尾的部署地址，而不是 `/dev` 测试地址或编辑页 URL。

### 2. 修改了 `Code.gs` 后没有生效
- Google Apps Script 每次修改代码后，**必须重新发布新版本**：点击 **「部署」→「管理部署」→ 编辑图标 → 版本选择「新版本（New version）」→「部署」**。直接按保存不会更新线上 `/exec` 接口。

### 3. 提示「文件过大」无法上传
- 受 Google Apps Script 单次请求体限制，前端默认限制上传文件不超过 **20MB**。更大的视频建议先直接上传至 Google Drive，设为知道链接可查看后插入预览链接。

### 4. 删除文件会彻底消失吗？
- 上述参考 `Code.gs` 使用 `setTrashed(true)`，删除操作只会将文件或文件夹移入 Google Drive **回收站**，仍可随时找回。

### 5. 图片偶尔无法加载怎么办？
- 上述脚本默认返回 `https://drive.google.com/thumbnail?id=...&sz=w1600`。如果你的网络环境访问异常，也可尝试改为 `https://lh3.googleusercontent.com/d/` + `fileId`。

---

## 许可

Apache-2.0
