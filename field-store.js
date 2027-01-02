import { fieldInput, MAX_PHOTOS } from './field-model.js';

export function createFieldStore({ sdk, db, storageSdk, storage }) {
  const root = id => sdk.doc(db, 'field_records', id);
  const photoRef = (id, photoId) => sdk.doc(db, 'field_records', id, 'photos', photoId);
  const version = r => r?.revision || 0;
  async function hydrate(doc) {
    const photos = await sdk.getDocs(sdk.collection(db, 'field_records', doc.id, 'photos'));
    return { ...doc.data(), id: doc.id, photos: photos.docs.map(p => ({ ...p.data(), id: p.id })) };
  }
  return {
    async list(cursor) {
      const snap = await sdk.getDocs(sdk.query(sdk.collection(db, 'field_records'), sdk.orderBy('createdAt', 'desc'), ...(cursor ? [sdk.startAfter(cursor)] : []), sdk.limit(30)));
      return { records: await Promise.all(snap.docs.map(hydrate)), cursor: snap.docs.at(-1), hasMore: snap.size === 30 };
    },
    async clients() {
      const records = []; let cursor;
      do {
        const snap = await sdk.getDocs(sdk.query(sdk.collection(db, 'client_records'), sdk.orderBy(sdk.documentId()), ...(cursor ? [sdk.startAfter(cursor)] : []), sdk.limit(200)));
        records.push(...snap.docs.map(d => ({ ...d.data(), id: d.id })));
        cursor = snap.size === 200 ? snap.docs.at(-1) : null;
      } while (cursor);
      return records;
    },
    async image(path) { return storageSdk.getBlob(storageSdk.ref(storage, path), 10 * 1024 * 1024); },
    async upload(recordId, photo, progress) {
      const path = `field-records/${recordId}/${photo.id}`;
      const ref = storageSdk.ref(storage, path);
      try {
        const metadata = await storageSdk.getMetadata(ref);
        if (metadata.customMetadata?.sha256 !== photo.sha256) throw new Error('사진 ID가 충돌했습니다. 새 기록으로 다시 시도해 주세요.');
        progress(1); return path;
      } catch (error) { if (error.code !== 'storage/object-not-found') throw error; }
      await new Promise((resolve, reject) => {
        storageSdk.uploadBytesResumable(ref, photo.file, { contentType: photo.type, cacheControl: 'private,max-age=0', customMetadata: { sha256: photo.sha256 } })
          .on('state_changed', s => progress(s.bytesTransferred / s.totalBytes), reject, resolve);
      });
      return path;
    },
    async save({ id, original, input, photos, uid, saveToken }) {
      const active = photos.filter(p => p.active);
      const values = fieldInput(input, active.length);
      if (photos.length > MAX_PHOTOS) throw new Error('기록 하나에는 제거한 사진을 포함해 최대 20장까지 보관합니다. 새 기록으로 추가해 주세요.');
      return sdk.runTransaction(db, async tx => {
        const snapshot = await tx.get(root(id));
        const latest = snapshot.exists() ? snapshot.data() : null;
        if (latest?.saveToken === saveToken) return; // The previous commit succeeded but its response was lost.
        if ((!original && latest) || (original && (!latest || version(latest) !== version(original)))) throw new Error('다른 창 또는 Codex에서 변경한 기록입니다. 입력 내용을 보관한 뒤 기록을 새로 불러와 주세요.');
        if (latest?.jobId) throw new Error('Codex가 후기를 작성 중입니다. 작업이 끝난 후 수정해 주세요.');
        const data = { ...values, updatedAt: sdk.serverTimestamp(), revision: version(latest) + 1, saveToken };
        if (!latest) tx.set(root(id), { ...data, id, createdAt: sdk.serverTimestamp(), deleted: false, reviewRefs: [], jobId: '' });
        else tx.update(root(id), data);
        for (const p of photos) {
          const old = original?.photos.find(item => item.id === p.id);
          if (!old) tx.set(photoRef(id, p.id), { id: p.id, recordId: id, storagePath: p.storagePath, type: p.type, size: p.size, sha256: p.sha256, active: p.active, state: 'pending', jobId: '', reviewRefs: [], createdAt: sdk.serverTimestamp() });
          else if (old.active !== p.active) tx.update(photoRef(id, p.id), { active: p.active });
        }
      });
    },
    async trash(record, deleted) {
      await sdk.runTransaction(db, async tx => {
        const snap = await tx.get(root(record.id));
        if (!snap.exists() || version(snap.data()) !== version(record)) throw new Error('기록이 변경되었습니다. 새로고침 후 다시 시도해 주세요.');
        if (snap.data().jobId) throw new Error('후기 작성 중인 기록은 이동할 수 없습니다.');
        tx.update(root(record.id), { deleted, updatedAt: sdk.serverTimestamp(), revision: version(record) + 1 });
      });
    },
  };
}
