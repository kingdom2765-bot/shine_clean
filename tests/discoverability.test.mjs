import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { faqEntries, faqSchema } from '../scripts/faq-schema.mjs';
import { llmsTxt } from '../scripts/llms-txt.mjs';
import { publicPages } from '../scripts/seo.mjs';
import { decodePublicDocuments } from '../scripts/refresh-public-clients.mjs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('site.config.json', root), 'utf8'));

const readJsonLd = doc => [...doc.querySelectorAll('script[type="application/ld+json"]')]
  .map(node => JSON.parse(node.textContent))
  .find(data => data['@type'] === 'FAQPage');

test('Q&A sections carry FAQPage data that matches the visible questions and answers', async () => {
  await build();
  const expectCounts = {
    'guide/faq.html': 14,
    'p1-hospital-regular-cleaning.html': 9,
    'p4-change-guide.html': 8,
    'p2-why-specialist.html': 3,
    'p5-estimate.html': 4,
    'guide/cost.html': 6,
    'service/hospital-regular-cleaning.html': 4,
    'clinic/dentistry.html': 7,
    'clinic/internal-medicine.html': 7,
    'area/gangnam.html': 16,
    'area/seocho.html': 15,
    'area/songpa.html': 12,
    'area/gangdong.html': 8,
    'area/gangseo.html': 8,
    'area/yeongdeungpo.html': 8,
    'area/mapo.html': 8,
    'area/nowon.html': 8,
    'area/eunpyeong.html': 8,
    'area/gwanak.html': 8,
    'opening-cleaning.html': 6,
  };
  for (const [path, count] of Object.entries(expectCounts)) {
    const doc = new JSDOM(await readFile(new URL(path, root), 'utf8')).window.document;
    const schema = readJsonLd(doc);
    assert.ok(schema, `${path}: FAQPage`);
    assert.equal(schema.mainEntity.length, count, path);
    for (const item of schema.mainEntity) {
      assert.equal(item['@type'], 'Question');
      assert.ok(item.name.length > 5 && !/^Q\./.test(item.name), `${path}: ${item.name}`);
      assert.ok(item.acceptedAnswer.text.length > 10, `${path}: ${item.name} answer`);
      assert.equal(doc.body.textContent.includes(item.name), true, `${path}: visible question`);
    }
  }
  const estimate = new JSDOM(await readFile(new URL('p5-estimate.html', root), 'utf8')).window.document;
  assert.ok(readJsonLd(estimate).mainEntity.some(item => item.name.includes('실사')));
});

test('FAQ schema is not added to pages without Q&A blocks', () => {
  assert.equal(faqSchema('<html><body><h2>안내</h2><p>본문</p></body></html>'), '');
  const one = '<details class="content-faq"><summary><h3>질문 하나는 어떻게 되나요?</h3></summary><p>답변 텍스트입니다.</p></details>';
  assert.equal(faqSchema(one), '', 'a single question is not enough to describe a FAQ page');
});

test('llms.txt lists the verified company facts and key pages', () => {
  const text = llmsTxt(config);
  assert.match(text, /^# 원내케어 \(샤인크린환경\)/);
  for (const value of ['샤인크린환경이 운영하는', '권경숙', '742-77-00222', '제2022-0003호', 'wonnaecare', '010-8781-3412', '서울특별시 강남구 테헤란로 423']) assert.ok(text.includes(value), value);
  for (const path of ['p5-estimate.html', 'guide/faq.html', 'clinic/dermatology.html', 'clinic/internal-medicine.html', 'area/gangnam.html']) assert.ok(text.includes(`https://www.wonnaecare.co.kr/${path}`), path);
  assert.ok(text.includes('https://www.wonnaecare.co.kr/info/'));
  assert.doesNotMatch(text, /ISO|살균|멸균 서비스/);
});

test('every page offers social card metadata and a WebP image candidate where a hero photo exists', async () => {
  for (const path of publicPages) {
    const doc = new JSDOM(await readFile(new URL(path, root), 'utf8')).window.document;
    assert.ok(doc.querySelector('meta[property="og:image"]'), `${path}: og:image`);
    assert.equal(doc.querySelector('meta[name="twitter:card"]')?.content, 'summary_large_image', `${path}: twitter card`);
    assert.ok(doc.querySelector('meta[property="og:site_name"]')?.content.startsWith('원내케어'), `${path}: site name`);
  }
  const info = new JSDOM(await readFile(new URL('info/index.html', root), 'utf8')).window.document;
  assert.ok(info.querySelector('meta[property="og:image"]'));
  assert.equal(info.querySelector('meta[name="twitter:card"]')?.content, 'summary_large_image');
  const home = await readFile(new URL('index.html', root), 'utf8');
  assert.match(home, /<picture><source type="image\/webp" sizes="100vw" srcset="assets\/clinic-lobby-wonnae-480\.webp 480w/);
  assert.match(home, /src="assets\/clinic-lobby-wonnae\.png"/, 'PNG fallback is kept for older browsers');
  const clinic = await readFile(new URL('clinic/dentistry.html', root), 'utf8');
  assert.match(clinic, /type="image\/webp"/);
  assert.match(clinic, /src="(?:\.\.\/)?assets\/clinic\/dentistry\.png"/);
});

test('organization schema keeps only confirmed local business facts', async () => {
  const doc = new JSDOM(await readFile(new URL('index.html', root), 'utf8')).window.document;
  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  const org = graph.find(item => [item['@type']].flat().includes('Organization'));
  assert.deepEqual(org.sameAs, ['https://blog.naver.com/kingdom2765', 'https://m.place.naver.com/place/1675074247/home', 'https://www.google.com/maps/place/?cid=11439619056612516424']);
  assert.equal(org.geo.latitude, 37.506222);
  assert.equal(org.geo.longitude, 127.05306);
  assert.equal(org.address.addressLocality, '서울특별시 강남구');
  assert.equal(org.hasCredential.identifier, '제2022-0003호');
  assert.equal(org.hasCredential.recognizedBy.name, '강남구청장');
  assert.equal(org.hasCredential.dateCreated, '2025-04-18');
  assert.equal(org.openingHours, undefined, 'unconfirmed opening hours are not invented');
  assert.equal(org.priceRange, undefined);
});

test('duplicate clinic spellings are listed once while other branches stay separate', async () => {
  const document = name => ({ fields: { publicName: { stringValue: name }, category: { stringValue: '피부과' }, address: { stringValue: '서울시 종로구' }, clientGroup: { stringValue: '병원' } } });
  const decoded = decodePublicDocuments([document('오블리브 의원'), document('오블리브의원'), document('오블리브의원 분당점')]);
  assert.equal(decoded.length, 2);
  assert.equal(decoded.filter(client => client.publicName.replace(/\s+/g, '') === '오블리브의원').length, 1);
  assert.ok(decoded.some(client => client.publicName === '오블리브의원 분당점'));
  const clients = JSON.parse(await readFile(new URL('data/public-clients.json', root), 'utf8'));
  const keys = clients.map(client => `${client.publicName.replace(/\s+/g, '').replace(/(?:의원|병원)$/, '')}|${client.address.replace(/\s+/g, '')}`);
  assert.equal(new Set(keys).size, keys.length);
});

test('responsive image candidates resolve from every page depth', async () => {
  const { access } = await import('node:fs/promises');
  const paths = [...publicPages, 'index.html'];
  for (const path of paths) {
    const html = await readFile(new URL(path, root), 'utf8');
    const doc = new JSDOM(html, { url: `https://example.com/shine/${path}` }).window.document;
    for (const source of doc.querySelectorAll('source[srcset]')) {
      for (const candidate of source.getAttribute('srcset').split(',')) {
        const url = new URL(candidate.trim().split(/\s+/)[0], doc.URL);
        const local = url.pathname.slice('/shine/'.length);
        await access(new URL(local, root));
      }
    }
  }
});
