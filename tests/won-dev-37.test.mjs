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
  /마약류/,
  /CCTV[ \t]*2인|2인[ \t]*CCTV/i,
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

test('WON-DEV-37: clinic/plastic-surgery night unattended security (SECOM/CAPS) consultation section, exclusion scope, FAQ, and links', async () => {
  const html = await read('clinic/plastic-surgery.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/clinic/plastic-surgery.html' }).window.document;

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  assert.ok(desc.includes('무인경비(세콤, 캡스)'));
  assert.doesNotMatch(desc, /·/, 'plastic-surgery description must not contain middle dots');

  const securitySection = doc.querySelector('#plastic-surgery-night-security');
  assert.ok(securitySection, 'plastic-surgery missing #plastic-surgery-night-security');
  assert.equal(securitySection.querySelectorAll('tbody tr').length, 5);
  for (const term of ['세콤', '캡스', '무인경비', '해제 및 재설정', '출입카드', '도어락', '직영 팀장', '비상']) {
    assert.ok(securitySection.textContent.includes(term), `security section missing ${term}`);
  }
  assert.ok(
    securitySection.textContent.includes(
      '수술실, 회복실, 멸균실 내부 의료기기 및 멸균 구역은 기본 정기청소 범위에서 제외되며, 별도 관리가 필요한 경우 사전 협의로 범위를 정합니다',
    ),
    'security section missing explicit exclusion scope for operating/recovery/sterilization rooms',
  );
  assert.doesNotMatch(securitySection.textContent, /·/, 'plastic-surgery new section must not use middle dots');

  const requiredLinks = [
    '../service/hospital-regular-cleaning.html#sunday-holiday-dawn-schedule',
    '../info/gangnam-hospital-night-cleaning-guide/',
    '../p4-change-guide.html#security-return-checklist',
  ];
  for (const href of requiredLinks) {
    assert.ok(securitySection.querySelector(`a[href="${href}"]`), `plastic-surgery missing link ${href}`);
  }

  const faqs = [...doc.querySelectorAll('details.content-faq')];
  assert.equal(faqs.length, 7);
  const nightFaqText = faqs[faqs.length - 1].textContent;
  assert.doesNotMatch(nightFaqText, /·/, 'plastic-surgery new FAQ must not use middle dots');

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 7);
  assert.ok(
    faqSchema.mainEntity.some(
      q =>
        q.name.includes('세콤, 캡스') &&
        q.acceptedAnswer.text.includes('무인경비 해제 및 재설정') &&
        q.acceptedAnswer.text.includes('수술실, 회복실, 멸균실 내부 의료기기 및 멸균 구역은 기본 정기청소 범위에서 제외'),
    ),
    'plastic-surgery FAQPage missing SECOM/CAPS Q&A with exclusion scope',
  );

  const mainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `plastic-surgery forbidden ${pattern}`);
  }
});

test('WON-DEV-37: service/hospital-regular-cleaning Sunday, holiday, and dawn consultation paragraphs, team leader consultation, and FAQ', async () => {
  const html = await read('service/hospital-regular-cleaning.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/service/hospital-regular-cleaning.html' }).window.document;

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  for (const term of ['야간', '새벽', '일요일', '휴진일']) {
    assert.ok(desc.includes(term), `description missing ${term}`);
  }
  assert.doesNotMatch(desc, /·/, 'hospital-regular-cleaning description must not contain middle dots');

  const scheduleBlock = doc.querySelector('#sunday-holiday-dawn-schedule');
  assert.ok(scheduleBlock, 'hospital-regular-cleaning missing #sunday-holiday-dawn-schedule');
  for (const term of [
    '일요일',
    '공휴일',
    '정기 휴진일',
    '평일 진료 종료 후 야간',
    '월요일 진료 전 새벽',
    '담당 직영 팀장',
    '방문 일정을 협의',
    '바닥 물기 건조와 환기',
    '명절 및 장기 휴진',
    '사전 출입 등록',
  ]) {
    assert.ok(scheduleBlock.textContent.includes(term), `schedule block missing ${term}`);
  }

  const hasCombinedParagraph = [...scheduleBlock.querySelectorAll('p')].some(p => {
    const text = p.textContent;
    return (
      text.includes('일요일') &&
      text.includes('휴진일') &&
      text.includes('평일 진료 종료 후 야간') &&
      text.includes('월요일 진료 전 새벽') &&
      text.includes('담당 직영 팀장') &&
      text.includes('방문 일정을 협의')
    );
  });
  assert.ok(
    hasCombinedParagraph,
    'schedule block must have a single paragraph specifying all three time slots and direct team leader consultation',
  );
  assert.doesNotMatch(scheduleBlock.textContent, /·/, 'hospital-regular-cleaning schedule block must not use middle dots');

  const requiredLinks = [
    '../area/gangnam.html#weekend-holiday-dawn',
    '../clinic/plastic-surgery.html#plastic-surgery-night-security',
    '../info/gangnam-hospital-night-cleaning-guide/',
    '../info/gangnam-dermatology-holiday-schedule/',
  ];
  for (const href of requiredLinks) {
    assert.ok(scheduleBlock.querySelector(`a[href="${href}"]`), `hospital-regular-cleaning missing link ${href}`);
  }

  const faqs = [...doc.querySelectorAll('details.content-faq')];
  assert.equal(faqs.length, 4);
  assert.doesNotMatch(faqs[1].textContent, /·/, 'hospital-regular-cleaning Q2 FAQ must not use middle dots');

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 4);
  assert.ok(
    faqSchema.mainEntity.some(
      q =>
        q.name.includes('월요일 새벽') &&
        q.name.includes('일요일과 휴진일') &&
        q.acceptedAnswer.text.includes('담당 직영 팀장') &&
        q.acceptedAnswer.text.includes('바닥 건조와 환기'),
    ),
    'hospital-regular-cleaning FAQPage missing updated Sunday/holiday/dawn Q&A',
  );

  const mainText = doc.querySelector('main').textContent;
  assert.match(mainText, /작업 허용 시간.*인력 운영 가능 여부.*확인한 뒤 협의/);
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `hospital-regular-cleaning forbidden ${pattern}`);
  }
});
