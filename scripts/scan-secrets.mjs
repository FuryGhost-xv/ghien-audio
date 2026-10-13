import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

mkdirSync('outputs', { recursive: true });
const binary = process.env.GITLEAKS_BIN || 'gitleaks';
for (const args of [
  ['dir', '.', '--config', '.gitleaks.toml', '--redact', '--report-format', 'json', '--report-path', 'outputs/secrets-working-tree.json', '--no-banner'],
  ['git', '.', '--config', '.gitleaks.toml', '--redact', '--report-format', 'json', '--report-path', 'outputs/secrets-history.json', '--no-banner'],
]) {
  const result = spawnSync(binary, args, { stdio: 'inherit' });
  if (result.error) { console.error('Install Gitleaks 8.30.1 or set GITLEAKS_BIN to its executable.'); process.exit(2); }
  if (result.status !== 0) process.exit(result.status || 1);
}
