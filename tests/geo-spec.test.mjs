import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { loadPosts, validatePosts, encodePost } from '../scripts/info-content.mjs';
import { loadLawPosts, lawHref } from '../scripts/law-build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const documentFor = async path => new JSDOM(await readFile(join(root, path), 'utf8'), { url: 'https://www.wonnaecare.co.kr/' + path }).window.document;
const lawPaths = [
  '/hospital-law/infection-control/environmental-surface-cleaning-disinfection-rules/',
  '/hospital-law/instruments/medical-instruments-cleaning-disinfection-sterilization-rules/'
];
before(async () => { await build(); });

test('dental title, visible heading and description focus on dental cleaning without regional cannibalization', async () => {
  const doc = await documentFor('clinic/dentistry.html');
  assert.equal(doc.querySelectorAll('h1').length, 1);
  const h1 = doc.querySelector('h1').textContent;
  for (const copy of [doc.title, h1, doc.querySelector('meta[name=description]').content]) {
    assert.ok(copy.includes('병원청소 업체'), copy);
  }
  for (const copy of [doc.title, h1]) {
    assert.doesNotMatch(copy, /서초|강남/);
    assert.ok((copy.match(/치과/g) || []).length <= 2, copy);
  }
});

test('night cleaning query appears in a mapped title or H1 without promising fixed hours', async () => {
  const docs = await Promise.all(['area/gangnam.html', 'service/hospital-regular-cleaning.html'].map(documentFor));
  assert.ok(docs.some(doc => [doc.title, doc.querySelector('h1').textContent].some(text => text.includes('강남 병원 야간청소 업체'))));
  assert.ok(docs[0].title.includes('강남구 병원청소'));
  assert.ok(docs[1].title.includes('강남 병원 정기청소 업체'));
  assert.match(docs[1].querySelector('main').textContent, /작업 허용 시간.*인력 운영 가능 여부.*확인한 뒤 협의/);
  for (const doc of docs) assert.doesNotMatch(doc.querySelector('main').textContent, /24시간|365일|연중무휴/);
});

test('seven GEO articles align metadata and Article headlines and link to published legal guides', async () => {
  const posts = await loadPosts(root);
  const laws = new Map((await loadLawPosts(root)).map(post => [lawHref(post), post]));
  const keywords = { '052':'서초 치과 청소 업체', '093':'서초 치과 청소 업체', '166':'서초 치과 청소 업체', '083':'강남 한의원 청소 업체', '149':'강남 한의원 청소 업체', '113':'강남 치과 청소 업체', '133':'강남 치과 청소 업체' };
  for (const [id, keyword] of Object.entries(keywords)) {
    const post = posts.find(item => item.id === `wn-${id}`);
    const doc = await documentFor(`info/${post.slug}/index.html`);
    const h1 = doc.querySelector('h1').textContent;
    for (const text of [doc.title, h1, doc.querySelector('meta[name=description]').content]) assert.ok(text.includes(keyword), post.id);
    const graph = [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap(node => { const data = JSON.parse(node.textContent); return data['@graph'] || [data]; });
    assert.equal(graph.find(item => item['@type'] === 'Article').headline, h1);
    assert.equal(doc.querySelectorAll('h1').length, 1);
    for (const path of lawPaths) {
      const link = [...doc.querySelectorAll('main a[href]')].find(node => new URL(node.href).pathname === path);
      assert.ok(link, `${post.id}: ${path}`);
      assert.notEqual(link.textContent.replace(' ↗', ''), '관련 안내');
      assert.equal(laws.get(path)?.status, 'published');
      await readFile(join(root, path.slice(1), 'index.html'));
    }
  }
});

test('information link validation resolves law sources and rejects missing, draft and invalid anchors', async () => {
  const posts = await loadPosts(root);
  const candidate = { ...posts.find(post => post.id === 'wn-093'), body_markdown: '환경표면 관리와 의료기구 관리의 경계를 확인합니다. '.repeat(10), related_links: [lawPaths[0] + '#sources'] };
  await assert.doesNotReject(validatePosts([candidate], root));
  await assert.rejects(validatePosts([{ ...candidate, related_links: ['/hospital-law/infection-control/missing-guide/'] }], root), /없는 법령 글 링크/);
  await assert.rejects(validatePosts([{ ...candidate, related_links: [lawPaths[0] + '#missing-anchor'] }], root), /없는 앵커/);
  const fixture = await mkdtemp(join(tmpdir(), 'shine-geo-law-'));
  try {
    const laws = await loadLawPosts(root);
    const target = laws.find(post => lawHref(post) === lawPaths[0]);
    await mkdir(join(fixture, 'content/hospital-law'), { recursive: true });
    await writeFile(join(fixture, 'content/hospital-law/draft.md'), encodePost({ ...target, status: 'draft' }));
    await assert.rejects(validatePosts([{ ...candidate, related_links: [lawPaths[0]] }], fixture), /미발행 법령 글/);
  } finally {
    assert.equal(dirname(fixture), resolve(tmpdir()));
    assert.ok(basename(fixture).startsWith('shine-geo-law-'));
    await rm(fixture, { recursive: true, force: true });
  }
});
