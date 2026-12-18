import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fieldCloudToken } from './field-cloud-auth.mjs';
import { firebaseConfig } from '../firebase-client.js';

const apply = process.argv.includes('--apply');
const project = firebaseConfig.projectId;
const bucket = firebaseConfig.storageBucket;
const rulesApi = `https://firebaserules.googleapis.com/v1/projects/${project}`;
const backup = new URL(`../backups/firebase/field-backend-${new Date().toISOString().replace(/[:.]/g, '-')}/`, import.meta.url);
await mkdir(backup, { recursive: true });
const headers = { Authorization: `Bearer ${await fieldCloudToken()}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' };
async function request(url, method = 'GET', body, missing = false) {
  const response = await fetch(url, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(45000) });
  if (missing && response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${new URL(url).hostname}: ${response.status} ${data.error?.message || '요청 실패'}`);
  return data;
}
const save = (name, value) => writeFile(new URL(name, backup), JSON.stringify(value, null, 2));
const normalized = text => text.replaceAll('\r\n', '\n').trim();
const firestore = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
const storage = await readFile(new URL('../storage.rules', import.meta.url), 'utf8');
const oldFirestoreRelease = await request(`${rulesApi}/releases/cloud.firestore`);
const oldFirestore = await request(`https://firebaserules.googleapis.com/v1/${oldFirestoreRelease.rulesetName}`);
await save('firestore-before.json', { release: oldFirestoreRelease, ruleset: oldFirestore });
const existingSource = oldFirestore.source.files.find(f => f.name === 'firestore.rules')?.content;
const withoutField = firestore.replace(/    match \/field_records\/\{recordId\} \{[\s\S]*?(?=    \/\/ Existing collections)/, '');
if (normalized(existingSource || '') !== normalized(withoutField) && normalized(existingSource || '') !== normalized(firestore)) throw new Error('운영 DB 규칙이 예상한 기준과 다릅니다. 기존 규칙을 병합한 뒤 다시 실행하세요.');
const bucketUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}`;
let bucketInfo = await request(bucketUrl, 'GET', undefined, true);
await save('bucket-before.json', bucketInfo);
for (const [name, content] of [['firestore.rules', firestore], ['storage.rules', storage]]) {
  const result = await request(`${rulesApi}:test`, 'POST', { source: { files: [{ name, content }] } });
  if (result.issues?.some(i => i.severity === 'ERROR')) throw new Error(`${name}: ${JSON.stringify(result.issues)}`);
  console.log(`${name}: 컴파일 통과`);
}
console.log(`백업: ${backup.pathname}`);
if (!apply) { console.log(JSON.stringify({ apply: false, bucketExists: Boolean(bucketInfo), location: bucketInfo?.location || 'ASIA-NORTHEAST3' })); }
else {
  const projectInfo = await request(`https://cloudresourcemanager.googleapis.com/v1/projects/${project}`);
  const projectNumber = projectInfo.projectNumber;
  const operation = await request(`https://serviceusage.googleapis.com/v1/projects/${projectNumber}/services/firebasestorage.googleapis.com:enable`, 'POST', {});
  if (operation.name && !operation.done) {
    for (let i = 0; i < 30; i++) {
      const progress = await request(`https://serviceusage.googleapis.com/v1/${operation.name}`);
      if (progress.error) throw new Error(JSON.stringify(progress.error));
      if (progress.done) break;
      if (i === 29) throw new Error('Storage API 활성화가 진행 중입니다. 잠시 후 같은 명령으로 재개하세요.');
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
  console.log('사진 저장 API 활성화 확인');
  if (!bucketInfo) {
    const created = await request(`https://firebasestorage.googleapis.com/v1alpha/projects/${projectNumber}/defaultBucket`, 'POST', { location: 'ASIA-NORTHEAST3' });
    await save('bucket-created.json', created);
    bucketInfo = await request(bucketUrl);
    if (bucketInfo.name !== bucket) throw new Error('생성된 버킷 이름이 웹 설정과 다릅니다.');
    console.log(`사진 저장소 생성: ${bucketInfo.name} (${bucketInfo.location})`);
  }
  const storageReleaseName = `firebase.storage/${bucket}`;
  const oldStorageRelease = await request(`${rulesApi}/releases/${storageReleaseName}`, 'GET', undefined, true);
  if (oldStorageRelease) {
    const oldStorage = await request(`https://firebaserules.googleapis.com/v1/${oldStorageRelease.rulesetName}`);
    await save('storage-before.json', { release: oldStorageRelease, ruleset: oldStorage });
    const previous = oldStorage.source.files.map(f => f.content).join('\n');
    const initialBucket = JSON.parse(await readFile(new URL('bucket-before.json', backup), 'utf8'));
    if (initialBucket && normalized(previous) !== normalized(storage)) throw new Error('기존 사진 저장 규칙이 다릅니다. 다른 앱의 규칙을 검토한 후 병합하세요.');
  }
  const origins = ['https://www.wonnaecare.co.kr', 'https://wonnaecare.co.kr', 'http://127.0.0.1:5173', 'http://localhost:5173'];
  const cors = [...(bucketInfo.cors || [])];
  const uncovered = origins.filter(origin => !cors.some(rule => (rule.origin?.includes(origin) || rule.origin?.includes('*')) && rule.method?.includes('GET')));
  if (uncovered.length) cors.push({ origin: uncovered, method: ['GET'], maxAgeSeconds: 3600 });
  if (uncovered.length) {
    bucketInfo = await request(`${bucketUrl}?ifMetagenerationMatch=${bucketInfo.metageneration}`, 'PATCH', { cors });
    console.log('기존 설정을 보존하고 사진 조회 CORS 추가');
  }
  async function deploy(name, content, releaseName, oldRelease) {
    const fresh = await request(`${rulesApi}/releases/${releaseName}`, 'GET', undefined, true);
    if ((fresh?.rulesetName || null) !== (oldRelease?.rulesetName || null)) throw new Error('다른 배포에서 보안 규칙이 변경되었습니다. 재조회 후 병합하세요.');
    const ruleset = await request(`${rulesApi}/rulesets`, 'POST', { source: { files: [{ name, content }] } });
    const release = { name: `projects/${project}/releases/${releaseName}`, rulesetName: ruleset.name };
    const result = oldRelease ? await request(`${rulesApi}/releases/${releaseName}`, 'PATCH', { release, updateMask: 'rulesetName' }) : await request(`${rulesApi}/releases`, 'POST', release);
    await save(`${name}-release.json`, result);
    console.log(`규칙 배포 완료: ${releaseName}`);
  }
  await deploy('storage.rules', storage, storageReleaseName, oldStorageRelease);
  await deploy('firestore.rules', firestore, 'cloud.firestore', oldFirestoreRelease);
  const result = { project, bucket, location: bucketInfo.location, cors: bucketInfo.cors, firestore: await request(`${rulesApi}/releases/cloud.firestore`), storage: await request(`${rulesApi}/releases/${storageReleaseName}`) };
  await save('deployment-result.json', result);
  console.log(JSON.stringify({ deployed: true, bucket, location: bucketInfo.location, backup: backup.pathname }));
}
