// Small Firestore REST adapter for the Codex tool. Uses short-lived gcloud OAuth
// credentials, with no service-account key or Application Default Credentials setup.
export function encodeField(value) {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeField) } };
  if (value && typeof value === 'object') return { mapValue: { fields: encodeFields(value) } };
  throw new Error('지원하지 않는 Firestore 필드입니다.');
}
export const encodeFields = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, encodeField(value)]));
export function decodeField(value) {
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeField);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields || {});
  throw new Error('예상하지 못한 Firestore 필드입니다.');
}
export const decodeFields = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, decodeField(value)]));

export function createFieldRest({ projectId, token, fetcher = fetch }) {
  const database = `projects/${projectId}/databases/(default)`;
  const documents = `${database}/documents`;
  const endpoint = 'https://firestore.googleapis.com/v1/';
  async function request(path, body, method = body ? 'POST' : 'GET', missing = false) {
    const response = await fetcher(endpoint + path, { method, headers: { Authorization: `Bearer ${await token()}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
    if (missing && response.status === 404) return null;
    const value = await response.json();
    if (!response.ok) { const error = new Error(`Firestore ${response.status}: ${value.error?.message || '요청 실패'}`); error.code = value.error?.status; throw error; }
    return value;
  }
  const snapshot = (path, doc) => ({ id: path.split('/').at(-1), exists: Boolean(doc), data: () => doc ? decodeFields(doc.fields || {}) : undefined });
  function reference(path) {
    return { path, collection: name => collection(`${path}/${name}`),
      async get() { return snapshot(path, await request(`${documents}/${path}`, undefined, 'GET', true)); },
    };
  }
  function collection(path, ordering, count) {
    return { doc: id => reference(`${path}/${id}`),
      orderBy: (field, direction) => collection(path, { field: { fieldPath: field }, direction: direction === 'desc' ? 'DESCENDING' : 'ASCENDING' }, count),
      limit: value => collection(path, ordering, value),
      async get() {
        const parts = path.split('/'), collectionId = parts.pop(), parent = parts.length ? `${documents}/${parts.join('/')}` : documents;
        const result = await request(`${parent}:runQuery`, { structuredQuery: { from: [{ collectionId }], ...(ordering ? { orderBy: [ordering] } : {}), ...(count ? { limit: count } : {}) } });
        const docs = result.filter(item => item.document).map(item => snapshot(item.document.name.slice(documents.length + 1), item.document));
        return { docs, size: docs.length };
      },
    };
  }
  return { collection,
    async runTransaction(callback) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const { transaction } = await request(`${documents}:beginTransaction`, { options: { readWrite: {} } });
        const writes = []; let hasWrites = false;
        try {
          const result = await callback({
            async get(ref) {
              if (hasWrites) throw new Error('트랜잭션에서는 모든 조회를 쓰기 전에 수행해야 합니다.');
              const doc = await request(`${documents}/${ref.path}?transaction=${encodeURIComponent(transaction)}`, undefined, 'GET', true);
              return snapshot(ref.path, doc);
            },
            set(ref, value) { hasWrites = true; writes.push({ update: { name: `${documents}/${ref.path}`, fields: encodeFields(value) } }); },
            update(ref, value) { hasWrites = true; writes.push({ update: { name: `${documents}/${ref.path}`, fields: encodeFields(value) }, updateMask: { fieldPaths: Object.keys(value) }, currentDocument: { exists: true } }); },
            delete(ref) { hasWrites = true; writes.push({ delete: `${documents}/${ref.path}` }); },
          });
          if (writes.length) await request(`${documents}:commit`, { transaction, writes });
          else await request(`${documents}:rollback`, { transaction });
          return result;
        } catch (error) {
          await request(`${documents}:rollback`, { transaction }).catch(() => {});
          if (error.code !== 'ABORTED' || attempt === 4) throw error;
        }
      }
    },
    async terminate() {},
  };
}
