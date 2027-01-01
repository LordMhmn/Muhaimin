// Lays out every course ahead of time for the server (see server/laid.ts). Skipped when nothing about them changed. Without it the server still runs, only slower to start.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const OUT = 'dist-server', BLOB = `${OUT}/courses.blob`, MARK = `${OUT}/courses.key`;
writeFileSync(`${OUT}/boot.cjs`, "import('./index.mjs').catch((e) => { console.error(e); process.exit(1); });\n");
buildSync({ entryPoints: ['server/laid.ts'], bundle: true, platform: 'node', format: 'cjs', target: 'node20', outfile: `${OUT}/laid.cjs`, logLevel: 'error' });
const key = createHash('sha256').update(readFileSync(`${OUT}/laid.cjs`)).update(process.version + process.arch).digest('hex');
if (existsSync(BLOB) && existsSync(MARK) && readFileSync(MARK, 'utf8') === key) { console.log('courses: laid out already'); process.exit(0); }
rmSync(BLOB, { force: true }); rmSync(MARK, { force: true });
const at = Date.now(), made = spawnSync(process.execPath, ['--snapshot-blob', BLOB, '--build-snapshot', `${OUT}/laid.cjs`], { stdio: ['ignore', 'ignore', 'pipe'] });
/** Kept only if a whole server really starts from it, here on this version of Node. */
async function sound() {
  if (made.status !== 0 || spawnSync(process.execPath, ['--snapshot-blob', BLOB, 'check'], { stdio: 'ignore' }).status !== 0) return false;
  const port = 30000 + (process.pid % 20000), env = { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_FILE: '', MOVED_TO: '' }, p = spawn(process.execPath, ['--snapshot-blob', BLOB], { env, stdio: 'ignore' });
  try { for (let i = 0; i < 120; i++) { if (p.exitCode !== null) return false; try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return true; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); } return false; } finally { p.kill('SIGKILL'); }
}
if (await sound()) { writeFileSync(MARK, key); console.log(`courses: laid out in ${Math.round((Date.now() - at) / 1000)}s`); }
else { rmSync(BLOB, { force: true }); console.warn('courses: could not be laid out ahead; the server will do it as it starts.', String(made.stderr ?? '').slice(-600)); }
