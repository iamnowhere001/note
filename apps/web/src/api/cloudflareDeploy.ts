/** 路线 B：应用内一键部署（仅桌面端；Cloudflare API 不接受浏览器跨源调用） */
import { tauriInvoke } from '../app/tauri.ts';

const PERMISSIONS = encodeURIComponent(
  JSON.stringify([
    { key: 'workers_scripts', type: 'edit' },
    { key: 'd1', type: 'edit' },
    { key: 'account_settings', type: 'read' },
  ]),
);

/** 预填最小权限的 Cloudflare API 令牌创建页 */
export const CF_TOKEN_URL = `https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=${PERMISSIONS}&accountId=*&zoneId=all&name=note-sync`;

export interface CfDeployResult {
  url: string;
  setupToken: string;
  accountId: string;
  databaseId: string;
  scriptName: string;
}

export function deployViaCloudflare(token: string): Promise<CfDeployResult> {
  return tauriInvoke<CfDeployResult>('cf_deploy', { token: token.trim() });
}
