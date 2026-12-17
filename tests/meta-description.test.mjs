import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { publicPages, clientPagePath } from '../scripts/seo.mjs';
import { infoOutputs } from '../scripts/info-build.mjs';
import { lawOutputs } from '../scripts/law-build.mjs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('site.config.json', root), 'utf8'));
const descriptionOf = html => new JSDOM(html).window.document.querySelector('meta[name=description]')?.content ?? null;

// 검색엔진 결과에서 잘리지 않고 클릭 이유를 담을 수 있는 길이를 유지합니다.
const MIN = 80, MAX = 160;

test('every indexable page carries a specific, unique meta description of 80–160 characters', async () => {
  await build();
  const clients = JSON.parse(await readFile(new URL('data/public-clients.json', root), 'utf8'));
  const directoryPages = Array.from({ length: Math.max(1, Math.ceil(clients.length / 12)) }, (_, index) => clientPagePath(index + 1));
  const paths = [...publicPages, ...directoryPages.slice(1), 'info/index.html', 'hospital-law/index.html'];
  const seen = new Map();
  for (const path of paths) {
    const description = descriptionOf(await readFile(new URL(path, root), 'utf8'));
    assert.ok(description, `${path}: description missing`);
    const length = [...description.trim()].length;
    assert.ok(length >= MIN, `${path}: description too short (${length})`);
    assert.ok(length <= MAX, `${path}: description too long (${length})`);
    assert.ok(!seen.has(description), `${path}: description duplicates ${seen.get(description)}`);
    seen.set(description, path);
  }
});

test('generated information and law listings keep a long description on every page', async () => {
  await build();
  const contentRoot = fileURLToPath(root);
  const listings = await readdir(new URL('info/page/', root), { recursive: true }).catch(() => []);
  const infoPages = ['info/index.html', ...listings.filter(name => /index\.html$/.test(name)).map(name => `info/page/${name.replaceAll('\\', '/')}`)];
  const lawListings = await readdir(new URL('hospital-law/page/', root), { recursive: true }).catch(() => []);
  const lawPages = ['hospital-law/index.html', ...lawListings.filter(name => /index\.html$/.test(name)).map(name => `hospital-law/page/${name.replaceAll('\\', '/')}`)];
  const info = await infoOutputs(contentRoot, config);
  const law = await lawOutputs(contentRoot, config);
  assert.ok(infoPages.length > 1 && lawPages.length > 1, 'pagination exists');
  const descriptions = new Set();
  for (const path of [...infoPages, ...lawPages]) {
    const description = descriptionOf(await readFile(new URL(path, root), 'utf8'));
    assert.ok(description, `${path}: description missing`);
    const length = [...description.trim()].length;
    assert.ok(length >= MIN, `${path}: description too short (${length})`);
    assert.ok(length <= MAX, `${path}: description too long (${length})`);
    descriptions.add(description);
  }
  assert.equal(descriptions.size, infoPages.length + lawPages.length, 'each listing page has its own description');
  for (const post of [...info.posts, ...law.posts]) {
    const length = [...post.meta_description.trim()].length;
    assert.ok(length >= MIN, `${post.id ?? post.slug}: article description too short (${length})`);
    assert.ok(length <= MAX, `${post.id ?? post.slug}: article description too long (${length})`);
  }
});
