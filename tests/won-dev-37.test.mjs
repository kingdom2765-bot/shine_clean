import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const forbiddenPatterns = [
  /\d+만?[ \t]*원/,
  /사진[ \t]*(?:보고|리포트)/,
  /전·후 사진|전후 사진/,
  /24시간|365일|연중무휴/,
  /보험[ \t]*(?:가입|보장)/,
  /살균/,
  /\bISO\b/,
  /1위|최고|인증/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /생년월일|\d{6}-[1-4]\d{6}/,
  /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
  /15[ \t]*[~∼～–-][ \t]*20/,
  /특정 시간대[를을]? ?(?:투입을 )?(?:무조건 )?(?:보장|약속)하지 않|사전에 보장하지 않|무조건 보장하지 않/,
];

test('WON-DEV-37: clinic/plastic-surgery night unattended security (SECOM/CAPS) consultation section, FAQ, and links', async () => {
  const html = await read('clinic/plastic-surgery.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/clinic/plastic-surgery.html' }).window.document;

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  assert.ok(desc.includes('무인경비(세콤·캡스)'));

  const securitySection = doc.querySelector('#plastic-surgery-night-security');
  assert.ok(securitySection, 'plastic-surgery missing #plastic-surgery-night-security');
  assert.equal(securitySection.querySelectorAll('tbody tr').length, 5);
  for (const term of ['세콤', '캡스', '무인경비', '해제·재설정', '출입카드', '도어락', '직영 팀장', '비상']) {
    assert.ok(securitySection.textContent.includes(term), `security section missing ${term}`);
  }

  const requiredLinks = [
    '../service/hospital-regular-cleaning.html#sunday-holiday-dawn-schedule',
    '../info/gangnam-hospital-night-cleaning-guide/',
    '../p4-change-guide.html#security-return-checklist',
  ];
  for (const href of requiredLinks) {
    assert.ok(securitySection.querySelector(`a[href="${href}"]`), `plastic-surgery missing link ${href}`);
  }

  assert.equal(doc.querySelectorAll('details.content-faq').length, 7);
  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 7);
  assert.ok(
    faqSchema.mainEntity.some(
      q => q.name.includes('세콤·캡스') && q.acceptedAnswer.text.includes('무인경비 해제·재설정'),
    ),
    'plastic-surgery FAQPage missing SECOM/CAPS Q&A',
  );

  const mainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `plastic-surgery forbidden ${pattern}`);
  }
});

test('WON-DEV-37: service/hospital-regular-cleaning Sunday, holiday, and dawn consultation paragraphs and FAQ', async () => {
  const html = await read('service/hospital-regular-cleaning.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/service/hospital-regular-cleaning.html' }).window.document;

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  for (const term of ['야간', '새벽', '일요일', '휴진일']) {
    assert.ok(desc.includes(term), `description missing ${term}`);
  }

  const scheduleBlock = doc.querySelector('#sunday-holiday-dawn-schedule');
  assert.ok(scheduleBlock, 'hospital-regular-cleaning missing #sunday-holiday-dawn-schedule');
  for (const term of ['일요일', '공휴일', '정기 휴진일', '새벽(진료 전)', '바닥 물기 건조와 환기', '명절·장기 휴진', '사전 출입 등록']) {
    assert.ok(scheduleBlock.textContent.includes(term), `schedule block missing ${term}`);
  }

  const requiredLinks = [
    '../area/gangnam.html#weekend-holiday-dawn',
    '../clinic/plastic-surgery.html#plastic-surgery-night-security',
    '../info/gangnam-hospital-night-cleaning-guide/',
    '../info/gangnam-dermatology-holiday-schedule/',
  ];
  for (const href of requiredLinks) {
    assert.ok(scheduleBlock.querySelector(`a[href="${href}"]`), `hospital-regular-cleaning missing link ${href}`);
  }

  assert.equal(doc.querySelectorAll('details.content-faq').length, 4);
  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 4);
  assert.ok(
    faqSchema.mainEntity.some(
      q => q.name.includes('새벽·일요일·휴진일') && q.acceptedAnswer.text.includes('바닥 건조·환기'),
    ),
    'hospital-regular-cleaning FAQPage missing Sunday/holiday/dawn Q&A',
  );

  const mainText = doc.querySelector('main').textContent;
  assert.match(mainText, /작업 허용 시간.*인력 운영 가능 여부.*확인한 뒤 협의/);
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `hospital-regular-cleaning forbidden ${pattern}`);
  }
});
