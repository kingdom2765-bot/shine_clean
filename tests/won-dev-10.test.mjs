import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { publicPages, organizationProfile, siteBase } from '../scripts/seo.mjs';
import { llmsTxt } from '../scripts/llms-txt.mjs';
import { infoOutputs } from '../scripts/info-build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = rel => readFile(new URL(`../${rel}`, import.meta.url), 'utf8');

test('WON-DEV-10: official businessReport appears in footer, p2, wn-177, JSON-LD, and llms.txt without personal data', async () => {
  await build();
  const config = JSON.parse(await read('site.config.json'));
  const phrase = '건물위생관리업(위생관리용역업) 영업신고 완료 (강남구청 제2022-0003호)';

  for (const path of [...publicPages, 'guide/index.html']) {
    const html = await read(path);
    const doc = new JSDOM(html).window.document;
    const footerText = doc.querySelector('footer').textContent;
    assert.equal(footerText.split(phrase).length - 1, 1, path);
    assert.doesNotMatch(html, /생년월일|\d{6}-[1-4]\d{6}/, path);
  }

  const p2Doc = new JSDOM(await read('p2-why-specialist.html')).window.document;
  assert.ok(p2Doc.body.textContent.includes(phrase));
  assert.equal(p2Doc.querySelectorAll('.direct-operation-faq').length, 3);
  const p2Faq = [...p2Doc.querySelectorAll('script[type="application/ld+json"]')].map(n => JSON.parse(n.textContent)).find(d => d['@type'] === 'FAQPage');
  assert.equal(p2Faq.mainEntity.length, 3);

  const info = await infoOutputs(root, config);
  const wn177 = info.outputs.find(o => o.path === 'info/hospital-cleaning-direct-vs-franchise/index.html');
  assert.ok(wn177 && wn177.html.includes('제2022-0003호'));

  const org = organizationProfile(config, siteBase(config.siteUrl));
  assert.equal(org.hasCredential.identifier, '제2022-0003호');
  assert.equal(org.hasCredential.recognizedBy.name, '강남구청장');
  assert.equal(org.hasCredential.dateCreated, '2025-04-18');

  const llms = llmsTxt(config);
  assert.ok(llms.includes('제2022-0003호'));
  assert.ok(llms.includes('clinic/internal-medicine.html'));
  assert.ok(llms.includes('wonnaecare'));
});

test('WON-DEV-10: P1 follow-ups (desktop pill, internal-medicine alt, info night phrases) are resolved', async () => {
  const ctaCss = await read('cta-bar.css');
  assert.ok(ctaCss.includes('border-radius:999px'));
  assert.ok(ctaCss.includes('.obstetrics-page'));

  const internalDoc = new JSDOM(await read('clinic/internal-medicine.html')).window.document;
  const heroImg = internalDoc.querySelector('.content-hero-image img[src*="area-3.jpg"]');
  assert.equal(heroImg.getAttribute('alt'), '밝은 조명으로 정돈된 병원 복도와 엘리베이터 출입구 예시');

  const config = JSON.parse(await read('site.config.json'));
  const info = await infoOutputs(root, config);
  const nightRegex = /특정 시간대[를을]? ?(?:투입을 )?(?:무조건 )?(?:보장|약속)하지 않|사전에 보장하지 않|무조건 보장하지 않|심야 시간대 서비스를 보장하지/;
  for (const page of info.outputs) {
    assert.doesNotMatch(page.html, nightRegex, page.path);
  }
});

test('WON-DEV-10: public client count is unified as total 110 without split hospital/office counts', async () => {
  const clients = JSON.parse(await read('data/public-clients.json'));
  assert.equal(clients.length, 110);
  const expectedPhrase = `병원과 사무실 총 ${clients.length}곳`;
  const splitRegex = /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/;

  for (const path of [...publicPages, 'guide/index.html']) {
    const doc = new JSDOM(await read(path)).window.document;
    assert.doesNotMatch(doc.body.textContent, splitRegex, path);
  }

  for (const path of ['index.html', 'area/gangnam.html', 'area/seocho.html', 'area/songpa.html', 'area/gangseo.html', 'area/yeongdeungpo.html', 'area/mapo.html', 'area/nowon.html', 'area/eunpyeong.html', 'area/gwanak.html', 'p2-why-specialist.html', 'p4-change-guide.html', 'p5-estimate.html']) {
    const doc = new JSDOM(await read(path)).window.document;
    assert.ok(doc.body.textContent.includes(expectedPhrase), path);
  }

  const p5 = await read('p5-estimate.html');
  assert.equal(p5.includes('그 중 병원'), false);

  for (const dir of ['pages', 'components']) {
    const files = (await readdir(new URL(`../${dir}/`, import.meta.url), { recursive: true })).filter(f => f.endsWith('.html'));
    for (const file of files) {
      const content = await read(`${dir}/${file.replaceAll('\\', '/')}`);
      assert.doesNotMatch(content, /\{\{(?:hospitalClientCount|officeClientCount)\}\}/, `${dir}/${file}`);
    }
  }
});
