import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID, webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { fieldState, fieldInput, photoFile, filterFieldRecords } from '../field-model.js';
import { createFieldStore } from '../field-store.js';
import { createFieldUI } from '../field-records.js';
import { createReviewWorkflow, reviewSelection } from '../scripts/field-review-workflow.mjs';
import { createFieldRest, encodeFields, decodeFields } from '../scripts/field-firestore-rest.mjs';

function database() {
  const rows = new Map();
  const ref = path => ({ path, doc: id => ref(`${path}/${id}`), collection: id => ref(`${path}/${id}`), get: async () => snapshot(path) });
  const snapshot = path => ({ exists: rows.has(path), data: () => structuredClone(rows.get(path)) });
  let fail = false;
  return { rows, collection: ref, failNext: () => { fail = true; }, async runTransaction(fn) {
    const writes = []; let startedWrites = false;
    const result = await fn({
      async get(reference) { assert.equal(startedWrites, false, 'all reads must precede writes'); return snapshot(reference.path); },
      set(reference, value) { startedWrites = true; writes.push(() => rows.set(reference.path, structuredClone(value))); },
      update(reference, value) { startedWrites = true; writes.push(() => { assert.ok(rows.has(reference.path)); rows.set(reference.path, { ...rows.get(reference.path), ...structuredClone(value) }); }); },
      delete(reference) { startedWrites = true; writes.push(() => rows.delete(reference.path)); },
    });
    if (fail) { fail = false; throw new Error('simulated network failure'); }
    writes.forEach(fn => fn()); return result;
  } };
}
function seed(db, overrides = {}) {
  const id = randomUUID(), p1 = randomUUID(), p2 = randomUUID();
  const record = { id, revision: 1, clientName: '가상 의원', note: '바닥 세척', deleted: false, jobId: '', reviewRefs: [], ...overrides };
  db.rows.set(`field_records/${id}`, record);
  const photos = [p1, p2].map((photoId, i) => ({ id: photoId, recordId: id, active: true, state: 'pending', jobId: '', reviewRefs: [], sha256: String(i + 1).repeat(64) }));
  for (const photo of photos) db.rows.set(`field_records/${id}/photos/${photo.id}`, photo);
  return { id, record, photos, selection: { records: [{ id, photoIds: [p1] }] } };
}

test('record tags distinguish partial use and newly added photos without resetting history', () => {
  const r = { photos: [{ active: true, state: 'used' }], reviewRefs: [{ id: 'review' }] };
  assert.equal(fieldState(r), 'used');
  r.photos.push({ active: true, state: 'pending' }); assert.equal(fieldState(r), 'partial');
  r.jobId = randomUUID(); assert.equal(fieldState(r), 'writing');
  assert.throws(() => fieldInput({ clientName: 'a', note: 'b' }, 0));
  assert.throws(() => photoFile({ type: 'image/heic', size: 100 }));
  assert.throws(() => photoFile({ type: 'image/jpeg', size: 11 * 1024 * 1024 }));
  assert.equal(filterFieldRecords([{ ...r, deleted: true }], '', 'all').length, 0);
});

test('claim locks records and photos, rejects duplicate content and completes only after publication verification', async () => {
  const db = database(), a = seed(db), jobId = randomUUID(), workflow = createReviewWorkflow(db, () => 'server-time');
  await workflow.claim(jobId, a.selection);
  assert.equal(db.rows.get(`field_records/${a.id}`).jobId, jobId);
  assert.equal(db.rows.get(`field_records/${a.id}/photos/${a.photos[0].id}`).state, 'writing');
  const savedJob = db.rows.get(`field_review_jobs/${jobId}`);
  savedJob.records = savedJob.records.map(r => ({ photoIds: r.photoIds, id: r.id }));
  await workflow.claim(jobId, a.selection); // Safe retry, including Firestore map key reordering.
  await assert.rejects(workflow.claim(randomUUID(), a.selection), /작성 중/);
  const b = seed(db);
  await assert.rejects(workflow.claim(randomUUID(), b.selection), /동일 사진/);
  const review = { id: 'work/example.html', url: 'https://example.com/work/example.html' };
  await assert.rejects(workflow.complete(jobId, review, async () => { throw new Error('not published'); }), /not published/);
  assert.equal(db.rows.get(`field_records/${a.id}/photos/${a.photos[0].id}`).state, 'writing');
  db.failNext();
  await assert.rejects(workflow.complete(jobId, review, async () => {}), /network failure/);
  assert.equal(db.rows.get(`field_records/${a.id}`).jobId, jobId, 'failed transaction preserves claim for recovery');
  await workflow.complete(jobId, review, async () => {});
  await workflow.complete(jobId, review, async () => { throw new Error('retry must be idempotent'); });
  assert.equal(db.rows.get(`field_records/${a.id}`).reviewRefs.length, 1);
  assert.equal(db.rows.get(`field_records/${a.id}/photos/${a.photos[0].id}`).state, 'used');
  assert.equal(db.rows.get(`field_records/${a.id}/photos/${a.photos[1].id}`).state, 'pending');
  await assert.rejects(workflow.claim(randomUUID(), b.selection), /동일 사진/);
});

test('releasing an unpublished job restores only its own pending photos and preserves old review history', async () => {
  const db = database(), a = seed(db, { reviewRefs: [{ id: 'older-review' }] }), jobId = randomUUID();
  const workflow = createReviewWorkflow(db, () => 'time');
  await workflow.claim(jobId, a.selection);
  await assert.rejects(workflow.release(jobId, '', async () => {}), /중단 사유/);
  await assert.rejects(workflow.release(jobId, '취소', async () => { throw new Error('already published'); }), /published/);
  await workflow.release(jobId, '작성 취소, 미공개 확인', async () => {});
  assert.equal(db.rows.get(`field_records/${a.id}`).jobId, '');
  assert.equal(db.rows.get(`field_records/${a.id}`).reviewRefs[0].id, 'older-review');
  assert.equal(db.rows.get(`field_records/${a.id}/photos/${a.photos[0].id}`).state, 'pending');
  assert.equal(db.rows.has(`field_photo_usage/${a.photos[0].sha256}`), false);
  assert.throws(() => reviewSelection({ records: [...a.selection.records, ...a.selection.records] }), /중복/);
});

test('web save retries keep IDs stable and reject stale edits or Codex claims', async () => {
  const db = database();
  const sdk = { doc: (_, ...parts) => ({ path: parts.join('/') }), serverTimestamp: () => 'server-time', runTransaction: (_, callback) => db.runTransaction(tx => callback({
    ...tx, get: async ref => { const s = await tx.get(ref); return { exists: () => s.exists, data: s.data }; },
  })) };
  const store = createFieldStore({ sdk, db });
  const id = randomUUID(), photoId = randomUUID(), saveToken = randomUUID();
  const draft = { id, saveToken, input: { clientName: '가상 의원', note: '소파 청소' }, photos: [{ id: photoId, active: true, storagePath: `field-records/${id}/${photoId}`, type: 'image/jpeg', size: 4, sha256: 'a'.repeat(64) }] };
  await store.save(draft); await store.save(draft);
  assert.equal(db.rows.size, 2);
  assert.equal(db.rows.get(`field_records/${id}`).revision, 1);
  const original = { ...db.rows.get(`field_records/${id}`), photos: draft.photos };
  db.rows.get(`field_records/${id}`).jobId = randomUUID();
  await assert.rejects(store.save({ ...draft, original, saveToken: randomUUID() }), /작성 중/);
  db.rows.get(`field_records/${id}`).jobId = ''; db.rows.get(`field_records/${id}`).revision++;
  await assert.rejects(store.save({ ...draft, original, saveToken: randomUUID() }), /다른 창/);
});

test('REST adapter preserves timestamp types and retries aborted commits without leaking partial writes', async () => {
  const value = { createdAt: new Date('2026-12-18T01:00:00Z'), revision: 2, deleted: false, reviewRefs: [{ reflectedAt: new Date('2026-12-18T02:00:00Z') }], jobId: '', optional: null };
  assert.deepEqual(decodeFields(encodeFields(value)), value);
  const requests = []; let commits = 0, calls = 0;
  const db = createFieldRest({ projectId: 'test-project', token: async () => 'fake-token', fetcher: async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : undefined; requests.push({ url, body, headers: options.headers });
    if (url.endsWith(':beginTransaction')) return Response.json({ transaction: 'transaction-token' });
    if (url.includes('?transaction=')) return Response.json({ fields: encodeFields({ revision: 1 }) });
    if (url.endsWith(':commit')) {
      commits++;
      if (commits === 1) return Response.json({ error: { status: 'ABORTED', message: 'conflict' } }, { status: 409 });
      return Response.json({});
    }
    if (url.endsWith(':runQuery')) return Response.json([{ document: { name: 'projects/test-project/databases/(default)/documents/field_records/example', fields: encodeFields(value) } }]);
    return Response.json({});
  } });
  await db.runTransaction(async tx => { calls++; const ref = db.collection('field_records').doc('example'); const snap = await tx.get(ref); tx.update(ref, { revision: snap.data().revision + 1 }); });
  assert.equal(calls, 2); assert.equal(commits, 2);
  const commit = requests.filter(r => r.url.endsWith(':commit')).at(-1);
  assert.deepEqual(commit.body.writes[0].updateMask.fieldPaths, ['revision']);
  assert.equal(commit.body.writes[0].currentDocument.exists, true);
  assert.equal(requests.some(r => r.url.endsWith(':rollback')), true);
  const query = await db.collection('field_records').orderBy('createdAt', 'desc').limit(30).get();
  assert.equal(query.docs[0].id, 'example'); assert.ok(query.docs[0].data().createdAt instanceof Date);
  assert.equal(requests.at(-1).body.structuredQuery.orderBy[0].direction, 'DESCENDING');
  assert.equal(requests.at(-1).headers.Authorization, 'Bearer fake-token');
});

const tick = () => new Promise(resolve => setImmediate(resolve));
async function until(fn) { for (let i = 0; i < 100; i++) { if (fn()) return; await tick(); } throw new Error('UI state not reached'); }
test('mobile form preserves files on upload failure, retries with same ID, filters tags and clears private data on logout', async () => {
  const html = await readFile(new URL('../pages/p9-field.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/p9-field.html' });
  globalThis.document = dom.window.document; globalThis.window = dom.window;
  // Node provides the same File/Blob and Web Crypto interfaces used by the browser.
  if (!globalThis.crypto) globalThis.crypto = webcrypto;
  dom.window.confirm = () => true;
  const $ = s => dom.window.document.querySelector(s);
  const ids = []; let fail = true, saved = [], saveCalls = 0;
  const store = {
    async list() { return { records: saved, hasMore: false }; }, async clients() { return []; },
    async image() { return new Blob(['image']); },
    async upload(id, photo, progress) { ids.push(id); progress(0.5); if (fail) throw { code: 'storage/retry-limit-exceeded' }; return `field-records/${id}/${photo.id}`; },
    async save(draft) { saveCalls++; saved = [{ ...draft.input, id: draft.id, photos: draft.photos.map(p => ({ ...p, state: 'pending', file: undefined })), createdAt: '2026-12-18T01:00:00Z', reviewRefs: [] }]; },
  };
  const ui = createFieldUI(store); await ui.login({ uid: 'owner' });
  assert.equal($('#field-form input[type=date]'), null);
  $('#field-client').value = '<script>업체</script>'; $('#field-client').dispatchEvent(new dom.window.Event('input'));
  $('#field-note').value = '바닥 세척';
  const file = new File(['test-image'], 'photo.jpg', { type: 'image/jpeg' });
  Object.defineProperty($('#field-album'), 'files', { configurable: true, value: [file] });
  $('#field-album').dispatchEvent(new dom.window.Event('change')); await until(() => !$('#field-save').disabled);
  assert.equal($('#field-photos').children.length, 1);
  const submit = () => $('#field-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  submit(); await until(() => !$('#field-save').disabled);
  assert.match($('#field-feedback').textContent, /입력 내용은 유지/);
  assert.equal($('#field-note').value, '바닥 세척'); assert.equal($('#field-photos').children.length, 1);
  fail = false; submit(); submit(); await until(() => !$('#field-save').disabled);
  assert.equal(saveCalls, 1); assert.equal(ids[0], ids[1]);
  assert.match($('#field-feedback').textContent, /저장됐어요/);
  assert.equal($('#field-list').querySelectorAll('script').length, 0);
  assert.equal($('#field-note').value, ''); assert.equal($('#field-list').children.length, 1);
  $('#field-filter').value = 'used'; $('#field-filter').dispatchEvent(new dom.window.Event('change'));
  assert.equal($('#field-list').children.length, 0);
  ui.clear(); assert.equal($('#field-list').children.length, 0); assert.equal($('#field-photos').children.length, 0);
  dom.window.close(); delete globalThis.document; delete globalThis.window;
});
