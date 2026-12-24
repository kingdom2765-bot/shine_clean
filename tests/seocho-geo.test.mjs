import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { publicPages } from '../scripts/seo.mjs';

const root = new URL('../', import.meta.url);
const base = 'https://www.wonnaecare.co.kr/';
const documentFor = async path => new JSDOM(await readFile(new URL(path, root), 'utf8')).window.document;
const graphOf = doc => JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];

test('Seocho metadata and short answer align with all five localities without inventing a local office or travel time', async () => {
  const doc = await documentFor('area/seocho.html');
  const lead = doc.querySelector('.area-hero .content-lead').textContent.trim();
  assert.ok(lead.length >= 40 && lead.length <= 60, `first answer: ${lead.length} chars`);
  const title = doc.title;
  for (const copy of [title, doc.querySelector('h1').textContent, doc.querySelector('meta[name=description]').content]) {
    for (const word of ['서초', '반포', '방배', '양재', '잠원', '원내케어(샤인크린환경)']) assert.ok(copy.includes(word), word);
  }
  assert.equal(doc.querySelector('meta[property="og:title"]').content, title);
  assert.equal(doc.querySelector('meta[name="twitter:title"]').content, title);
  assert.equal(doc.querySelector('link[rel=canonical]').href, base + 'area/seocho.html');
  assert.match(doc.body.textContent, /삼성동 거점 · 서초구 직영팀 방문 운영/);
  assert.doesNotMatch(doc.querySelector('main').textContent, /15\s*[~∼～–-]\s*20|서초구\s*(?:지점|본사|사무소)/);
  const graph = graphOf(doc);
  assert.match(graph[0].address.streetAddress, /강남구 테헤란로 423/);
  assert.deepEqual(graph.find(item => item['@type'] === 'Service').areaServed, [{ '@type': 'AdministrativeArea', name: '서울특별시 서초구' }]);
});

test('Seocho building and specialty tables offer actionable scope, access and contract criteria', async () => {
  const doc = await documentFor('area/seocho.html');
  const buildings = doc.querySelector('#building-standards');
  assert.equal(buildings.querySelectorAll('tbody tr').length, 3);
  assert.equal(buildings.querySelectorAll('thead th').length, 4);
  for (const word of ['법조타운', '반포·잠원', '방배·양재', '출입카드', '주차', '공용부', '계약']) assert.ok(buildings.textContent.includes(word), word);
  const clinics = doc.querySelector('#clinic-standards');
  assert.equal(clinics.querySelectorAll('tbody tr').length, 5);
  for (const word of ['내과', '치과', '한의원', '산부인과', '피부과']) assert.ok(clinics.textContent.includes(word), word);
  for (const section of [buildings, clinics]) assert.ok(section.querySelector('.content-table[role=region][tabindex="0"]'));
  for (const path of ['clinic/dentistry.html', 'p5-estimate.html', 'p3-our-work.html']) assert.ok(doc.querySelector(`main a[href^="../${path}"]`), path);
});

test('confirmed operational standards and genuine case photos are available without invented before/after assets', async () => {
  for (const path of ['index.html', 'p2-why-specialist.html', 'area/gangnam.html', 'area/seocho.html']) {
    const doc = await documentFor(path);
    const section = doc.querySelector('.verified-operation');
    assert.ok(section, path);
    for (const word of ['직영 팀장', '즉시 대체 투입', '키엘(KIEHL)', '구역별']) assert.ok(section.textContent.includes(word), `${path}: ${word}`);
    assert.doesNotMatch(section.textContent, /보험|98\.4|984%|인체에 무해|감염 예방/);
  }
  const cases = JSON.parse(await readFile(new URL('data/work-cases.json', root), 'utf8'));
  for (const region of ['seocho', 'gangnam']) {
    const doc = await documentFor(`area/${region}.html`);
    const section = doc.querySelector('#field-records');
    const image = section.querySelector('img');
    const asset = image.getAttribute('src').replace(/^\.\.\//, '');
    assert.ok(cases.some(item => item.image === asset), asset);
    await access(new URL(asset, root));
    assert.match(section.textContent, /실제 현장/);
  }
  assert.equal((await documentFor('p3-our-work.html')).querySelectorAll('.work-case-grid .work-case').length, 6);
  assert.ok((await documentFor('p3-our-work.html')).querySelector('#case-pagination a[href*="p3-work-cases-page-2"]'));
});

test('brand identity is shared across public pages and contextual Seocho links resolve to real sections', async () => {
  for (const path of [...publicPages, 'guide/index.html']) {
    const doc = await documentFor(path);
    const org = graphOf(doc).find(item => [item['@type']].flat().includes('Organization'));
    assert.equal(org.name, '원내케어', path);
    assert.equal(org.legalName, '샤인크린환경', path);
    assert.deepEqual(org.alternateName, ['원내케어(샤인크린환경)', 'wonnaecare'], path);
    assert.equal(org['@id'], base + '#organization', path);
    assert.equal(doc.querySelector('meta[property="og:site_name"]').content, '원내케어', path);
    if (path === 'index.html') {
      const website = graphOf(doc).find(item => item['@type'] === 'WebSite');
      assert.equal(website.name, '원내케어');
      assert.deepEqual(website.alternateName, ['샤인크린환경', '원내케어(샤인크린환경)', 'wonnaecare']);
    }
    assert.match(doc.querySelector('header').textContent, /운영: 샤인크린환경/);
    assert.match(doc.querySelector('footer').textContent, /운영: 샤인크린환경/);
  }
  const seocho = await documentFor('area/seocho.html');
  const manuscripts = ['032', '041', '052', '086', '093', '122', '135', '166', '006', '015', '022', '040', '156'];
  for (const id of manuscripts) {
    const source = await readFile(new URL(`content/info/wn-${id}.md`, root), 'utf8');
    const slug = source.match(/^slug: (.+)$/m)[1].trim();
    const doc = await documentFor(`info/${slug}/index.html`);
    const link = doc.querySelector('.info-prose a[href*="area/seocho.html#"]');
    assert.ok(link, slug);
    const anchor = link.getAttribute('href').split('#')[1];
    assert.ok(seocho.getElementById(anchor), `${slug}: ${anchor}`);
    assert.equal(graphOf(doc).find(item => item['@type'] === 'Article').publisher['@id'], base + '#organization');
  }
  assert.ok((await documentFor('clinic/dentistry.html')).querySelector('#seocho-dental-care a[href="../area/seocho.html"]'));
});
