/** 协议层 UUID 校验（单独成文件：uuid.ts 保持纯 TS 工具供 Web 首屏使用，避免把 Zod 打进首屏） */
import { z } from 'zod';
import { isUuid } from './uuid.ts';

export const uuidSchema = z.string().refine(isUuid, { message: '需要 UUID' });
