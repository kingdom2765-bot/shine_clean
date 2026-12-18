// Compiles the local rules using the Rules API; never creates rulesets or releases.
import { readFile } from 'node:fs/promises';
import { firebaseConfig } from '../firebase-client.js';
import { fieldCloudToken } from './field-cloud-auth.mjs';

const headers = { Authorization: `Bearer ${await fieldCloudToken()}`, 'x-goog-user-project': firebaseConfig.projectId, 'Content-Type': 'application/json' };
for (const name of ['firestore.rules', 'storage.rules']) {
  const content = await readFile(new URL(`../${name}`, import.meta.url), 'utf8');
  const response = await fetch(`https://firebaserules.googleapis.com/v1/projects/${firebaseConfig.projectId}:test`, { method: 'POST', headers, body: JSON.stringify({ source: { files: [{ name, content }] } }), signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${name}: Rules API ${response.status}. 인증과 네트워크를 확인하세요.`);
  const result = await response.json();
  const errors = (result.issues || []).filter(i => i.severity === 'ERROR');
  if (errors.length) throw new Error(`${name}: ${JSON.stringify(errors)}`);
  console.log(`${name}: 컴파일 통과 (배포하지 않음)`);
}
