import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { lawOutputs } from '../scripts/law-build.mjs';
import { infoOutputs } from '../scripts/info-build.mjs';
import { publicPages } from '../scripts/seo.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = rel => readFile(new URL(`../${rel}`, import.meta.url), 'utf8');

test('WON-DEV-08: all 29 law pages expose commercial CTA and tel link inside main', async () => {
  const config = JSON.parse(await read('site.config.json'));
  const { outputs } = await lawOutputs(root, config);
  assert.equal(outputs.length, 29);
  for (const page of outputs) {
    const doc = new JSDOM(page.html).window.document;
    const main = doc.querySelector('main');
    const aside = main.querySelector('.law-commercial');
    assert.ok(aside, page.path);
    assert.equal(aside.querySelectorAll('h2').length, 1, page.path);
    const hrefs = [...main.querySelectorAll('a[href]')].map(a => a.getAttribute('href'));
    const commercial = new Set(hrefs.filter(h => /^\/(?:area|clinic|service)\/|^\/guide\/cost\.html$|^\/p[45]-|^tel:01087813412$/.test(h)));
    assert.ok(commercial.size >= 6, `${page.path}: ${commercial.size}`);
    assert.ok(hrefs.includes('tel:01087813412'), `${page.path}: tel`);
  }
  const ic = outputs.find(o => o.path.includes('infection-control/environmental-surface-cleaning-disinfection-rules'));
  assert.ok(ic.html.includes('/clinic/dentistry.html'));
});

test('WON-DEV-08: no literal #### in built HTML and gangnam lead has no strong-wrapped fragment', async () => {
  await build();
  const config = JSON.parse(await read('site.config.json'));
  const law = await lawOutputs(root, config);
  const info = await infoOutputs(root, config);
  const targets = [...publicPages, ...law.outputs.map(o => o.path), ...info.outputs.map(o => o.path)];
  for (const path of targets) {
    const html = await read(path);
    const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<code[\s\S]*?<\/code>/gi, '');
    assert.equal(stripped.includes('####'), false, path);
  }
  const gangnam = await read('area/gangnam.html');
  assert.equal(gangnam.includes('협의된 범위를 정해 관리'), false);
});

test('WON-DEV-08: seocho, dermatology, JSON-LD, guide canonical, header phone, night sections, and p4 checklists', async () => {
  const seochoDoc = new JSDOM(await read('area/seocho.html')).window.document;
  assert.ok(seochoDoc.title.includes('서초구 병원청소 업체'));
  assert.ok(seochoDoc.querySelector('meta[name=description]').content.includes('서초구 병원청소 업체'));
  assert.ok(seochoDoc.querySelector('h1').textContent.includes('서초구 병원청소 업체'));
  assert.equal(seochoDoc.querySelector('h1').textContent.includes('잠원원내케어'), false);
  assert.equal(seochoDoc.querySelectorAll('#seocho-admin-facts tbody tr').length, 6);

  const dermaDoc = new JSDOM(await read('clinic/dermatology.html')).window.document;
  assert.doesNotMatch(dermaDoc.title, /강남/);
  assert.doesNotMatch(dermaDoc.querySelector('h1').textContent, /강남/);
  assert.ok(dermaDoc.title.includes('피부과 병원청소 업체'));

  for (const area of ['gangnam', 'seocho', 'songpa', 'gangdong', 'gangseo', 'yeongdeungpo', 'mapo', 'nowon', 'eunpyeong', 'gwanak']) {
    const doc = new JSDOM(await read(`area/${area}.html`)).window.document;
    const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    const svc = graph.find(item => item['@type'] === 'Service');
    assert.ok(svc.name.includes('업체'), area);
    assert.ok(doc.querySelector('#night-and-after-hours'), area);
  }
  assert.ok(dermaDoc.querySelector('#night-and-after-hours'));

  const costDoc = new JSDOM(await read('guide/cost.html')).window.document;
  const costGraph = JSON.parse(costDoc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  assert.ok(costGraph.some(item => item['@type'] === 'Service' && item.name.includes('병원청소 비용')));

  const guideDoc = new JSDOM(await read('guide/index.html')).window.document;
  assert.equal(guideDoc.querySelector('link[rel=canonical]').href, 'https://www.wonnaecare.co.kr/guide/');

  await access(new URL('../cta-bar.css', import.meta.url));
  const header = await read('components/header.html');
  assert.ok(header.includes('class="header-phone"') && header.includes('tel:01087813412'));
  const footer = await read('components/footer.html');
  assert.ok(footer.includes('010-8781-3412'));

  const p4Doc = new JSDOM(await read('p4-change-guide.html')).window.document;
  assert.equal(p4Doc.querySelectorAll('#handover-timeline tbody tr').length, 8);
  assert.ok(p4Doc.querySelectorAll('#security-return-checklist li').length >= 8);

  const ctaCss = await read('cta-bar.css');
  assert.ok(ctaCss.includes('.obstetrics-page'));
  for (const path of ['info/index.html', 'info/gangnam-hospital-regular-cleaning-vendor-checklist/index.html', 'p6-admin.html', 'p7-clients.html', 'p8-analytics.html', 'p9-field.html']) {
    assert.ok((await read(path)).includes('cta-bar.css'), path);
  }
  for (const path of ['area/gangnam.html', 'area/seocho.html', 'area/gangdong.html', 'clinic/plastic-surgery.html', 'service/hospital-regular-cleaning.html', 'guide/faq.html', 'info/gangnam-hospital-night-cleaning-guide/index.html', 'info/yeoksam-teheran-office-hospital-cleaning/index.html']) {
    assert.doesNotMatch(await read(path), /특정 시간대[를을]? ?(?:투입을 )?(?:무조건 )?(?:보장|약속)하지 않|사전에 보장하지 않|무조건 보장하지 않|심야 시간대 서비스를 보장하지/, path);
  }
  const internalDoc = new JSDOM(await read('clinic/internal-medicine.html')).window.document;
  assert.ok(internalDoc.querySelector('h1').textContent.includes('내과 병원청소 업체'));
  assert.ok((await read('components/header.html')).includes('./clinic/internal-medicine.html'));
  const gangnamDoc = new JSDOM(await read('area/gangnam.html')).window.document;
  assert.ok(gangnamDoc.querySelector('#weekend-and-holiday'));
});
