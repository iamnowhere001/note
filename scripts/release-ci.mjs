/**
 * 发版 preflight 的 CI 门禁（release-flow.mjs 调用）：
 * 查询同一 HEAD 的全部 ci.yml 运行；任一 success 即通过，仍在运行则短轮询等待，失败给出 run 链接。
 * gh 执行、休眠与时钟可注入，便于单测（不联网）。
 */
import { evaluateHeadCiRuns } from './release-lib.mjs';

export const CI_LIST_ARGS = (headSha) => [
  'run',
  'list',
  '--workflow',
  'ci.yml',
  '--commit',
  headSha,
  '--limit',
  '10',
  '--json',
  'status,conclusion,url',
];

/** 查询并（必要时）等待 CI 完成；返回 evaluateHeadCiRuns 的判定对象（ok / known / pending / reason / url） */
export function runCiGate({
  headSha,
  gh,
  sleep,
  now = () => Date.now(),
  waitSec = 180,
  pollMs = 10000,
  log = () => {},
}) {
  const args = CI_LIST_ARGS(headSha);
  const listRuns = () => {
    const res = gh(args);
    if (!res || res.status !== 0) return [];
    try {
      return JSON.parse(res.stdout || '[]');
    } catch {
      return [];
    }
  };
  let verdict = evaluateHeadCiRuns(listRuns());
  if (verdict.pending && waitSec > 0) {
    const deadline = now() + waitSec * 1000;
    log(`  CI：${verdict.reason}，等待完成（最多 ${waitSec}s；--ci-wait 0 关闭等待）…`);
    while (verdict.pending && now() < deadline) {
      sleep(pollMs);
      verdict = evaluateHeadCiRuns(listRuns());
    }
  }
  return verdict;
}