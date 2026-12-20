import type {
  ApiConfig,
  DriveNode,
  GasResponse,
  NodeType,
  ReadNoteData,
  UploadedAsset,
  UploadAssetResponse,
} from '../types';

/**
 * 统一向 Google Apps Script Web App 发送无预检 POST 请求。
 * 注意：必须使用 'text/plain;charset=utf-8' 作为 Content-Type，
 * 并显式设置 redirect: 'follow'，避免触发 CORS OPTIONS 预检及重定向问题。
 */
async function postGas<T = unknown>(
  config: ApiConfig,
  payload: Record<string, unknown>
): Promise<GasResponse<T> & Record<string, unknown>> {
  const url = config.apiUrl.trim();
  if (!url) {
    throw new Error('请先在设置中配置 Google Apps Script 接口地址');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        token: config.token,
        ...payload,
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : '网络异常';
    throw new Error(`无法连接后端接口：${detail}。请确认 Web App URL 正确且已允许匿名访问。`);
  }

  if (!response.ok) {
    throw new Error(`接口响应异常（HTTP ${response.status}），请检查 Google Apps Script 部署状态`);
  }

  const rawText = await response.text();
  let parsed: GasResponse<T> & Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as GasResponse<T> & Record<string, unknown>;
  } catch {
    throw new Error('后端返回内容不是有效的 JSON，请确认 URL 是否为 Google Apps Script Web App 地址');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('后端返回数据结构无效');
  }

  if (!parsed.success) {
    throw new Error(parsed.error || '操作失败，后端未返回具体原因');
  }

  return parsed;
}

export async function listDriveTree(config: ApiConfig): Promise<DriveNode> {
  const res = await postGas<DriveNode>(config, { action: 'list' });
  if (!res.data) {
    throw new Error('后端未返回目录树数据');
  }
  return res.data;
}

export async function readNote(config: ApiConfig, fileId: string): Promise<ReadNoteData> {
  const res = await postGas<ReadNoteData>(config, {
    action: 'read',
    fileId,
  });
  if (!res.data) {
    throw new Error('后端未返回笔记内容');
  }
  return {
    id: res.data.id || fileId,
    name: res.data.name || '未命名笔记.md',
    content: typeof res.data.content === 'string' ? res.data.content : '',
  };
}

export async function saveExistingNote(
  config: ApiConfig,
  fileId: string,
  content: string
): Promise<{ id: string; name?: string }> {
  const res = await postGas(config, {
    action: 'save',
    fileId,
    content,
  });
  return {
    id: res.id || fileId,
    name: res.name,
  };
}

export async function createNoteFile(
  config: ApiConfig,
  params: { folderId?: string; name: string; content: string }
): Promise<{ id: string; name: string }> {
  const payload: Record<string, unknown> = {
    action: 'save',
    name: params.name,
    content: params.content,
  };
  if (params.folderId) {
    payload.folderId = params.folderId;
  }
  const res = await postGas(config, payload);
  if (!res.id) {
    throw new Error('新建笔记成功，但后端未返回文件 ID');
  }
  return {
    id: res.id,
    name: res.name || params.name,
  };
}

export async function createProjectFolder(
  config: ApiConfig,
  params: { parentId?: string; name: string }
): Promise<{ id: string; name: string }> {
  const payload: Record<string, unknown> = {
    action: 'createFolder',
    name: params.name,
  };
  if (params.parentId) {
    payload.parentId = params.parentId;
  }
  const res = await postGas(config, payload);
  if (!res.id) {
    throw new Error('新建项目成功，但后端未返回文件夹 ID');
  }
  return {
    id: res.id,
    name: res.name || params.name,
  };
}

export async function deleteDriveNode(
  config: ApiConfig,
  id: string,
  type: NodeType
): Promise<void> {
  await postGas(config, {
    action: 'delete',
    id,
    type,
  });
}

export async function renameDriveNode(
  config: ApiConfig,
  params: { id: string; type: NodeType; newName: string }
): Promise<{ id: string; name: string }> {
  const res = await postGas(config, {
    action: 'rename',
    id: params.id,
    type: params.type,
    newName: params.newName,
  });
  return {
    id: res.id || params.id,
    name: res.name || params.newName,
  };
}

export function fileToRawBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('读取本地文件失败，请重试'));
    reader.readAsDataURL(file);
  });
}

export const MAX_ASSET_BYTES = 20 * 1024 * 1024; // 20MB

export async function uploadAssetFile(
  config: ApiConfig,
  params: { file: File; folderId?: string }
): Promise<UploadedAsset> {
  const { file, folderId } = params;
  if (file.size > MAX_ASSET_BYTES) {
    throw new Error('文件过大，建议直接上传到 Google Drive 后插入链接');
  }

  const base64 = await fileToRawBase64(file);
  const safeOriginalName = file.name || (file.type.startsWith('video/') ? 'video.mp4' : 'image.png');
  const fileName = `${Date.now()}_${safeOriginalName}`;

  const payload: Record<string, unknown> = {
    action: 'uploadAsset',
    fileName,
    mimeType: file.type || (fileName.endsWith('.mp4') ? 'video/mp4' : 'image/png'),
    base64,
  };
  if (folderId) {
    payload.folderId = folderId;
  }

  const res = (await postGas(config, payload)) as unknown as UploadAssetResponse;
  if (!res.url) {
    throw new Error(res.error || '上传成功，但后端未返回媒体地址');
  }

  const inferredType: 'image' | 'video' =
    res.type === 'video' || file.type.startsWith('video/') ? 'video' : 'image';

  return {
    id: res.id || '',
    name: res.name || fileName,
    type: inferredType,
    url: res.url,
  };
}
