import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEstimateNotifier, buildEstimateMail, buildCustomerEstimateMail, buildEstimateTelegramText, mailSettings, maskPhone, DEFAULT_RECIPIENT } from '../functions/lib/estimate-notification.js';

const requestId = '11111111-1111-4111-8111-111111111111';
const timestamp = ms => ({ toMillis: () => ms });
const record = { createdAt: timestamp(Date.parse('2026-12-18T00:05:00Z')), clinicName: '서울바른치과', address: '서울 강남구', contactName: '홍길동', phone: '01012345678', clinicType: '안과 / 치과', area: '', frequency: '주 3회', toiletIncluded: true, changeConsultation: true, newOpeningConsultation: true, message: '<script>example</script>\n문의합니다' };
function harness(send = async () => ({ accepted: [DEFAULT_RECIPIENT], rejected: [], messageId: 'test-message' })) {
  const docs = new Map([[`estimate_requests/${requestId}`, { ...record }]]);
  let clock = record.createdAt.toMillis();
  let queue = Promise.resolve();
  let failFinish = false;
  const db = {
    doc: path => ({ path }),
    runTransaction(callback) {
      const result = queue.then(async () => {
        const writes = [];
        await callback({ get: async ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }), set: (ref, value) => writes.push([ref.path, value]) });
        if (failFinish && writes.some(([, value]) => value.status === 'sent')) throw new Error('database unavailable');
        for (const [path, value] of writes) docs.set(path, value);
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  const logs = [], messages = [];
  const notifier = createEstimateNotifier({ db, timestamp, now: () => clock,
    logger: { info: (...args) => logs.push(args), error: (...args) => logs.push(args) },
    sendMail: async message => { messages.push(message); return send(message); },
  });
  const event = { params: { requestId }, data: { exists: true } };
  return { docs, logs, messages, run: () => notifier(event), advance: ms => { clock += ms; }, failFinish: () => { failFinish = true; }, state: () => docs.get(`estimate_notifications/${requestId}`) };
}

test('mail preserves filter prefix, renders KST, masks phone and both consultation flags', () => {
  const mail = buildEstimateMail(requestId, record);
  assert.equal(mail.subject, '[원내케어 신규 견적] 서울바른치과 (서울 강남구)');
  for (const value of [requestId, '09:05:00', '(KST)', '010-****-5678', '업체교체 상담: 희망', '신규개원 상담: 희망', '전용면적: 상담 시 확인', 'https://www.wonnaecare.co.kr/p6-admin.html', record.message]) assert.ok(mail.text.includes(value), value);
  assert.ok(!mail.text.includes(record.phone));
  assert.ok(!buildEstimateMail(requestId, { clinicName: '병원\r\nBcc: bad', address: '\n서울' }).subject.includes('\n'));
  assert.equal(maskPhone('02-123-4567'), '02-****-4567');
  assert.equal(maskPhone(''), '관리자 페이지에서 확인');
});

test('SMTP settings use Gmail recipient and mandatory TLS with finite timeouts', () => {
  assert.equal(DEFAULT_RECIPIENT, 'kingdom2765@gmail.com');
  const config = mailSettings({ host: 'smtp.gmail.com', port: '465', user: 'sender@gmail.com', pass: 'fake-secret', to: DEFAULT_RECIPIENT });
  assert.equal(config.transport.secure, true);
  assert.equal(config.transport.socketTimeout, 30000);
  assert.deepEqual(config.to, [DEFAULT_RECIPIENT]);
  assert.throws(() => mailSettings({ host: 'evil.test', port: 465 }), /INVALID_SMTP_CONFIG/);
  assert.throws(() => mailSettings({ host: 'smtp.gmail.com', port: 465, user: 'sender@gmail.com', pass: 'x', to: 'bad\r\nBcc: other@test.com' }), /INVALID_SMTP_CONFIG/);
});

test('successful delivery records status once; duplicate events and status edits never resend', async () => {
  const app = harness();
  await app.run();
  app.docs.get(`estimate_requests/${requestId}`).status = 'consulting';
  await app.run();
  assert.equal(app.messages.length, 1);
  assert.equal(app.state().status, 'sent');
  assert.equal(app.state().attemptCount, 1);
  assert.ok(app.state().sentAt.toMillis());
  assert.ok(app.state().expiresAt.toMillis());
  assert.ok(!JSON.stringify(app.state()).includes(record.phone));
});

test('overlapping handlers cannot acquire the same active lease', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const app = harness(async () => { await gate; return { accepted: ['admin'], rejected: [] }; });
  const first = app.run();
  while (!app.messages.length) await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(app.run(), /BUSY/);
  release(); await first;
  assert.equal(app.messages.length, 1);
});

test('transient failure retries, preserving the original request and sanitizing logs', async () => {
  let attempts = 0;
  const app = harness(async () => {
    if (++attempts === 1) throw Object.assign(new Error('secret phone 01012345678'), { code: 'ECONNECTION', response: 'sensitive' });
    return { accepted: ['admin'], rejected: [] };
  });
  await assert.rejects(app.run(), /RETRY_ECONNECTION/);
  assert.equal(app.state().status, 'retryable');
  assert.deepEqual(app.docs.get(`estimate_requests/${requestId}`), record);
  await app.run();
  assert.equal(app.state().status, 'sent');
  assert.equal(app.state().attemptCount, 2);
  assert.ok(!JSON.stringify(app.logs).includes(record.phone));
});

test('authentication failures stop; partial recipient acceptance requires manual review', async () => {
  const auth = harness(async () => { throw Object.assign(new Error('bad credentials'), { code: 'EAUTH' }); });
  await auth.run(); await auth.run();
  assert.equal(auth.state().status, 'failed'); assert.equal(auth.messages.length, 1);
  const partial = harness(async () => ({ accepted: ['one'], rejected: ['two'], messageId: 'partial' }));
  await partial.run(); await partial.run();
  assert.equal(partial.state().status, 'needs_review'); assert.equal(partial.messages.length, 1);
});

test('five transient attempts are bounded and terminal failure is logged', async () => {
  const app = harness(async () => { throw Object.assign(new Error('connect'), { code: 'ECONNECTION' }); });
  for (let n = 0; n < 5; n++) await assert.rejects(app.run());
  await app.run();
  assert.equal(app.state().status, 'failed'); assert.equal(app.messages.length, 5);
  assert.ok(app.logs.some(([, fields]) => fields.code === 'RETRY_LIMIT'));
});

test('deleted requests are skipped, and expired leases can recover after interruption', async () => {
  const deleted = harness(); deleted.docs.delete(`estimate_requests/${requestId}`);
  await deleted.run(); assert.equal(deleted.state().status, 'skipped'); assert.equal(deleted.messages.length, 0);
  const app = harness();
  app.docs.set(`estimate_notifications/${requestId}`, { status: 'sending', ownerToken: 'dead', leaseUntil: timestamp(record.createdAt.toMillis() - 1), attemptCount: 1 });
  await app.run(); assert.equal(app.state().status, 'sent'); assert.equal(app.state().attemptCount, 2);
});

test('post-send database failure is observable and does not falsely claim delivery recorded', async () => {
  const app = harness(); app.failFinish();
  await assert.rejects(app.run(), /POST_SEND_STATE_WRITE/);
  assert.equal(app.state().status, 'sending');
  assert.ok(app.logs.some(([name]) => name === 'estimate_notification_state_write_failed'));
});

test('notification trigger is creation-only and rules deny client notification access', async () => {
  const source = await readFile(new URL('../functions/index.js', import.meta.url), 'utf8');
  assert.match(source, /notifyEstimateCreated = onDocumentCreated\(/);
  assert.match(source, /cloudEvent\('notifyEstimateCreated', notifyEstimateCreated\)/);
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/\{document=\*\*\}[^]*allow read, write: if false/);
});

test('customer auto-reply email uses approved subject/body and skips invalid/missing email without blocking admin', async () => {
  const mail = buildCustomerEstimateMail(requestId, { ...record, email: 'director@clinic.co.kr' });
  assert.equal(mail.to, 'director@clinic.co.kr');
  assert.equal(mail.subject, '[원내케어] 무료 견적 요청이 접수되었습니다 (서울바른치과)');
  for (const line of [
    '안녕하세요, 원내케어입니다.',
    '남겨 주신 무료 견적 요청이 정상적으로 접수되었습니다.',
    `- 접수번호: ${requestId}`,
    '- 병원명: 서울바른치과',
    '- 담당자: 홍길동',
    '- 병원 소재지: 서울 강남구',
    '내용을 확인한 뒤 담당자가 빠르게 연락드리겠습니다.',
    '감사합니다. 원내케어 드림.',
    '※ 본 메일은 발신 전용입니다. 회신이 어려우니 추가 문의는 전화(010-8781-3412) 또는 홈페이지로 부탁드립니다.',
  ]) assert.ok(mail.text.includes(line), line);

  const sent = [];
  const logs = [];
  const docs = new Map([[`estimate_requests/${requestId}`, { ...record, email: 'director@clinic.co.kr' }]]);
  const db = {
    doc: path => ({ path }),
    async runTransaction(cb) {
      const writes = [];
      await cb({ get: async ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }), set: (ref, v) => writes.push([ref.path, v]) });
      for (const [p, v] of writes) docs.set(p, v);
    },
  };
  const notifier = createEstimateNotifier({
    db, timestamp, now: () => record.createdAt.toMillis(),
    logger: { info: (...a) => logs.push(a), warn: (...a) => logs.push(a), error: (...a) => logs.push(a) },
    sendMail: async msg => {
      sent.push(msg);
      if (msg.to === 'director@clinic.co.kr') throw Object.assign(new Error('customer bounce'), { code: 'ECUST' });
      return { accepted: [DEFAULT_RECIPIENT], rejected: [], messageId: 'admin-ok' };
    },
  });
  await notifier({ params: { requestId }, data: { exists: true } });
  assert.equal(sent.length, 2);
  assert.equal(docs.get(`estimate_notifications/${requestId}`).status, 'sent');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailStatus, 'failed');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailProvider, 'smtp');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).telegramStatus, 'skipped');
  assert.ok(!JSON.stringify(logs).includes('director@clinic.co.kr'));
  assert.ok(!JSON.stringify(logs).includes(record.phone));
});

test('telegram push sends summary without raw PII in logs and skips safely when unconfigured', async () => {
  const tgText = buildEstimateTelegramText(requestId, { ...record, email: 'director@clinic.co.kr' });
  assert.ok(tgText.includes(requestId));
  assert.ok(tgText.includes('010-****-5678'));
  assert.ok(!tgText.includes(record.phone));
  assert.ok(!tgText.includes('director@clinic.co.kr'));

  const tgCalls = [];
  const docs = new Map([[`estimate_requests/${requestId}`, { ...record, email: 'director@clinic.co.kr' }]]);
  const db = {
    doc: path => ({ path }),
    async runTransaction(cb) {
      const writes = [];
      await cb({ get: async ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }), set: (ref, v) => writes.push([ref.path, v]) });
      for (const [p, v] of writes) docs.set(p, v);
    },
  };
  const notifier = createEstimateNotifier({
    db, timestamp, now: () => record.createdAt.toMillis(),
    logger: { info: () => {}, warn: () => {}, error: () => {} },
    sendMail: async msg => ({ accepted: [msg.to || DEFAULT_RECIPIENT], rejected: [], messageId: 'ok' }),
    getTelegramConfig: () => ({ botToken: 'fake-bot-token', chatId: '123456' }),
    fetchImpl: async (url, opts) => { tgCalls.push({ url, opts }); return { ok: true, status: 200 }; },
  });
  await notifier({ params: { requestId }, data: { exists: true } });
  assert.equal(tgCalls.length, 1);
  assert.equal(tgCalls[0].url, 'https://api.telegram.org/botfake-bot-token/sendMessage');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailStatus, 'sent');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailProvider, 'smtp');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).telegramStatus, 'sent');
});

test('resend sends customer auto-reply when configured and failure never blocks admin or leaks secrets', async () => {
  const calls = [];
  const logs = [];
  const docs = new Map([[`estimate_requests/${requestId}`, { ...record, email: 'director@clinic.co.kr' }]]);
  const db = {
    doc: path => ({ path }),
    async runTransaction(cb) {
      const writes = [];
      await cb({ get: async ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }), set: (ref, v) => writes.push([ref.path, v]) });
      for (const [p, v] of writes) docs.set(p, v);
    },
  };
  const notifier = createEstimateNotifier({
    db, timestamp, now: () => record.createdAt.toMillis(),
    logger: { info: (...a) => logs.push(a), warn: (...a) => logs.push(a), error: (...a) => logs.push(a) },
    sendMail: async msg => ({ accepted: [msg.to || DEFAULT_RECIPIENT], rejected: [], messageId: 'admin-ok' }),
    getResendConfig: () => ({ apiKey: 're_fake_secret_key', from: '원내케어 <noreply@wonnaecare.co.kr>' }),
    fetchImpl: async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200 }; },
  });
  await notifier({ params: { requestId }, data: { exists: true } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer re_fake_secret_key');
  const body = JSON.parse(calls[0].opts.body);
  assert.equal(body.from, '원내케어 <noreply@wonnaecare.co.kr>');
  assert.deepEqual(body.to, ['director@clinic.co.kr']);
  assert.match(body.text, /※ 본 메일은 발신 전용입니다\./);
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailProvider, 'resend');
  assert.equal(docs.get(`estimate_notifications/${requestId}`).customerMailStatus, 'sent');

  // Resend failure must not block admin notification or leak API key/email in logs.
  const failDocs = new Map([[`estimate_requests/${requestId}`, { ...record, email: 'director@clinic.co.kr' }]]);
  const failDb = {
    doc: path => ({ path }),
    async runTransaction(cb) {
      const writes = [];
      await cb({ get: async ref => ({ exists: failDocs.has(ref.path), data: () => failDocs.get(ref.path) }), set: (ref, v) => writes.push([ref.path, v]) });
      for (const [p, v] of writes) failDocs.set(p, v);
    },
  };
  const failNotifier = createEstimateNotifier({
    db: failDb, timestamp, now: () => record.createdAt.toMillis(),
    logger: { info: (...a) => logs.push(a), warn: (...a) => logs.push(a), error: (...a) => logs.push(a) },
    sendMail: async msg => ({ accepted: [msg.to || DEFAULT_RECIPIENT], rejected: [], messageId: 'admin-ok' }),
    getResendConfig: () => ({ apiKey: 're_fake_secret_key', from: '원내케어 <noreply@wonnaecare.co.kr>' }),
    fetchImpl: async () => ({ ok: false, status: 502 }),
  });
  await failNotifier({ params: { requestId }, data: { exists: true } });
  assert.equal(failDocs.get(`estimate_notifications/${requestId}`).status, 'sent');
  assert.equal(failDocs.get(`estimate_notifications/${requestId}`).customerMailProvider, 'resend');
  assert.equal(failDocs.get(`estimate_notifications/${requestId}`).customerMailStatus, 'failed');
  assert.ok(!JSON.stringify(logs).includes('re_fake_secret_key'));
  assert.ok(!JSON.stringify(logs).includes('director@clinic.co.kr'));
});
