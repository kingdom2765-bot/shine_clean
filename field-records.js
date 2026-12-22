import { fieldStates, fieldState, fieldInput, photoFile, filterFieldRecords, seoulDate, MAX_PHOTOS } from './field-model.js';
import { createFieldStore } from './field-store.js';

export async function createFieldManager(connection) {
  const storageSdk = await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-storage.js');
  return createFieldUI(createFieldStore({ ...connection, storageSdk, storage: storageSdk.getStorage(connection.app) }));
}

export function createFieldUI(store) {
  const $ = s => document.querySelector(s);
  const form = $('#field-form');
  let user, records = [], clients = [], photos = [], original, recordId = crypto.randomUUID();
  let generation = 0, cursor, hasMore = false, busy = false, loading = false, dirty = false, saveToken;
  const urls = new Set(), images = new Map();
  const notice = (text, error = false) => { $('#field-feedback').textContent = text; $('#field-feedback').classList.toggle('error', error); };
  const node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (text, action, cls = 'admin-button secondary') => { const b = node('button', text, cls); b.type = 'button'; b.addEventListener('click', action); return b; };
  const url = blob => { const value = URL.createObjectURL(blob); urls.add(value); return value; };
  function setBusy(value) {
    busy = value;
    for (const control of [...form.elements, $('#field-new'), $('#admin-logout'), $('#field-more'), $('#field-refresh')]) control.disabled = value;
    for (const control of document.querySelectorAll('#field-photos button, #field-list button, #field-suggestions button')) control.disabled = value;
    form.setAttribute('aria-busy', String(value));
  }
  async function image(photo, img) {
    const current = generation;
    try {
      if (photo.preview) { img.src = photo.preview; return; }
      if (!images.has(photo.storagePath)) images.set(photo.storagePath, store.image(photo.storagePath).then(blob => {
        if (current !== generation) return null;
        return url(blob);
      }).catch(error => { images.delete(photo.storagePath); throw error; }));
      const src = await images.get(photo.storagePath);
      if (current === generation && src && img.isConnected) img.src = src;
    } catch { if (current === generation) img.alt = '사진을 불러오지 못했습니다. 기록을 다시 열어 주세요.'; }
  }
  function photoImage(photo) {
    const img = node('img'); img.alt = '현장 청소 사진'; img.loading = 'lazy'; img.width = 240; img.height = 180;
    queueMicrotask(() => image(photo, img)); return img;
  }
  function renderPhotos() {
    $('#field-photos').replaceChildren(...photos.filter(p => p.active).map(p => {
      const card = node('figure'); card.append(photoImage(p), node('figcaption', `${fieldStates[p.state]} · ${p.id.slice(0, 8)}`));
      for (const ref of p.reviewRefs || []) card.append(reviewLink(ref));
      card.append(button('사진 빼기', () => {
        if (busy) return;
        if (p.file) photos = photos.filter(item => item.id !== p.id);
        else p.active = false;
        dirty = true; saveToken = undefined; renderPhotos();
      }, 'field-remove'));
      return card;
    }));
    $('#field-photo-count').textContent = `${photos.filter(p => p.active).length}장 · 최대 ${MAX_PHOTOS}장`;
  }
  function reviewLink(ref) {
    if (!/^https:\/\//.test(ref.url || '')) return node('span', ref.id || '후기 연결 확인 필요');
    const a = node('a', `반영 후기 · ${ref.id}`); a.href = ref.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function render() {
    const filtered = filterFieldRecords(records, $('#field-search').value, $('#field-filter').value, $('#field-trash').checked);
    $('#field-count').textContent = `불러온 ${records.length}건 중 ${filtered.length}건 · 검색은 불러온 기록 기준`;
    $('#field-list').replaceChildren(...filtered.map(r => {
      const card = node('article', undefined, 'field-card');
      const cover = r.photos.find(p => p.active); if (cover) card.append(photoImage(cover));
      const body = node('div', undefined, 'field-card-body');
      body.append(node('span', fieldStates[fieldState(r)], `field-tag ${fieldState(r)}`), node('h3', r.clientName), node('p', r.note), node('time', seoulDate(r.createdAt)), node('code', r.id));
      for (const ref of r.reviewRefs || []) body.append(reviewLink(ref));
      const actions = node('div', undefined, 'field-actions');
      actions.append(button('기록 보기', () => open(r)), button(r.deleted ? '복구' : '휴지통', () => trash(r)));
      for (const b of actions.children) b.disabled = busy;
      body.append(actions); card.append(body); return card;
    }));
    $('#field-empty').hidden = filtered.length > 0;
    $('#field-more').hidden = !hasMore;
  }
  function suggestions() {
    const needle = $('#field-client').value.trim().toLocaleLowerCase();
    const matches = needle ? clients.filter(c => !c.isClosed && [c.cleanName, c.clientName, c.address].some(v => String(v || '').toLocaleLowerCase().includes(needle))).slice(0, 8)
      : [...new Map(records.filter(r => !r.deleted).map(r => [r.clientId || r.clientName, { id: r.clientId, cleanName: r.clientName, publicName: r.publicName }])).values()].slice(0, 5);
    $('#field-suggestions').replaceChildren(...matches.map(c => button(`${c.cleanName || c.clientName}${c.address ? ' · ' + c.address : ''}`, () => {
      if (busy) return;
      $('#field-client').value = c.cleanName || c.clientName; $('#field-client-id').value = c.id || ''; $('#field-public-name').value = c.publicName || c.cleanName || c.clientName;
      $('#field-client-help').textContent = c.id ? '기존 거래처를 선택했어요.' : '직접 입력한 업체명으로 기록합니다.';
      dirty = true; saveToken = undefined; $('#field-suggestions').replaceChildren();
    }, 'field-chip')));
    if (needle) $('#field-suggestions').append(button(`“${$('#field-client').value.trim()}” 이름으로 기록`, () => {
      $('#field-client-id').value = ''; $('#field-public-name').value = ''; $('#field-client-help').textContent = '입력한 업체명으로 기록합니다.'; $('#field-suggestions').replaceChildren(); dirty = true; saveToken = undefined;
    }, 'field-chip'));
  }
  function reset() {
    form.reset(); original = undefined; photos = []; recordId = crypto.randomUUID(); dirty = false; saveToken = undefined;
    $('#field-editor-title').textContent = '새 현장 기록'; $('#field-record-meta').textContent = '사진과 짧은 메모만 남겨 주세요.';
    $('#field-client-help').textContent = '기존 업체를 선택하거나 새 이름을 입력하세요.';
    $('#field-save').textContent = '저장하기'; renderPhotos(); suggestions();
  }
  function canLeave() { return !busy && (!dirty || window.confirm('저장하지 않은 내용을 버리고 이동할까요?')); }
  function open(r) {
    if (!canLeave()) return;
    if (r.deleted) { notice('휴지통의 기록입니다. 복구한 뒤 수정해 주세요.'); return; }
    if (r.jobId) { notice(`Codex가 후기를 작성 중입니다. 작업 ID: ${r.jobId}`); return; }
    original = r; recordId = r.id; photos = r.photos.map(p => ({ ...p })); dirty = false; saveToken = undefined;
    $('#field-client').value = r.clientName; $('#field-client-id').value = r.clientId; $('#field-public-name').value = r.publicName; $('#field-note').value = r.note;
    $('#field-editor-title').textContent = '현장 기록 수정'; $('#field-record-meta').textContent = `${seoulDate(r.createdAt)} · ${r.id} · ${fieldStates[fieldState(r)]}`;
    $('#field-save').textContent = '변경사항 저장'; $('#field-suggestions').replaceChildren(); renderPhotos();
    $('#field-editor').scrollIntoView?.({ behavior: 'smooth', block: 'start' }); notice('사진을 추가하거나 내용을 수정할 수 있어요.');
  }
  async function load(resetList = true) {
    if (!user || loading) return;
    const current = generation; loading = true; $('#field-refresh').disabled = true;
    try {
      const result = await store.list(resetList ? undefined : cursor);
      if (current !== generation) return false;
      records = resetList ? result.records : [...records, ...result.records.filter(r => !records.some(old => old.id === r.id))];
      cursor = result.cursor; hasMore = result.hasMore; render();
      const adminNotice = $('#admin-notice'); if (adminNotice) adminNotice.textContent = '';
      return true;
    } catch (e) { if (current === generation) notice(`기록을 불러오지 못했어요. ${e.code === 'permission-denied' ? 'DB 규칙 적용 상태를 확인해 주세요.' : '새로고침으로 다시 시도해 주세요.'}`, true); return false; }
    finally { if (current === generation) { loading = false; $('#field-refresh').disabled = busy; } }
  }
  async function trash(r) {
    if (!canLeave()) return;
    if (!r.deleted && !window.confirm('이 기록을 휴지통으로 옮길까요? 나중에 복구할 수 있습니다.')) return;
    const current = generation; setBusy(true);
    try { await store.trash(r, !r.deleted); if (current !== generation) return; if (original?.id === r.id) reset(); await load(); notice(r.deleted ? '기록을 복구했어요.' : '휴지통으로 옮겼어요.'); }
    catch (e) { if (current === generation) notice(e.code ? '처리하지 못했어요. 연결과 권한을 확인해 주세요.' : e.message, true); }
    finally { if (current === generation) setBusy(false); }
  }
  async function compressPhoto(file) {
    if (typeof createImageBitmap !== 'function' || typeof document.createElement !== 'function' || file.size < 450 * 1024) return file;
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext?.('2d');
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
    } catch { return file; }
    finally { bitmap?.close?.(); }
  }
  async function addFiles(files) {
    if (!user || busy) return;
    const current = generation; setBusy(true); notice('사진을 준비하고 있어요…');
    try {
      if (photos.length + files.length > MAX_PHOTOS) throw new Error('기록 하나에 최대 20장까지 넣을 수 있어요.');
      const incoming = [];
      for (const rawFile of files) {
        photoFile(rawFile);
        const file = await compressPhoto(rawFile);
        const buffer = await file.arrayBuffer();
        const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(b => b.toString(16).padStart(2, '0')).join('');
        if (photos.some(p => p.sha256 === sha256) || incoming.some(p => p.sha256 === sha256)) throw new Error('같은 사진이 이미 들어 있어요. 중복 사진을 제외하고 다시 선택해 주세요.');
        if (current !== generation) return;
        incoming.push({ id: crypto.randomUUID(), file, type: file.type, size: file.size, sha256, active: true, state: 'pending', reviewRefs: [], preview: url(file) });
      }
      if (current !== generation) return;
      photos.push(...incoming); dirty = true; saveToken = undefined; renderPhotos(); notice('사진을 넣었어요. 업체와 청소 내용을 적고 저장해 주세요.');
    } catch (e) { if (current === generation) notice(e.message, true); }
    finally { if (current === generation) { $('#field-camera').value = ''; $('#field-album').value = ''; setBusy(false); } }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (!user || busy) return;
    const current = generation; let input;
    try { input = fieldInput({ clientName: $('#field-client').value, clientId: $('#field-client-id').value, publicName: $('#field-public-name').value, note: $('#field-note').value }, photos.filter(p => p.active).length); }
    catch (e) { notice(e.message, true); return; }
    setBusy(true); saveToken ||= crypto.randomUUID();
    try {
      const pending = photos.filter(p => p.file && p.active);
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        p.storagePath = await store.upload(recordId, p, fraction => { if (current === generation) notice(`사진 저장 중 ${i + 1}/${pending.length} · ${Math.round(fraction * 100)}%`); });
        if (current !== generation) return;
      }
      // Removed, uncommitted uploads have no metadata and remain inaccessible from the record.
      const kept = photos.filter(p => !p.file || p.active);
      await store.save({ id: recordId, original, input, photos: kept, uid: user.uid, saveToken });
      if (current !== generation) return;
      const savedId = recordId; reset(); const refreshed = await load();
      notice(refreshed ? `저장됐어요. 기록 ID: ${savedId} · 아래 목록에서 확인할 수 있어요.` : `저장됐어요. 기록 ID: ${savedId} · 목록은 새로고침해 주세요.`);
    } catch (e) { if (current === generation) notice(e.code ? `저장하지 못했어요. 입력 내용은 유지됩니다. 연결·저장소 권한을 확인하고 다시 저장해 주세요. (${e.code})` : e.message, true); }
    finally { if (current === generation) setBusy(false); }
  });
  $('#field-camera').addEventListener('change', e => addFiles([...e.target.files]));
  $('#field-album').addEventListener('change', e => addFiles([...e.target.files]));
  form.addEventListener('input', () => { dirty = true; saveToken = undefined; });
  $('#field-client').addEventListener('input', () => { $('#field-client-id').value = ''; $('#field-public-name').value = ''; $('#field-client-help').textContent = '아래 업체를 선택하거나 입력한 이름으로 저장할 수 있어요.'; suggestions(); });
  $('#field-new').addEventListener('click', () => { if (canLeave()) { reset(); notice('새 현장 기록을 남겨 주세요.'); } });
  $('#field-search').addEventListener('input', render); $('#field-filter').addEventListener('change', render); $('#field-trash').addEventListener('change', render);
  $('#field-more').addEventListener('click', () => { if (!busy) load(false); }); $('#field-refresh').addEventListener('click', () => { if (!busy) load(); });
  $('#admin-logout').addEventListener('click', event => { if (busy || (dirty && !window.confirm('저장하지 않은 내용을 버리고 로그아웃할까요?'))) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  window.addEventListener('beforeunload', event => { if (dirty || busy) { event.preventDefault(); event.returnValue = ''; } });
  return {
    clear() {
      generation++; user = undefined; records = []; clients = []; photos = []; original = undefined; dirty = false; loading = false; cursor = undefined; hasMore = false;
      for (const value of urls) URL.revokeObjectURL(value); urls.clear(); images.clear(); reset(); render(); notice(''); setBusy(false);
    },
    async login(nextUser) {
      user = nextUser; const current = generation; reset(); await load();
      try { const result = await store.clients(); if (current !== generation) return; clients = result; suggestions(); }
      catch { if (current === generation) notice('거래처 목록을 불러오지 못했어요. 업체명을 직접 입력해도 저장할 수 있습니다.'); }
    },
  };
}
