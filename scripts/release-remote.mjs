/**
 * 发布远端阶段（GitHub 交互）：草稿 Release 核对 / 触发并等待 Windows 构建 / 双平台核对后转正 Latest。
 * 由 scripts/release-flow.mjs 调用；gh 执行与休眠可注入，便于单测（不联网）。
 *   - verifyDraft   publish 之后：草稿存在、是 draft、macOS 5 个产物齐全
 *   - waitWindows   windows 阶段：复用进行中的运行 / 成功且产物齐则跳过 / 否则 workflow_dispatch 并轮询；超时或失败抛错
 *   - promote       promote 阶段：8 个产物齐全 → 尝试核验 latest.json 双平台 → 草稿转正 Latest → 回查 Latest 与资产
 */
import { spawnSync } from 'node:child_process';
import {
  missingAllPlatformAssets,
  missingDualPlatformAssets,
  missingReleaseAssets,
  releaseAssetPaths,
  releaseManifestIssues,
} from './release-lib.mjs';
import { isTransientNetworkError } from './release-net.mjs';

/** 默认 gh 执行器（同步、安静输出；调用方已通过 gh-auth 注入 GH_TOKEN；60s 超时避免网络卡死） */
export function ghExec(args) {
  const res = spawnSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
  if (res.error) return { status: 1, stdout: '', stderr: String(res.error.message ?? res.error) };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

export function createReleaseRemote({
  repo,
  tag,
  version,
  gh = ghExec,
  git,
  sleep,
  now = () => Date.now(),
  log = () => {},
  fail,
  timeoutMin = 20,
  androidTimeoutMin = 30,
}) {
  /** 网络抖动重试（仅用于只读 / 幂等调用；404 等逻辑失败不重试） */
  function ghCall(args, attempts = 1) {
    let res = gh(args);
    for (let i = 1; i < attempts && res.status !== 0; i += 1) {
      if (!isTransientNetworkError(`${res.stderr ?? ''}\n${res.stdout ?? ''}`)) break;
      log(`  ⚠ gh ${args[0] ?? ''} 网络抖动（第 ${i} 次失败），重试…`);
      sleep(2000 * i);
      res = gh(args);
    }
    return res;
  }

  function ghJson(args) {
    const r = ghCall(['api', ...args], 3);
    if (r.status !== 0) return { ok: false, error: (r.stderr || r.stdout).trim().slice(0, 300) };
    try {
      return { ok: true, data: JSON.parse(r.stdout) };
    } catch {
      return { ok: false, error: '无法解析 gh api 输出' };
    }
  }

  const getRelease = () => {
    const rel = ghJson([`repos/${repo}/releases/tags/${tag}`]);
    if (rel.ok) return rel;
    // 草稿 Release 不会出现在 tags 接口（404）：回退到发布列表按 tag 查，重复草稿时取资产最多的一个
    const list = ghJson([`repos/${repo}/releases?per_page=50`]);
    if (!list.ok || !Array.isArray(list.data)) return rel;
    const matches = list.data.filter((r) => r.tag_name === tag);
    if (!matches.length) return rel;
    matches.sort((a, b) => (b.assets?.length ?? 0) - (a.assets?.length ?? 0));
    return { ok: true, data: matches[0] };
  };
  const namesOf = (release) => (release?.assets ?? []).map((a) => a.name);

  /** publish 之后的草稿核对：必须是 draft 且含 macOS 5 个产物（已正式发布则跳过，避免覆盖合并后的清单） */
  function verifyDraft() {
    const rel = getRelease();
    if (!rel.ok) fail(`核对草稿 Release ${tag} 失败：${rel.error}`);
    if (rel.data.draft !== true) {
      log(`  Release ${tag} 已是正式发布状态，跳过草稿核对（不覆盖已发布清单）`);
      return;
    }
    const names = namesOf(rel.data);
    const missing = missingReleaseAssets(releaseAssetPaths(version), names);
    if (missing.length)
      fail(`草稿 Release ${tag} 缺少 macOS 产物：${missing.join('、')}（可运行 \`pnpm release --from publish\` 补传）`);
    log(`  草稿 Release ${tag} 已就绪：${names.length} 个 macOS 产物齐全（未公开、不影响更新器；下一步构建 Windows）`);
  }

  /**
   * 触发并等待一个平台构建 workflow：复用进行中的运行 / 成功且产物齐则跳过 / 否则 workflow_dispatch 并轮询；
   * 超时与失败都提示 `pnpm release --from <fromStage>` 续跑（草稿未公开，不影响线上）。
   */
  function waitWorkflowBuild({ workflow, label, fromStage, inputs, missing, alreadyDone, buildTimeoutMin }) {
    const rel = getRelease();
    if (!rel.ok)
      fail(`找不到 Release ${tag}：${rel.error}\n先运行 \`pnpm release --from publish\` 建草稿并上传 macOS 产物。`);
    if (rel.data.draft === false) {
      log(`  Release 已正式发布，跳过 ${label} 等待`);
      return;
    }
    if (missing(version, namesOf(rel.data)).length === 0) {
      log(`  Release 已包含${alreadyDone}，跳过 ${label} 构建`);
      return;
    }
    const tagSha = git(['rev-list', '-n', '1', tag]).stdout.trim();
    if (!tagSha) {
      fail(
        `找不到本地 tag ${tag} 对应的提交；若 tag 只在远端，先 git fetch --tags 后运行 \`pnpm release --from ${fromStage}\`。`,
      );
    }
    const listRuns = () => {
      const r = ghJson([
        `repos/${repo}/actions/workflows/${workflow}/runs?head_sha=${tagSha}&event=workflow_dispatch&per_page=20`,
      ]);
      if (!r.ok) fail(`查询 ${label} workflow 运行失败：${r.error}`);
      const draftAt = Date.parse(rel.data.created_at) - 5000;
      return (r.data.workflow_runs ?? [])
        .filter((w) => Date.parse(w.created_at) >= draftAt)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    };
    const doneOk = (w) => w.status === 'completed' && w.conclusion === 'success';
    let run = listRuns()[0] ?? null;
    if (run && run.status !== 'completed') {
      log(`  复用进行中的 ${label} 构建 #${run.run_number}（${run.status}）…`);
    } else if (run && doneOk(run) && missing(version, namesOf(getRelease().data ?? {})).length === 0) {
      log(`  ${label} 构建 #${run.run_number} 已完成且产物齐全，无需重跑`);
      return;
    } else {
      if (run) log(`  上一次 ${label} 运行 #${run.run_number} 已结束（${run.conclusion}），重新触发构建…`);
      else log(`  触发 ${workflow}（${inputs.join(' ')}）…`);
      const dispatch = gh(['workflow', 'run', workflow, '--repo', repo, '--ref', tag, ...inputs]);
      if (dispatch.status !== 0) {
        fail(
          `触发 ${label} workflow 失败：${(dispatch.stderr || dispatch.stdout).trim().slice(0, 400)}\n` +
            `可在 Actions → ${label} 手动用 tag=${tag} 触发后运行 \`pnpm release --from ${fromStage}\`。`,
        );
      }
      const dispatchAt = now();
      let found = null;
      for (let i = 0; i < 30 && !found; i += 1) {
        sleep(3000);
        found = listRuns().find((w) => Date.parse(w.created_at) >= dispatchAt - 10000) ?? null;
      }
      if (!found)
        fail(
          `已触发 ${label} workflow，但 90 秒内未查到运行记录；稍后运行 \`pnpm release --from ${fromStage}\` 继续等待。`,
        );
      run = found;
      log(`  已触发 ${label} 构建 #${run.run_number}：${run.html_url ?? ''}`);
    }
    const deadline = now() + buildTimeoutMin * 60 * 1000;
    let lastStatus = '';
    while (run.status !== 'completed') {
      if (now() >= deadline) {
        fail(
          `等待 ${label} 构建超时（${buildTimeoutMin} 分钟）：${run.html_url ?? ''}\n` +
            `草稿 Release 未公开、不影响用户；稍后运行 \`pnpm release --from ${fromStage}\` 继续等待（会复用本次运行）。`,
        );
      }
      sleep(10000);
      const poll = ghJson([`repos/${repo}/actions/runs/${run.id}`]);
      if (!poll.ok) continue; // 网络抖动：下一轮继续轮询
      run = poll.data;
      if (run.status !== lastStatus) {
        lastStatus = run.status;
        log(`  ${label} 构建 #${run.run_number}：${run.status}${run.conclusion ? `（${run.conclusion}）` : ''}`);
      }
    }
    if (run.conclusion !== 'success') {
      fail(
        `${label} 构建失败（${run.conclusion}）：${run.html_url ?? ''}\n` +
          `查看失败日志：gh run view ${run.id} --log-failed\n草稿 Release 未公开；修复并推送后运行 \`pnpm release --from ${fromStage}\` 重新触发。`,
      );
    }
    const after = getRelease();
    if (!after.ok) fail(`核对 Release ${tag} 失败：${after.error}`);
    const names = namesOf(after.data);
    const left = missing(version, names);
    if (left.length)
      fail(
        `${label} 构建已成功，但 Release ${tag} 仍缺产物：${left.join('、')}\n重新触发：\`pnpm release --from ${fromStage}\`。`,
      );
    log(`  ${label} 产物已上传：Release ${tag} 现有 ${names.length} 个产物（${alreadyDone}）`);
  }

  /** windows 阶段：触发并等待 Windows workflow，完成后确认双平台产物齐全 */
  function waitWindows() {
    waitWorkflowBuild({
      workflow: 'windows-desktop.yml',
      label: 'Windows',
      fromStage: 'windows',
      inputs: ['-f', `tag=${tag}`, '-f', 'upload_to_release=true'],
      missing: missingDualPlatformAssets,
      alreadyDone: 'macOS 6 + Windows 3 独占，latest.json 共用',
      buildTimeoutMin: timeoutMin,
    });
  }

  /** android 阶段：触发并等待 Android workflow（release 签名构建），完成后确认三平台产物齐全 */
  function waitAndroid() {
    waitWorkflowBuild({
      workflow: 'android.yml',
      label: 'Android',
      fromStage: 'android',
      inputs: ['-f', `tag=${tag}`, '-f', 'build_type=release', '-f', 'upload_to_release=true'],
      missing: missingAllPlatformAssets,
      alreadyDone: 'macOS 6 + Windows 3 + Android 2 独占，共 11 个产物',
      buildTimeoutMin: androidTimeoutMin,
    });
  }

  /** promote 阶段：核对三平台产物与 latest.json → 草稿转正 Latest → 回查 */
  function promote() {
    let rel = getRelease();
    if (!rel.ok) fail(`核对 Release ${tag} 失败：${rel.error}`);
    const names = namesOf(rel.data);
    const missing = missingAllPlatformAssets(version, names);
    if (missing.length) {
      fail(
        `Release ${tag} 还不能转正，缺少产物：${missing.join('、')}\n` +
          '先运行 `pnpm release --from windows` / `pnpm release --from android` 补齐（草稿仍未公开）。',
      );
    }
    const manifestAsset = (rel.data.assets ?? []).find((a) => a.name === 'latest.json');
    if (!manifestAsset) fail(`Release ${tag} 缺少 latest.json，不能转正。`);
    // 尝试下载草稿里的 latest.json 做双平台内容核验；本机网络取不到资产时不阻断（Windows 作业内 verify 步骤已强制校验）
    let manifestChecked = false;
    const dl = ghCall(
      ['api', `repos/${repo}/releases/assets/${manifestAsset.id}`, '-H', 'Accept: application/octet-stream'],
      2,
    );
    if (dl.status === 0) {
      let manifest;
      try {
        manifest = JSON.parse(dl.stdout);
      } catch {
        fail('下载到的 latest.json 不是合法 JSON，拒绝转正。');
      }
      const issues = releaseManifestIssues(manifest, version);
      if (issues.length) fail(`latest.json 双平台核验失败，拒绝转正：\n - ${issues.join('\n - ')}`);
      manifestChecked = true;
    } else {
      log('  ⚠ 本机未能下载 latest.json 复核（网络受限）；以 Windows 作业内 verify 步骤的校验为准');
    }
    if (rel.data.draft === true) {
      const edit = ghCall(['release', 'edit', tag, '--repo', repo, '--draft=false', '--latest'], 3);
      if (edit.status !== 0) {
        fail(
          `Release ${tag} 转正失败：${(edit.stderr || edit.stdout).trim().slice(0, 400)}\n修复后运行 \`pnpm release --from promote\` 重试（幂等）。`,
        );
      }
      log(`  草稿已转正为 Latest：${tag}`);
      rel = getRelease();
      if (!rel.ok) fail(`核对 Release ${tag} 失败：${rel.error}`);
    } else {
      log('  Release 已是正式发布状态');
    }
    const latestRes = ghJson([`repos/${repo}/releases/latest`]);
    if (!latestRes.ok || latestRes.data.tag_name !== tag) {
      fail(`Release ${tag} 未成为 Latest（当前：${latestRes.ok ? latestRes.data.tag_name : '未知'}）`);
    }
    const finalNames = namesOf(rel.data);
    const finalMissing = missingAllPlatformAssets(version, finalNames);
    if (finalMissing.length) fail(`转正后核对发现 Release ${tag} 缺少产物：${finalMissing.join('、')}`);
    log(
      `  已校验 GitHub Release ${tag}：${finalNames.length} 个产物齐全（macOS + Windows + Android），为 Latest` +
        `${manifestChecked ? '；latest.json 含 darwin-aarch64 与 windows-x86_64 且版本一致' : '；latest.json 双平台由 Windows 作业内 verify 步骤核验'}`,
    );
  }

  return { getRelease, verifyDraft, waitWindows, waitAndroid, promote };
}
