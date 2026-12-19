// 运行 Rust LocalDb 契约测试；无 cargo 环境时明确跳过（不假装通过）。
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

function findCargo() {
  const home = homedir();
  const candidates = [join(home, '.cargo', 'bin', 'cargo'), 'cargo'];
  for (const bin of candidates) {
    // rustup shim 存在但没有默认 toolchain 时会返回非 0：必须实际探测，不能只看文件存在
    if (bin === 'cargo' && !existsSync(bin)) continue;
    const probe = spawnSync(bin, ['--version'], { stdio: 'ignore' });
    if (probe.status === 0) return bin;
  }
  return null;
}

const cargo = findCargo();
if (!cargo) {
  console.log('[test:rust] 未找到可用的 cargo（不存在或无默认工具链），跳过 Rust LocalDb 契约测试（环境阻塞，不计为通过）。');
  process.exit(0);
}

const manifest = join(import.meta.dirname, '..', 'rust', 'Cargo.toml');
const env = { ...process.env };
const cargoBin = join(homedir(), '.cargo', 'bin');
if (existsSync(cargoBin) && !(env.PATH ?? '').includes(cargoBin)) {
  env.PATH = `${cargoBin}:${env.PATH ?? ''}`;
}
const res = spawnSync(cargo, ['test', '--manifest-path', manifest], { stdio: 'inherit', env });
process.exit(res.status ?? 1);
