import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
let cached, expires = 0;
export async function fieldCloudToken() {
  if (cached && Date.now() < expires) return cached;
  // Fixed command only; never interpolate IDs, paths or other user input here.
  const result = process.platform === 'win32'
    ? await run('cmd.exe', ['/d', '/s', '/c', 'gcloud.cmd auth print-access-token'], { windowsHide: true })
    : await run('gcloud', ['auth', 'print-access-token']);
  cached = result.stdout.trim(); expires = Date.now() + 45 * 60 * 1000;
  if (!cached) throw new Error('gcloud 로그인 토큰이 없습니다.');
  return cached;
}
