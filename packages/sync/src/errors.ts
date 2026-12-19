/** 同步引擎对调用方暴露的两类可恢复错误（Web 端据此显示重新登录 / 升级提示） */

export class AuthError extends Error {
  constructor() {
    super('登录已失效，请重新登录');
    this.name = 'AuthError';
  }
}

export class ProtocolError extends Error {
  constructor(message = '客户端协议版本过旧，请升级 note') {
    super(message);
    this.name = 'ProtocolError';
  }
}
