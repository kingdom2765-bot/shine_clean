import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const forbiddenPatterns = [
  /\d+만?[ \t]*원/,
  /보험[ \t]*(?:가입|보장)/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /사진[ \t]*(?:보고|리포트)/,
  /살균/,
  /생년월일|\d{6}-[1-4]\d{6}/,
];

test('WON-DEV-13 P0-1: wn-073 top two direct-answer paragraphs and 2 body links', async () => {
  const html = await read('info/songpa-dermatology-consultation-signs/index.html');
  const doc = new JSDOM(html).window.document;
  const prose = doc.querySelector('.info-prose');
  const firstP = prose.querySelector('p')?.textContent || '';
  for (const term of ['송파구', '잠실', '문정', '가락', '야간', '직영']) {
    assert.ok(firstP.includes(term), `wn-073 first paragraph missing ${term}`);
  }
  assert.equal(prose.querySelectorAll('a[href]').length, 2);
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(prose.textContent, pattern, `wn-073 forbidden ${pattern}`);
  }
});

test('WON-DEV-13 P0-2: clinic/dermatology.html positive summary & Songpa/Seocho/Gangdong section', async () => {
  const html = await read('clinic/dermatology.html');
  const doc = new JSDOM(html).window.document;
  const heroText = doc.querySelector('.content-hero')?.textContent || '';
  for (const term of ['레이저', '와이핑', '야간', '새벽', '직영', '기기 본체·렌즈·조작부 비접촉, 주변 바닥·벽면 위주']) {
    assert.ok(heroText.includes(term), `dermatology hero missing ${term}`);
  }
  assert.ok(doc.querySelector('#dermatology-boundary-table'));
  assert.equal(doc.querySelectorAll('.content-faq').length, 7);

  const regionalSection = doc.querySelector('#songpa-seocho-gangdong-derma-care');
  assert.ok(regionalSection);
  for (const term of ['송파구', '서초구', '강동구', '잠실', '문정', '가락']) {
    assert.ok(regionalSection.textContent.includes(term), `dermatology regional section missing ${term}`);
  }
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(doc.querySelector('main').textContent, pattern, `dermatology forbidden ${pattern}`);
  }
});

test('WON-DEV-13 P1-1~P1-3: cost.html margin, opening-cleaning desktop CTA, wn-188 date', async () => {
  const styles = await read('styles.css');
  assert.ok(styles.includes('.cost-guide-page .content-hero .content-emphasis+p{margin-top:18px}'));
  assert.ok(styles.includes('.cost-guide-page .content-hero .content-emphasis+p{margin-top:12px}'));

  const ctaCss = await read('cta-bar.css');
  assert.equal(ctaCss.match(/\.opening-cleaning-page\)/g)?.length, 4);
  assert.ok(ctaCss.includes('.obstetrics-page'));
  assert.ok(ctaCss.includes('border-radius:999px'));

  const wn188Html = await read('info/seoul-six-districts-station-hospital-cleaning-switch-checklist/index.html');
  assert.ok(wn188Html.includes('병원과 사무실 총 110곳(2026-12-23 기준)'));
  assert.doesNotMatch(wn188Html, /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/);
});
