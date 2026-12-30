import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHATBOT_NAME,
  CHATBOT_NOTICE,
  SAFE_FALLBACK_REPLY,
  FAQ_ITEMS,
  SYSTEM_PROMPT,
  guardReply,
  maskPii,
} from '../functions/lib/chatbot-manual.js';
import { createChatbotService } from '../functions/lib/chatbot-service.js';

function makeDb() {
  const docs = new Map();
  const docRef = (path) => ({
    path,
    async get() {
      return { exists: docs.has(path), data: () => docs.get(path) };
    },
  });
  return {
    docs,
    collection: (col) => ({ doc: (id) => docRef(`${col}/${id}`) }),
    async runTransaction(cb) {
      const writes = [];
      await cb({
        get: async (ref) => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        set: (ref, val) => writes.push([ref.path, val]),
      });
      for (const [p, v] of writes) docs.set(p, v);
    },
  };
}

const ts = (ms) => ({ toMillis: () => ms });

test('1. FAQ 13개 항목이 모두 있고 고정 답변에 금지 표현이 없다', () => {
  assert.equal(CHATBOT_NAME, '원내케어 상담봇');
  assert.ok(CHATBOT_NOTICE.includes('개인정보'));
  assert.equal(FAQ_ITEMS.length, 13);
  assert.deepEqual(FAQ_ITEMS.map((item) => item.id), [
    'contact_direct', 'quality_check', 'hospital_experience', 'restroom_tools', 'switch_vendor',
    'area', 'price', 'night', 'invoice', 'insurance', 'opening', 'clients', 'contact',
  ]);
  assert.ok(SYSTEM_PROMPT.includes('가능 지역이 어디인가요?'));
  assert.ok(SYSTEM_PROMPT.includes('병원과 사무실 총 110곳'));
  assert.ok(SYSTEM_PROMPT.includes('12개월 이상'));
  assert.ok(SYSTEM_PROMPT.includes('4년 이상'));
  assert.ok(SYSTEM_PROMPT.includes('4색 컬러코드 타월'));
  assert.ok(SYSTEM_PROMPT.includes('KIEHL'));
  assert.ok(SYSTEM_PROMPT.includes('서울 전 자치구 25개 구, 경기 31개 시·군'));
  assert.ok(SYSTEM_PROMPT.includes('재도급·하청 없는 직영 운영'));
  assert.ok(SYSTEM_PROMPT.includes('직영 팀장이 즉시 대체 투입'));
  assert.ok(SYSTEM_PROMPT.includes('텍스트 현장 점검표'));
  assert.ok(SYSTEM_PROMPT.includes('실사를 받아도 계약 의무 없음'));
  assert.ok(SYSTEM_PROMPT.includes('월 투입 인시'));
  assert.ok(SYSTEM_PROMPT.includes('1차 인테리어 직후'));
  assert.ok(SYSTEM_PROMPT.includes('2차 장비·가구 세팅 후 마감'));
  assert.ok(SYSTEM_PROMPT.includes('제외 범위'));
  assert.ok(SYSTEM_PROMPT.includes('가입 진행 중'));
  const forbidden = /\d+\s*(만\s*원|원\s*\/\s*평|평당)|(영업배상|배상책임).*?(가입\s*완료|가입되어\s*있)|병원\s*\d+\s*곳|사무실\s*\d+\s*곳|4대\s*보험|재도급\s*0\s*%|작업\s*후\s*사진\s*보고|실제 가입 완료 후 교체 필요/i;
  for (const item of FAQ_ITEMS) {
    assert.ok(item.id && item.question && item.answer && Array.isArray(item.links));
    assert.ok(item.links.length > 0 && item.links.every((link) => link.label && link.href.startsWith('/')));
    assert.doesNotMatch(item.answer, forbidden, `FAQ ${item.id} contains forbidden text`);
  }
  const insurance = FAQ_ITEMS.find((item) => item.id === 'insurance');
  assert.ok(insurance.answer.includes('가입 진행 중'));
  assert.ok(!insurance.answer.includes('가입 완료'));
  const experience = FAQ_ITEMS.find((item) => item.id === 'hospital_experience');
  assert.ok(experience.answer.includes('기기 본체, 렌즈, 조작부에 손대지 않고 주변 바닥과 벽면 위주'));
});

test('2. 정상 질문은 Gemini 응답을 그대로 반환하고 showEstimateCta: true를 포함한다', async () => {
  const db = makeDb();
  const handle = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    fetchImpl: async (url, opts) => {
      assert.match(url, /gemini-2\.5-flash-lite:generateContent$/);
      assert.equal(opts.headers['x-goog-api-key'], 'test-gemini-key');
      assert.ok(!url.includes('test-gemini-key'));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: '서울·경기 지역 병원 정기청소 상담이 가능합니다. 지역, 평수, 주 몇 회를 알려주시면 안내해 드립니다.' }] } }],
        }),
      };
    },
  });
  const res = await handle({ ip: '1.2.3.4', message: '강남 피부과 야간 청소 가능한가요?' });
  assert.equal(res.status, 200);
  assert.equal(res.body.showEstimateCta, true);
  assert.equal(res.body.fallback, false);
  assert.equal(res.body.limited, false);
  assert.match(res.body.reply, /서울·경기/);
});

test('3. 가드레일은 금지 표현이 포함된 응답을 SAFE_FALLBACK_REPLY로 치환한다', () => {
  for (const bad of [
    '평당 1만원입니다.',
    '월 50만원부터 시작합니다.',
    '영업배상책임보험 가입 완료되어 있습니다.',
    '병원 43곳과 사무실 67곳을 관리합니다.',
    '전 직원 4대보험 가입 및 재도급 0%입니다.',
    '당일 방문 가능합니다.',
    '작업 후 사진 보고를 제공합니다.',
    '보호 필름을 제거하고 최소 두 번 닦습니다.',
  ]) {
    assert.equal(guardReply(bad), SAFE_FALLBACK_REPLY, `Should block: ${bad}`);
  }
});

test('4. maskPii는 전화번호 여러 형식과 이메일을 마스킹하고 원문을 남기지 않는다', () => {
  const input = '연락처 010-1234-5678, 01098765432, 02-123-4567, 이메일 director@clinic.co.kr';
  const masked = maskPii(input);
  assert.ok(!masked.includes('010-1234-5678'));
  assert.ok(!masked.includes('01098765432'));
  assert.ok(!masked.includes('02-123-4567'));
  assert.ok(!masked.includes('director@clinic.co.kr'));
  assert.ok(masked.includes('010-****-5678'));
  assert.ok(masked.includes('010-****-5432'));
  assert.ok(masked.includes('02-****-4567'));
  assert.ok(masked.includes('di***@cl***.kr'));
});

test('5. 텔레그램 알림은 마스킹된 질문·답변을 전송하고 전송 실패 시에도 200 응답을 반환한다', async () => {
  const db = makeDb();
  const calls = [];
  const logs = [];
  const handle = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    telegram: { botToken: 'tg-token', chatId: 'tg-chat' },
    logger: { error: (...a) => logs.push(a), info: () => {} },
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '문의 감사합니다. 견적 요청을 이용해 주세요.' }] } }] }),
        };
      }
      throw new Error('telegram network error');
    },
  });
  const res = await handle({ ip: '1.2.3.4', message: '제 번호는 010-5555-6666이고 test@example.com 입니다.' });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  const tgBody = JSON.parse(calls[1].opts.body);
  assert.equal(tgBody.chat_id, 'tg-chat');
  assert.ok(!tgBody.text.includes('010-5555-6666'));
  assert.ok(!tgBody.text.includes('test@example.com'));
  assert.ok(tgBody.text.includes('010-****-6666'));
  assert.ok(tgBody.text.includes('te***@ex***.com'));
  assert.ok(!JSON.stringify(logs).includes('010-5555-6666'));
});

test('6. 입력 검사: 301자 질문은 400을 반환하고 history 10개는 최근 4개만 전달한다', async () => {
  const db = makeDb();
  let capturedBody;
  const handle = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    fetchImpl: async (_, opts) => {
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '안내드립니다.' }] } }] }),
      };
    },
  });

  const tooLong = await handle({ ip: '1.2.3.4', message: '가'.repeat(301) });
  assert.equal(tooLong.status, 400);
  assert.equal(capturedBody, undefined);

  const history = Array.from({ length: 10 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn-${i}`,
  }));
  const ok = await handle({ ip: '1.2.3.4', message: '최근 대화 확인', history });
  assert.equal(ok.status, 200);
  assert.equal(capturedBody.contents.length, 5); // 최근 4턴 + 현재 질문 1건
  assert.equal(capturedBody.contents[0].parts[0].text, 'turn-6');
  assert.equal(capturedBody.contents[4].parts[0].text, '최근 대화 확인');
});

test('7. 요청 제한: 분당 10회, IP당 하루 40회, 전체 하루 500회 초과 시 429를 반환하고 Gemini를 호출하지 않는다', async () => {
  const db = makeDb();
  let geminiCalls = 0;
  let nowMs = 1735531200000;
  const handle = createChatbotService({
    db,
    timestamp: ts,
    now: () => nowMs,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    fetchImpl: async () => {
      geminiCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '응답' }] } }] }),
      };
    },
  });

  // 분당 10회 초과
  for (let i = 0; i < 10; i++) {
    const r = await handle({ ip: '10.0.0.1', message: `질문 ${i}` });
    assert.equal(r.status, 200);
  }
  const minuteLimited = await handle({ ip: '10.0.0.1', message: '11번째 질문' });
  assert.equal(minuteLimited.status, 429);
  assert.equal(minuteLimited.body.limited, true);
  assert.equal(minuteLimited.body.redirect, '/p5-estimate.html');
  assert.equal(geminiCalls, 10);

  // 분을 넘겨 하루 40회까지 채우고 41회째 차단 확인
  for (let batch = 1; batch < 4; batch++) {
    nowMs += 60000;
    for (let i = 0; i < 10; i++) {
      const r = await handle({ ip: '10.0.0.1', message: `배치 ${batch}-${i}` });
      assert.equal(r.status, 200);
    }
  }
  nowMs += 60000;
  const dayLimited = await handle({ ip: '10.0.0.1', message: '41번째 질문' });
  assert.equal(dayLimited.status, 429);
  assert.equal(geminiCalls, 40);

  // 전체 하루 500회 초과 시 다른 IP도 429
  const siteKey = [...db.docs.keys()].find((k) => k.startsWith('analytics_limits/chat_all_'));
  db.docs.set(siteKey, { count: 500, expiresAt: ts(nowMs + 86400000) });
  const siteLimited = await handle({ ip: '10.0.0.99', message: '다른 IP 질문' });
  assert.equal(siteLimited.status, 429);
  assert.equal(geminiCalls, 40);
});

test('8. Gemini 500 오류 및 타임아웃 시 SAFE_FALLBACK_REPLY와 함께 200을 반환한다', async () => {
  const db = makeDb();
  const logs = [];
  const fail500 = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    logger: { error: (...a) => logs.push(a), info: () => {} },
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  const res500 = await fail500({ ip: '1.2.3.4', message: '오류 테스트' });
  assert.equal(res500.status, 200);
  assert.equal(res500.body.fallback, true);
  assert.equal(res500.body.reply, SAFE_FALLBACK_REPLY);

  const timeoutErr = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    logger: { error: (...a) => logs.push(a), info: () => {} },
    fetchImpl: async () => {
      const err = new Error('timed out');
      err.name = 'TimeoutError';
      throw err;
    },
  });
  const resTimeout = await timeoutErr({ ip: '1.2.3.4', message: '타임아웃 테스트' });
  assert.equal(resTimeout.status, 200);
  assert.equal(resTimeout.body.fallback, true);
  assert.equal(resTimeout.body.reply, SAFE_FALLBACK_REPLY);
});

test('9. DB에는 analytics_limits 카운터 문서만 기록되고 질문·답변 원문은 저장되지 않는다', async () => {
  const db = makeDb();
  const secretQuestion = '매우 구체적인 병원 내부 질문 010-1111-2222';
  const secretAnswer = '매우 구체적인 테스트 답변입니다.';
  const handle = createChatbotService({
    db,
    timestamp: ts,
    now: () => 1735531200000,
    hashKey: 'test-hash-key',
    geminiApiKey: 'test-gemini-key',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: secretAnswer }] } }] }),
    }),
  });
  await handle({ ip: '203.0.113.5', message: secretQuestion });
  assert.ok(db.docs.size > 0);
  for (const [key, value] of db.docs.entries()) {
    assert.match(key, /^analytics_limits\/chat_/);
    const serialized = JSON.stringify(value);
    assert.ok(!serialized.includes(secretQuestion));
    assert.ok(!serialized.includes(secretAnswer));
    assert.ok(!serialized.includes('203.0.113.5'));
  }
});
