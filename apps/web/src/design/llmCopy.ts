/** 可选大模型增强专属文案与预设（并入 copy.ts，守住单文件 ≤ 600 行；ADR-0032）
 *  只描述 L1 可选大模型：默认关闭、只存本机、只在用户主动点击时发送提示模板限定的最少片段。 */
export type LlmProviderId = 'deepseek' | 'qwen' | 'ark' | 'zhipu' | 'moonshot' | 'openai' | 'custom';
/** 最多保存的模型配置数（设置页「AI 配置」多模型列表上限） */
export const MAX_LLM_PROFILES = 12;
export type LlmErrorCode =
  | 'off'
  | 'config'
  | 'auth'
  | 'rate_limit'
  | 'not_found'
  | 'bad_request'
  | 'server'
  | 'http'
  | 'network'
  | 'timeout'
  | 'bad_response'
  | 'truncated'
  | 'empty_reply'
  | 'invalid_output';

export interface LlmProviderPreset {
  id: LlmProviderId;
  label: string;
  baseUrl: string;
  model: string;
  /** 常用模型（一键切换，仍可手动输入其它模型名） */
  models: readonly string[];
  /** 官方 API Key 获取页（没有确认的官方入口则为 null，不展示链接） */
  keyUrl: string | null;
}

/** OpenAI 兼容服务预设：只预填地址与当前主推模型（2026-12 核对官方文档），用户可改；API Key 永远由用户填写、只存本机 */
export const LLM_PROVIDER_PRESETS: readonly LlmProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
  },
  {
    id: 'qwen',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
    keyUrl: null,
  },
  {
    id: 'ark',
    label: '豆包（火山方舟）',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-seed-2-2-turbo-261215',
    models: ['doubao-seed-2-2-turbo-261215', 'doubao-seed-2-1-pro-260915'],
    keyUrl: null,
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-5.4',
    models: ['glm-5.4', 'glm-5.1'],
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'kimi-k3.1-pro',
    models: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed'],
    keyUrl: null,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-5.4-mini',
    models: ['gpt-5.4-mini', 'gpt-5.4-nano'],
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  { id: 'custom', label: '自定义（OpenAI 兼容）', baseUrl: '', model: '', models: [], keyUrl: null },
] as const;

export const LLM_COPY = {
  llmGroup: 'AI 配置',
  llmSwitchLabel: '启用 AI 增强',
  llmDesc:
    '接入你自己的 OpenAI 兼容服务，用于单卡与对读批注、周记批注、认知地图解读、文档 AI、相关笔记挑选、标签建议与本周一页；不开启就不会发出任何外部请求。',
  llmProfilesLabel: '已保存的模型',
  llmProfileAdd: '添加模型',
  llmProfileUntitled: '未填模型',
  llmProfileDelete: '删除当前配置',
  llmProfileDeleteAction: '删除',
  llmProfileLimit: '最多保存 12 个模型，先删除一个再添加。',
  llmStateOn: '已开启',
  llmStateOff: '已关闭',
  llmStatePending: '待完成配置',
  llmProviderLabel: '服务商',
  llmEnableHint: '填好 API 地址、模型与 API Key 后即可打开。',
  llmMissingBadge: '待填写',
  llmBaseUrlLabel: 'API 地址',
  llmBaseUrlDesc: 'OpenAI 兼容的接口根地址，程序会请求它下面的 /chat/completions。',
  llmBaseUrlPlaceholder: 'https://…/v1',
  llmEndpointPrefix: '实际请求：',
  llmModelLabel: '模型',
  llmModelPlaceholder: '例如 deepseek-flash',
  llmModelQuickLabel: '常用模型',
  llmKeyLabel: 'API Key',
  llmKeyDesc: '本机服务（localhost / 127.0.0.1）可留空；请勿在不信任的共享设备上填写。',
  llmKeyPlaceholder: '粘贴 API Key（本机模型可留空）',
  llmGetKey: '获取 API Key',
  llmProviderSwitched: '已切换服务商，并清空原来的 API Key；请填写新服务商的密钥。',
  llmShowKey: '显示 API Key',
  llmHideKey: '隐藏 API Key',
  llmIssueBaseUrl:
    'API 地址需要是 https:// 开头的完整地址（本机地址可用 http://localhost 或 http://127.0.0.1 加端口）。',
  llmIssueModel: '请填写模型名称。',
  llmIssueKey: '远程服务需要填写 API Key；只有本机地址可以留空。',
  llmTest: '测试连接',
  llmTesting: '正在连接…',
  llmEnableNow: '立即启用',
  llmFootNote: '开关未开启也能先测试：测试只发一条固定短消息，不带笔记内容；AI 结果只缓存在这台设备。',
  llmPrivacyNote:
    '只在点击某项 AI 能力并确认发送预览后，才把完成该次功能所需的最少片段发给你填写的服务商；密钥与配置只存在这台设备，不同步、不进备份。',
  llmErrOff: 'AI 增强未开启，先到 设置 › 智能 里配置并打开。',
  llmErrConfig: '配置还不完整，请到 设置 › 智能 检查地址、模型与密钥。',
  llmErrAuth: 'API Key 无效或没有权限，请检查后重试。',
  llmErrRateLimit: '请求太频繁或额度不足，稍后再试。',
  llmErrNotFound: '接口地址或模型名不对，服务返回了未找到。',
  llmErrBadRequest: '请求被模型服务拒绝，请检查模型名与接口地址。',
  llmErrServer: '模型服务暂时不可用，稍后再试。',
  llmErrHttp: '模型服务返回了异常，稍后再试。',
  llmErrNetwork: '连不上模型服务：检查网络，并确认服务允许浏览器跨域访问。',
  llmErrTimeout: '模型服务响应超时，稍后再试。',
  llmErrBadResponse: '模型服务返回的不是 OpenAI 兼容的接口数据，请检查 API 地址是否填错。',
  llmErrTruncated: '模型输出达到长度上限被截断，请再试一次或换一个模型。',
  llmErrEmptyReply: '模型没有返回正文：可能只输出了思考过程，或被服务拦截。请再试一次，或换一个非推理模型。',
  llmErrInvalidOutput: '模型这次没给出合格的结果，再试一次。',
  llmMapAsk: '用 AI 解读',
  llmMapBusy: '正在解读…',
  /** 请求进行中的停止动作：只停止等待，请求在后台跑完后照常记用量、可缓存的写缓存 */
  llmStop: '停止',
  llmStopped: '已停止等待，后台会跑完这一次（照常计入用量）。',
} as const;

/** 连接测试请求模板：只发送一句固定探针，不带任何笔记内容 */
export const LLM_PROBE_PROMPT = {
  system: '你是连接测试助手，只回复最简短的话。',
  user: '只回复：连接正常',
} as const;

export function llmProviderPreset(id: string): LlmProviderPreset {
  return (
    LLM_PROVIDER_PRESETS.find((preset) => preset.id === id) ?? LLM_PROVIDER_PRESETS[LLM_PROVIDER_PRESETS.length - 1]!
  );
}

export function llmErrorText(code: LlmErrorCode): string {
  switch (code) {
    case 'off':
      return LLM_COPY.llmErrOff;
    case 'config':
      return LLM_COPY.llmErrConfig;
    case 'auth':
      return LLM_COPY.llmErrAuth;
    case 'rate_limit':
      return LLM_COPY.llmErrRateLimit;
    case 'not_found':
      return LLM_COPY.llmErrNotFound;
    case 'bad_request':
      return LLM_COPY.llmErrBadRequest;
    case 'server':
      return LLM_COPY.llmErrServer;
    case 'timeout':
      return LLM_COPY.llmErrTimeout;
    case 'bad_response':
      return LLM_COPY.llmErrBadResponse;
    case 'truncated':
      return LLM_COPY.llmErrTruncated;
    case 'empty_reply':
      return LLM_COPY.llmErrEmptyReply;
    case 'invalid_output':
      return LLM_COPY.llmErrInvalidOutput;
    case 'network':
      return LLM_COPY.llmErrNetwork;
    default:
      return LLM_COPY.llmErrHttp;
  }
}

export function llmIssueText(field: 'baseUrl' | 'model' | 'apiKey'): string {
  if (field === 'baseUrl') return LLM_COPY.llmIssueBaseUrl;
  if (field === 'model') return LLM_COPY.llmIssueModel;
  return LLM_COPY.llmIssueKey;
}

/** 连接测试通过：带上服务端回的模型名（没有则不带）与耗时（可选） */
export function llmTestOk(model: string | null, elapsedMs?: number): string {
  const base = model && model.trim().length > 0 ? `连接正常：${model.trim()}` : '连接正常';
  if (elapsedMs === undefined || !Number.isFinite(elapsedMs) || elapsedMs < 0) return `${base}。`;
  const seconds =
    elapsedMs < 1000 ? `${Math.max(1, Math.round(elapsedMs))} 毫秒` : `${(elapsedMs / 1000).toFixed(1)} 秒`;
  return `${base}（${seconds}）`;
}

/** 未满足开启条件时的具体缺项说明（如「还差：API Key」），让用户一眼知道去哪填 */
export function llmMissingHint(labels: readonly string[]): string {
  return labels.length > 0 ? `还差：${labels.join('、')}。填好后即可打开开关。` : LLM_COPY.llmEnableHint;
}
