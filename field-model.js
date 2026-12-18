export const fieldStates = Object.freeze({ pending: '미반영', writing: '작성 중', partial: '일부 반영', used: '반영 완료' });
export const MAX_PHOTOS = 20;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export function fieldState(record) {
  const photos = (record.photos || []).filter(p => p.active);
  if (record.jobId || photos.some(p => p.state === 'writing')) return 'writing';
  const used = photos.filter(p => p.state === 'used').length;
  if (photos.length && used === photos.length) return 'used';
  return used || record.reviewRefs?.length ? 'partial' : 'pending';
}
export function fieldInput(input, count) {
  const clientName = String(input.clientName || '').trim();
  const note = String(input.note || '').trim();
  if (!clientName || clientName.length > 200) throw new Error('업체명을 200자 이내로 입력해 주세요.');
  if (!note || note.length > 2000) throw new Error('청소 내용을 2,000자 이내로 입력해 주세요.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_PHOTOS) throw new Error(`사진을 1~${MAX_PHOTOS}장 넣어 주세요.`);
  return { clientName, clientId: input.clientId || '', publicName: String(input.publicName || clientName).trim(), note };
}
export function photoFile(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('JPG, PNG, WebP 사진을 선택해 주세요. HEIC 사진은 휴대폰에서 JPG로 변환한 뒤 넣어 주세요.');
  if (!file.size || file.size > MAX_PHOTO_BYTES) throw new Error('사진 한 장은 10MB 이내로 넣어 주세요.');
}
export function filterFieldRecords(records, search, state, trash = false) {
  const needle = search.trim().toLocaleLowerCase();
  return records.filter(r => Boolean(r.deleted) === trash && (state === 'all' || fieldState(r) === state)
    && (!needle || [r.id, r.clientName, r.note].some(v => String(v || '').toLocaleLowerCase().includes(needle))));
}
export function seoulDate(value) {
  const date = value?.toDate?.() || (value ? new Date(value) : null);
  return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' }).format(date) : '저장 중';
}

// Shared with the authenticated Codex CLI. A claim is explicit and never expires silently.
export function claimField(record, photoIds, jobId) {
  if (record.deleted || record.jobId) throw new Error('휴지통 또는 다른 작업에서 작성 중인 기록입니다.');
  const photos = record.photos.filter(p => photoIds.includes(p.id));
  if (!photos.length || photos.length !== new Set(photoIds).size || photos.some(p => !p.active || p.state !== 'pending')) throw new Error('미반영 사진만 선택할 수 있습니다.');
  return { jobId, photoIds: photos.map(p => p.id) };
}
export function completeField(record, photoIds, jobId, review) {
  if (!review.id || !review.url || !/^https:\/\//.test(review.url)) throw new Error('등록된 후기 ID와 HTTPS 주소가 필요합니다.');
  if (record.jobId !== jobId) throw new Error('후기 작업 ID가 일치하지 않습니다.');
  const selected = record.photos.filter(p => photoIds.includes(p.id));
  if (selected.length !== photoIds.length || selected.some(p => p.jobId !== jobId || p.state !== 'writing')) throw new Error('사진의 작성 상태가 변경되었습니다.');
  return selected;
}
