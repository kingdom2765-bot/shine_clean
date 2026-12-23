import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import { firebaseConfig } from '../firebase-client.js';
import { fieldState } from '../field-model.js';
import { createReviewWorkflow, reviewSelection } from './field-review-workflow.mjs';
import { createFieldRest } from './field-firestore-rest.mjs';
import { fieldCloudToken as token } from './field-cloud-auth.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values: args, positionals } = parseArgs({ allowPositionals: true, options: {
  record: { type: 'string' }, state: { type: 'string', default: 'pending' }, search: { type: 'string', default: '' },
  limit: { type: 'string', default: '100' }, manifest: { type: 'string' }, job: { type: 'string' },
  'review-id': { type: 'string' }, reason: { type: 'string' }, all: { type: 'boolean', default: false },
} });
const command = positionals[0];
if (!command || command === 'help') {
  console.log(`현장 기록 도구 (기존 gcloud 로그인 사용)
  node scripts/field-records.mjs list [--state pending|partial|writing|used|all] [--search 업체명] [--limit 100]
  node scripts/field-records.mjs export --record 기록ID [--all]
  node scripts/field-records.mjs claim --manifest 선택자료.json [--job 작업UUID]
  node scripts/field-records.mjs job --job 작업UUID
  node scripts/field-records.mjs complete --job 작업UUID --review-id 기존작업사례ID
  node scripts/field-records.mjs release --job 작업UUID --reason 중단사유
선택자료: {"records":[{"id":"기록UUID","photoIds":["사진UUID"]}]}
complete는 작업사례 출처 정보와 실제 공개 페이지의 작업 ID를 확인합니다.`);
} else {
  try { await main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}

async function main() {
  if (!['list', 'export', 'claim', 'job', 'complete', 'release'].includes(command)) throw new Error('지원하지 않는 명령입니다. help를 확인하세요.');
  for (const id of [args.record, args.job].filter(Boolean)) if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('올바른 UUID를 입력하세요.');
  const db = createFieldRest({ projectId: firebaseConfig.projectId, token });
  const workflow = createReviewWorkflow(db, () => new Date());
  const print = value => console.log(JSON.stringify(value, null, 2));
  try {
  async function record(id) {
    const ref = db.collection('field_records').doc(id), doc = await ref.get();
    if (!doc.exists) throw new Error('기록을 찾을 수 없습니다.');
    const photos = await ref.collection('photos').get();
    return { ...doc.data(), id, photos: photos.docs.map(p => ({ ...p.data(), id: p.id })) };
  }
  if (command === 'list') {
    const limit = Number(args.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('limit는 1~1000입니다.');
    if (!['pending', 'partial', 'writing', 'used', 'all'].includes(args.state)) throw new Error('후기 상태를 확인하세요.');
    const snap = await db.collection('field_records').orderBy('createdAt', 'desc').limit(limit).get();
    const rows = [];
    for (const doc of snap.docs) {
      const r = await record(doc.id), state = fieldState(r);
      const pending = !r.jobId && r.photos.some(p => p.active && p.state === 'pending');
      if (r.deleted || (args.state !== 'all' && (args.state === 'pending' ? !pending : state !== args.state)) || !`${r.id} ${r.clientName} ${r.note}`.toLocaleLowerCase().includes(args.search.toLocaleLowerCase())) continue;
      rows.push({ ...r, state, pendingPhotoIds: r.photos.filter(p => p.active && p.state === 'pending').map(p => p.id) });
    }
    print({ scanned: snap.size, limit, scope: '최신 기록을 불러온 뒤 필터링합니다. 이전 기록은 limit를 늘리거나 record ID로 조회하세요.', records: rows });
  }
  if (command === 'export') {
    if (!args.record) throw new Error('--record가 필요합니다.');
    const r = await record(args.record);
    if (r.deleted) throw new Error('휴지통의 기록은 복구 후 사용하세요.');
    const photos = r.photos.filter(p => p.active && (args.all || p.state === 'pending'));
    const directory = resolve(root, 'exports', 'field', r.id); await mkdir(directory, { recursive: true });
    const exported = [];
    for (const p of photos) {
      if (!/^[a-f0-9-]{36}$/.test(p.id) || p.storagePath !== `field-records/${r.id}/${p.id}`) throw new Error('사진 저장 경로가 올바르지 않습니다.');
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[p.type];
      if (!extension) throw new Error('지원하지 않는 사진 형식입니다.');
      const response = await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(firebaseConfig.storageBucket)}/o/${encodeURIComponent(p.storagePath)}?alt=media`, { headers: { Authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`사진 조회 실패: ${response.status}`);
      const path = resolve(directory, `${p.id}.${extension}`);
      await writeFile(path, Buffer.from(await response.arrayBuffer())); exported.push({ ...p, localPath: path });
    }
    const manifest = { records: [{ id: r.id, photoIds: photos.map(p => p.id) }], record: { ...r, state: fieldState(r), photos: exported } };
    const path = resolve(directory, 'manifest.json'); await writeFile(path, JSON.stringify(manifest, null, 2)); print({ path, photos: exported.length });
  }
  if (command === 'claim') {
    if (!args.manifest) throw new Error('--manifest가 필요합니다.');
    const manifest = JSON.parse(await readFile(resolve(args.manifest), 'utf8'));
    print(await workflow.claim(args.job || randomUUID(), manifest));
  }
  if (command === 'job') {
    if (!args.job) throw new Error('--job이 필요합니다.');
    const snap = await db.collection('field_review_jobs').doc(args.job).get();
    if (!snap.exists) throw new Error('작업이 없습니다.'); print({ id: snap.id, ...snap.data() });
  }
  if (command === 'complete') {
    if (!args.job || !args['review-id']) throw new Error('--job과 --review-id가 필요합니다.');
    const cases = JSON.parse(await readFile(resolve(root, 'data/work-cases.json'), 'utf8'));
    const item = cases.find(c => (c.id || c.path) === args['review-id']);
    if (!item || !/^work\/[a-z0-9-]+\.html$/.test(item.path)) throw new Error('등록된 작업사례 ID와 경로를 찾을 수 없습니다.');
    const config = JSON.parse(await readFile(resolve(root, 'site.config.json'), 'utf8'));
    const review = { id: item.id || item.path, url: new URL(item.path, config.siteUrl).href };
    print(await workflow.complete(args.job, review, async job => {
      if (item.fieldSource?.jobId !== job.id || JSON.stringify(reviewSelection(item.fieldSource)) !== JSON.stringify(reviewSelection({ records: job.records }))) throw new Error('작업사례의 fieldSource에 정확한 작업·기록·사진 ID를 남긴 뒤 완료하세요.');
      const response = await fetch(review.url, { signal: AbortSignal.timeout(30000), redirect: 'error' });
      if (!response.ok) throw new Error(`공개 후기 확인 실패: ${response.status}`);
      const html = await response.text();
      if (!html.includes(`<meta name="field-review-job" content="${job.id}">`)) throw new Error('공개 페이지에 작업 ID가 없습니다. 실제 배포를 확인한 뒤 완료하세요.');
    }));
  }
  if (command === 'release') {
    if (!args.job) throw new Error('--job이 필요합니다.');
    print(await workflow.release(args.job, args.reason, async jobId => {
      const cases = JSON.parse(await readFile(resolve(root, 'data/work-cases.json'), 'utf8'));
      if (cases.some(c => c.fieldSource?.jobId === jobId)) throw new Error('작업사례에 연결된 작업입니다. 공개 여부를 확인하여 complete로 복구하거나 연결을 정리한 뒤 다시 시도하세요.');
    }));
  }
  } finally { await db.terminate(); }
}
