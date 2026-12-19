// 运行 Rust LocalDb 契约测试；无 cargo 环境时明确跳过（不假装通过）。
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

function findCargo() {
  const home = homedir();
  const candidates = [join(home, '.cargo', 'bin', 'cargo'), 'cargo'];
  for (const bin of candidates) {
    if (bin === 'cargo') {
      const probe = spawnSync(bin, ['--version'], { stdio: 'ignore' });
      if (probe.status === 0) return bin;
    } else if (existsSync(bin)) {
      return bin;
    }
  }
  return null;
}

const cargo = findCargo();
if (!cargo) {
  console.log('[test:rust] 未找到 cargo，跳过 Rust LocalDb 契约测试（环境阻塞，不计为通过）。');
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
