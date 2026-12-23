import { claimField, completeField } from '../field-model.js';

const uuid = /^[a-f0-9-]{36}$/;
export function reviewSelection(value) {
  if (!Array.isArray(value?.records) || !value.records.length || value.records.length > 10) throw new Error('records에 1~10개 기록을 지정하세요.');
  const records = value.records.map(r => {
    if (!uuid.test(r.id) || !Array.isArray(r.photoIds) || !r.photoIds.length || r.photoIds.length > 20 || r.photoIds.some(id => !uuid.test(id)) || new Set(r.photoIds).size !== r.photoIds.length) throw new Error('기록·사진 ID를 확인하세요.');
    return { id: r.id, photoIds: [...r.photoIds].sort() };
  }).sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(records.map(r => r.id)).size !== records.length) throw new Error('같은 기록을 중복 지정할 수 없습니다.');
  return records;
}

export function createReviewWorkflow(db, timestamp) {
  const recordRef = id => db.collection('field_records').doc(id);
  const jobRef = id => db.collection('field_review_jobs').doc(id);
  const usageRef = sha => db.collection('field_photo_usage').doc(sha);
  async function readRecords(tx, selections) {
    const result = [];
    for (const selection of selections) {
      const ref = recordRef(selection.id), snap = await tx.get(ref);
      if (!snap.exists) throw new Error(`기록이 없습니다: ${selection.id}`);
      const photos = [];
      for (const id of selection.photoIds) {
        const p = await tx.get(ref.collection('photos').doc(id));
        if (!p.exists) throw new Error(`사진이 없습니다: ${id}`);
        photos.push({ ...p.data(), id });
      }
      result.push({ ...snap.data(), id: selection.id, photos, ref, photoIds: selection.photoIds });
    }
    return result;
  }
  return {
    async claim(jobId, manifest) {
      if (!uuid.test(jobId)) throw new Error('유효한 작업 ID가 필요합니다.');
      const selections = reviewSelection(manifest);
      return db.runTransaction(async tx => {
        const existing = await tx.get(jobRef(jobId));
        if (existing.exists) {
          if (existing.data().status === 'writing' && JSON.stringify(reviewSelection({ records: existing.data().records })) === JSON.stringify(selections)) return { id: jobId, ...existing.data() };
          throw new Error('이미 사용한 작업 ID입니다.');
        }
        const records = await readRecords(tx, selections);
        const hashes = new Set(), usages = [];
        for (const record of records) {
          claimField(record, record.photoIds, jobId);
          for (const p of record.photos) {
            if (!/^[a-f0-9]{64}$/.test(p.sha256) || hashes.has(p.sha256)) throw new Error('선택 자료 안에 같은 사진이 중복되었거나 해시가 없습니다.');
            hashes.add(p.sha256);
            const usage = await tx.get(usageRef(p.sha256));
            if (usage.exists) throw new Error(`이미 후기에 사용했거나 다른 작업에서 작성 중인 동일 사진입니다: ${p.id}`);
            usages.push({ hash: p.sha256, recordId: record.id, photoId: p.id });
          }
        }
        const job = { status: 'writing', records: selections, createdAt: timestamp(), updatedAt: timestamp() };
        tx.set(jobRef(jobId), job);
        for (const r of records) {
          tx.update(r.ref, { jobId, revision: r.revision + 1, updatedAt: timestamp() });
          for (const p of r.photos) tx.update(r.ref.collection('photos').doc(p.id), { state: 'writing', jobId });
        }
        for (const usage of usages) tx.set(usageRef(usage.hash), { ...usage, state: 'writing', jobId });
        return { id: jobId, ...job };
      });
    },
    async complete(jobId, review, verifyPublication) {
      if (!uuid.test(jobId)) throw new Error('유효한 작업 ID가 필요합니다.');
      const current = await jobRef(jobId).get();
      if (!current.exists) throw new Error('후기 작업이 없습니다.');
      if (current.data().status === 'completed') {
        if (current.data().review.id !== review.id || current.data().review.url !== review.url) throw new Error('이미 다른 후기로 완료한 작업입니다.');
        return { id: jobId, ...current.data() };
      }
      if (current.data().status !== 'writing') throw new Error('작성 중인 작업만 완료할 수 있습니다.');
      await verifyPublication({ id: jobId, ...current.data() }, review);
      return db.runTransaction(async tx => {
        const snap = await tx.get(jobRef(jobId));
        const job = snap.data();
        if (job.status === 'completed' && job.review.id === review.id && job.review.url === review.url) return { id: jobId, ...job };
        if (job.status !== 'writing') throw new Error('작업 상태가 변경되었습니다.');
        const records = await readRecords(tx, job.records);
        for (const r of records) completeField(r, r.photoIds, jobId, review);
        const reflected = { id: review.id, url: review.url, reflectedAt: timestamp() };
        for (const r of records) {
          tx.update(r.ref, { jobId: '', revision: r.revision + 1, updatedAt: timestamp(), reviewRefs: [...r.reviewRefs, reflected] });
          for (const p of r.photos) {
            tx.update(r.ref.collection('photos').doc(p.id), { state: 'used', jobId: '', reviewRefs: [...p.reviewRefs, reflected] });
            tx.set(usageRef(p.sha256), { state: 'used', jobId, recordId: r.id, photoId: p.id, review: reflected });
          }
        }
        tx.update(jobRef(jobId), { status: 'completed', review: reflected, updatedAt: timestamp() });
        return { id: jobId, status: 'completed', review: reflected };
      });
    },
    async release(jobId, reason, verifyUnpublished) {
      if (!uuid.test(jobId) || !reason?.trim()) throw new Error('작업 ID와 중단 사유가 필요합니다.');
      await verifyUnpublished(jobId);
      return db.runTransaction(async tx => {
        const snap = await tx.get(jobRef(jobId));
        if (!snap.exists || snap.data().status !== 'writing') throw new Error('작성 중인 작업만 해제할 수 있습니다.');
        const records = await readRecords(tx, snap.data().records);
        const usages = [];
        for (const r of records) {
          if (r.jobId !== jobId || r.photos.some(p => p.jobId !== jobId || p.state !== 'writing')) throw new Error('잠금 상태가 변경되었습니다.');
          for (const p of r.photos) {
            const usage = await tx.get(usageRef(p.sha256));
            if (!usage.exists || usage.data().jobId !== jobId || usage.data().state !== 'writing') throw new Error('사진 사용 이력이 변경되었습니다.');
            usages.push(usageRef(p.sha256));
          }
        }
        for (const r of records) {
          tx.update(r.ref, { jobId: '', revision: r.revision + 1, updatedAt: timestamp() });
          for (const p of r.photos) tx.update(r.ref.collection('photos').doc(p.id), { state: 'pending', jobId: '' });
        }
        for (const ref of usages) tx.delete(ref);
        tx.update(jobRef(jobId), { status: 'released', reason: reason.trim(), updatedAt: timestamp() });
        return { id: jobId, status: 'released' };
      });
    },
  };
}
