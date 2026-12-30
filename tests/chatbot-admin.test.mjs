import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
import * as model from '../functions/lib/analytics-model.js';
import * as service from '../functions/lib/service.js';
import * as notification from '../functions/lib/estimate-notification.js';
import * as chatbotService from '../functions/lib/chatbot-service.js';
import * as chatbotManual from '../functions/lib/chatbot-manual.js';
import { JSDOM } from 'jsdom';

const owner = 'cOLPnjEzpgXYKdowCJcsKIf4xP73';
const origin = 'https://www.wonnaecare.co.kr';

function fakeDb() {
  const docs = new Map();
  const snapshot = ref => ({ id: ref.id, ref, exists: docs.has(ref.path), data: () => docs.get(ref.path) });
  const save = (ref, value, options) => {
    const old = docs.get(ref.path) || {}, next = options?.merge ? { ...old } : {};
    for (const [key, item] of Object.entries(value)) next[key] = item?.increment ? (old[key] || 0) + item.increment : item;
    docs.set(ref.path, next);
  };
  const doc = path => ({
    path,
    id: path.split('/').at(-1),
    get: async () => snapshot(doc(path)),
    set: async (value, options) => save(doc(path), value, options),
    delete: async () => docs.delete(path),
  });
  const query = (name, checks = [], order = null, dir = 'asc', maximum = Infinity, after = null) => ({
    doc: id => doc(`${name}/${id}`),
    where: (field, op, value) => query(name, [...checks, [field, op, value]], order, dir, maximum, after),
    orderBy: (field, direction = 'asc') => query(name, checks, field, direction, maximum, after),
    limit: n => query(name, checks, order, dir, n, after),
    startAfter: cursor => query(name, checks, order, dir, maximum, cursor),
    get: async () => {
      const comparable = value => (value?.toMillis ? value.toMillis() : value);
      let entries = [...docs]
        .filter(([path]) => path.startsWith(`${name}/`) && path.split('/').length === 2)
        .map(([path]) => snapshot(doc(path)));
      entries = entries.filter(s => checks.every(([f, op, value]) => {
        const a = comparable(s.data()[f]), b = comparable(value);
        return op === '>=' ? a >= b : op === '<=' ? a <= b : a === b;
      }));
      entries.sort((a, b) => {
        const av = order ? comparable(a.data()[order]) : a.id;
        const bv = order ? comparable(b.data()[order]) : b.id;
        let cmp = typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''));
        if (dir === 'desc') cmp = -cmp;
        return cmp || a.id.localeCompare(b.id);
      });
      if (after) entries = entries.slice(entries.findIndex(d => d.id === after.id) + 1);
      entries = entries.slice(0, maximum);
      return { docs: entries, size: entries.length, empty: entries.length === 0 };
    },
  });
  return {
    docs,
    doc,
    collection: name => query(name),
    runTransaction: async cb => {
      const writes = [];
      await cb({
        get: async ref => snapshot(ref),
        set: (ref, value, options) => writes.push(() => save(ref, value, options)),
        delete: ref => writes.push(() => docs.delete(ref.path)),
      });
      writes.forEach(w => w());
    },
    batch: () => {
      const writes = [];
      return {
        set(ref, value) { writes.push(() => save(ref, value)); },
        delete(ref) { writes.push(() => docs.delete(ref.path)); },
        async commit() { writes.forEach(w => w()); },
      };
    },
  };
}

async function harness() {
  const db = fakeDb();
  const context = vm.createContext({ console, Date, Buffer, Math });
  const mock = async values => {
    const m = new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
    await m.link(() => {});
    await m.evaluate();
    return m;
  };
  const modules = new Map();
  modules.set('@google-cloud/functions-framework', await mock({ cloudEvent: () => {} }));
  modules.set('firebase-admin/app', await mock({ initializeApp() {} }));
  modules.set('firebase-admin/auth', await mock({
    getAuth: () => ({
      verifyIdToken: async token => {
        if (token !== 'owner' && token !== 'other') throw new Error('bad token');
        return { uid: token === 'owner' ? owner : 'other', email: 'kingdom2765@naver.com', email_verified: true, admin: true };
      },
    }),
  }));
  modules.set('firebase-admin/firestore', await mock({
    getFirestore: () => db,
    Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) },
    FieldValue: { increment: increment => ({ increment }) },
  }));
  modules.set('firebase-functions/v2/https', await mock({ onRequest: (_, handler) => handler }));
  modules.set('firebase-functions/v2/firestore', await mock({ onDocumentWritten: (_, handler) => handler, onDocumentCreated: (_, handler) => handler }));
  modules.set('nodemailer', await mock({ default: { createTransport: () => ({ sendMail: async () => ({}), close() {} }) } }));
  modules.set('./lib/estimate-notification.js', await mock(notification));
  modules.set('./lib/chatbot-service.js', await mock(chatbotService));
  modules.set('./lib/chatbot-manual.js', await mock(chatbotManual));
  modules.set('firebase-functions/v2/scheduler', await mock({ onSchedule: (_, handler) => handler }));
  modules.set('firebase-functions/params', await mock({
    defineSecret: () => ({ value: () => 'test-secret' }),
    defineString: (_, options) => ({ value: () => options.default }),
  }));
  modules.set('node:crypto', await mock(crypto));
  modules.set('./lib/service.js', await mock(service));
  modules.set('./lib/analytics-model.js', await mock(model));

  const code = new vm.SourceTextModule(await readFile(new URL('../functions/index.js', import.meta.url), 'utf8'), { context });
  await code.link(name => modules.get(name));
  await code.evaluate();

  async function request(path, input = {}, token = 'owner') {
    const headers = { origin, ...(token ? { authorization: `Bearer ${token}` } : {}) };
    const req = { method: 'POST', path, body: input, rawBody: Buffer.from(JSON.stringify(input)), ip: '127.0.0.1', headers };
    const result = { status: 200, headers: {} };
    const res = {
      set(k, v) { result.headers[k] = v; return res; },
      status(n) { result.status = n; return res; },
      json(value) { result.body = value; return res; },
      send(value) { result.body = value; return res; },
    };
    await code.namespace.analyticsApi(req, res);
    return result;
  }
  return { db, request };
}

test('WON-DEV-30 (1): /chatbot/logs 인증 실패(401/403) 및 소유자 통과', async () => {
  const app = await harness();
  const unauth = await app.request('/chatbot/logs', {}, null);
  assert.equal(unauth.status, 401);
  const foreign = await app.request('/chatbot/logs', {}, 'other');
  assert.equal(foreign.status, 403);
  const ok = await app.request('/chatbot/logs', {}, 'owner');
  assert.equal(ok.status, 200);
});

test('WON-DEV-30 (2): /chatbot/logs는 최신순 질문 기록과 모범 답변 규칙을 정해진 필드만 반환한다', async () => {
  const app = await harness();
  app.db.docs.set('chatbot_logs/log1', {
    question: '오래된 질문',
    answer: '오래된 답변',
    fallback: false,
    createdAt: { toMillis: () => 1000 },
    secretField: 'hidden',
  });
  app.db.docs.set('chatbot_logs/log2', {
    question: '최신 질문',
    answer: '최신 답변',
    fallback: true,
    createdAt: { toMillis: () => 2000 },
  });
  app.db.docs.set('chatbot_rules/rule1', {
    questionPattern: '규칙 질문',
    answer: '규칙 답변',
    active: true,
    updatedAt: 3000,
    updatedBy: owner,
  });

  const res = await app.request('/chatbot/logs', {});
  assert.equal(res.status, 200);
  assert.equal(res.body.logs.length, 2);
  assert.equal(res.body.logs[0].id, 'log2');
  assert.deepEqual(Object.keys(res.body.logs[0]).sort(), ['answer', 'createdAt', 'fallback', 'id', 'question']);
  assert.equal(res.body.rules.length, 1);
  assert.deepEqual(Object.keys(res.body.rules[0]).sort(), ['active', 'answer', 'id', 'questionPattern', 'updatedAt']);
});

test('WON-DEV-30 (3): /chatbot/rules는 새 규칙 저장 및 같은 id 수정을 처리한다', async () => {
  const app = await harness();
  const created = await app.request('/chatbot/rules', { questionPattern: '주차 되나요?', answer: '건물 내 주차 여부는 실사 시 확인합니다.' });
  assert.equal(created.status, 200);
  assert.equal(created.body.saved, true);
  const id = created.body.id;
  assert.ok(id);

  const savedDoc = app.db.docs.get(`chatbot_rules/${id}`);
  assert.equal(savedDoc.active, true);
  assert.equal(savedDoc.questionPattern, '주차 되나요?');
  assert.equal(savedDoc.updatedBy, owner);
  assert.equal(typeof savedDoc.updatedAt, 'number');

  const updated = await app.request('/chatbot/rules', { id, questionPattern: '주차 가능한가요?', answer: '방문 실사 시 확인해 안내드립니다.' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.id, id);
  const ruleDocs = [...app.db.docs.keys()].filter(k => k.startsWith('chatbot_rules/'));
  assert.equal(ruleDocs.length, 1);
  assert.equal(app.db.docs.get(`chatbot_rules/${id}`).questionPattern, '주차 가능한가요?');
});

test('WON-DEV-30 (4): /chatbot/rules 유효성 검사 실패 시 400과 error를 반환한다', async () => {
  const app = await harness();
  const emptyQ = await app.request('/chatbot/rules', { questionPattern: '   ', answer: '답변' });
  assert.equal(emptyQ.status, 400);
  assert.ok(emptyQ.body.error);

  const longA = await app.request('/chatbot/rules', { questionPattern: '질문', answer: '가'.repeat(401) });
  assert.equal(longA.status, 400);
  assert.ok(longA.body.error);

  const badId = await app.request('/chatbot/rules', { id: '../x', questionPattern: '질문', answer: '답변' });
  assert.equal(badId.status, 400);
  assert.ok(badId.body.error);
});

test('WON-DEV-30 (5): /chatbot/rules/delete는 규칙 문서를 삭제한다', async () => {
  const app = await harness();
  app.db.docs.set('chatbot_rules/r1', { questionPattern: 'q', answer: 'a', active: true });
  const del = await app.request('/chatbot/rules/delete', { id: 'r1' });
  assert.equal(del.status, 200);
  assert.equal(del.body.deleted, true);
  assert.equal(app.db.docs.has('chatbot_rules/r1'), false);
});

test('WON-DEV-30 (6): firestore.rules에 chatbot_logs·chatbot_rules allow가 없고 기본 차단 규칙이 유지된다', async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.ok(!rules.includes('chatbot_logs'));
  assert.ok(!rules.includes('chatbot_rules'));
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('WON-DEV-30 (7): p8-analytics.html에 상담봇 패널 id가 있고 관리자 메뉴 4개 순서는 유지된다', async () => {
  const html = await readFile(new URL('../pages/p8-analytics.html', import.meta.url), 'utf8');
  for (const id of ['chatbot-admin', 'chatbot-admin-logs', 'chatbot-admin-rules', 'chatbot-admin-status']) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id}`);
  }
  const nav = await readFile(new URL('../components/admin-nav.html', import.meta.url), 'utf8');
  const labels = [...nav.matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map(m => m[1].trim());
  assert.deepEqual(labels, ['견적 요청 관리', '실제 거래처 관리', '방문·광고 분석', '현장 기록']);
});

test('WON-DEV-30 (8): analytics-admin.js가 상담봇 관리 API를 호출하고 innerHTML을 사용하지 않는다', async () => {
  const src = await readFile(new URL('../analytics-admin.js', import.meta.url), 'utf8');
  assert.ok(src.includes('/chatbot/logs'));
  assert.ok(src.includes('/chatbot/rules'));
  assert.ok(src.includes('/chatbot/rules/delete'));
  assert.ok(src.includes('모범 답변 저장'));
  assert.ok(!src.includes('innerHTML'));
});

test('상담봇 관리 접기 (9): #chatbot-admin 본문은 기본 닫힌 details.chatbot-admin-collapse 안에 있고 기존 id와 새로고침 버튼을 유지한다', async () => {
  const html = await readFile(new URL('../pages/p8-analytics.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  const section = doc.querySelector('#chatbot-admin');
  assert.ok(section, 'Missing #chatbot-admin');
  const details = section.querySelector('details.chatbot-admin-collapse');
  assert.ok(details, 'Missing details.chatbot-admin-collapse');
  assert.equal(details.hasAttribute('open'), false, 'details must be collapsed by default');
  assert.equal(details.open, false);
  const summary = details.querySelector(':scope > summary');
  assert.ok(summary, 'Missing summary');
  assert.match(summary.textContent, /상담봇 질문 기록 · 모범 답변 관리/);
  for (const id of ['chatbot-admin-title', 'chatbot-admin-refresh', 'chatbot-admin-status', 'chatbot-admin-logs', 'chatbot-admin-empty', 'chatbot-admin-rules', 'chatbot-admin-rules-empty']) {
    assert.ok(details.querySelector(`#${id}`), `#${id} must stay inside the details body`);
  }
  assert.equal(section.querySelector(':scope > :not(details)'), null, 'The section should only hold the details element');
  assert.equal(section.getAttribute('aria-labelledby'), 'chatbot-admin-title');
  const css = await readFile(new URL('../analytics.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.chatbot-admin-collapse>summary'));
  dom.window.close();
});

test('질문 기록 삭제 (10): POST /chatbot/logs/delete는 인증 실패(401)·다른 계정(403)을 막고 기록을 보존한다', async () => {
  const app = await harness();
  app.db.docs.set('chatbot_logs/log1', { question: 'q', answer: 'a' });
  const unauth = await app.request('/chatbot/logs/delete', { id: 'log1' }, null);
  assert.equal(unauth.status, 401);
  assert.equal(app.db.docs.has('chatbot_logs/log1'), true);
  const foreign = await app.request('/chatbot/logs/delete', { id: 'log1' }, 'other');
  assert.equal(foreign.status, 403);
  assert.equal(app.db.docs.has('chatbot_logs/log1'), true);
});

test('질문 기록 삭제 (11): POST /chatbot/logs/delete는 잘못된 id를 400으로 거절한다', async () => {
  const app = await harness();
  app.db.docs.set('chatbot_logs/log1', { question: 'q', answer: 'a' });
  for (const id of [undefined, '', '   ', '../x', 'a/b', 'log.1', 'a'.repeat(65), 123, null]) {
    const res = await app.request('/chatbot/logs/delete', { id });
    assert.equal(res.status, 400, `id=${String(id)}`);
    assert.ok(res.body.error);
  }
  assert.equal(app.db.docs.has('chatbot_logs/log1'), true);
});

test('질문 기록 삭제 (12): POST /chatbot/logs/delete는 지정한 기록만 지우고 { ok: true, id }를 반환한다', async () => {
  const app = await harness();
  app.db.docs.set('chatbot_logs/log1', { question: '지울 질문', answer: '답변' });
  app.db.docs.set('chatbot_logs/log2', { question: '남길 질문', answer: '답변' });
  app.db.docs.set('chatbot_rules/rule1', { questionPattern: '규칙', answer: '답변', active: true });
  const res = await app.request('/chatbot/logs/delete', { id: 'log1' });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(res.body)), { ok: true, id: 'log1' });
  assert.equal(app.db.docs.has('chatbot_logs/log1'), false);
  assert.equal(app.db.docs.has('chatbot_logs/log2'), true);
  assert.equal(app.db.docs.has('chatbot_rules/rule1'), true);
});

test('질문 기록 삭제 (13): analytics-admin.js가 기록마다 삭제 버튼·확인창·/chatbot/logs/delete를 사용하고 innerHTML이 없다', async () => {
  const src = await readFile(new URL('../analytics-admin.js', import.meta.url), 'utf8');
  assert.ok(src.includes('/chatbot/logs/delete'));
  assert.ok(src.includes("window.confirm('이 질문 기록을 삭제할까요?')"));
  assert.match(src, /el\('button', '삭제', 'admin-button secondary chatbot-admin-log-delete'\)/);
  assert.ok(!src.includes('innerHTML'));
});

const tick = () => new Promise(resolve => setImmediate(resolve));
async function chatbotUi(logs, rules) {
  const dom = new JSDOM(await readFile(new URL('../pages/p8-analytics.html', import.meta.url), 'utf8'), { url: 'https://shine.test/p8-analytics.html' });
  const requests = [];
  const report = { ...service.makeReport([], [], [], {}, {}, Date.now()), from: '2026-12-30', to: '2026-12-30', status: {} };
  const context = vm.createContext({
    document: dom.window.document, window: dom.window, localStorage: dom.window.localStorage,
    navigator: { clipboard: { writeText: async () => {} } }, crypto: crypto.webcrypto, URL, Blob, Date, Intl, console, setTimeout,
    fetch: async (url, request) => {
      const path = new URL(url).pathname; const input = JSON.parse(request.body);
      requests.push({ path, input, authorization: request.headers.Authorization });
      if (path === '/chatbot/logs/delete') { const index = logs.findIndex(log => log.id === input.id); if (index >= 0) logs.splice(index, 1); }
      const body = path === '/report' ? report
        : path === '/integrations' ? { platformApis: 'not-connected' }
          : path === '/chatbot/logs' ? { logs: [...logs], rules }
            : { ok: true };
      return { ok: true, json: async () => body };
    },
  });
  const mock = async values => {
    const m = new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
    await m.link(() => {}); await m.evaluate(); return m;
  };
  const modules = {
    './analytics-config.js': await mock({ analyticsConfig: { enabled: true, endpoint: 'https://api.test', siteUrl: 'https://shine.test/' } }),
    './analytics-model.js': await mock(model),
  };
  const code = new vm.SourceTextModule(await readFile(new URL('../analytics-admin.js', import.meta.url), 'utf8'), { context });
  await code.link(name => modules[name]); await code.evaluate();
  const manager = code.namespace.createAnalyticsManager();
  await manager.login({ getIdToken: async () => 'admin-token' });
  for (let i = 0; i < 6; i++) await tick();
  return { dom, requests, manager };
}

test('질문 기록 삭제 (14): 기록마다 삭제 버튼이 렌더되고 확인 후 삭제 요청·목록 새로고침·상태 문구가 이어진다', async () => {
  const logs = [
    { id: 'log1', question: '첫 질문', answer: '첫 답변', fallback: false, createdAt: 1000 },
    { id: 'log2', question: '둘째 질문', answer: '둘째 답변', fallback: true, createdAt: 2000 },
  ];
  const app = await chatbotUi(logs, []);
  const doc = app.dom.window.document;
  const cards = [...doc.querySelectorAll('#chatbot-admin-logs > article')];
  assert.equal(cards.length, 2);
  const buttons = cards.map(card => card.querySelector('button.chatbot-admin-log-delete'));
  assert.ok(buttons.every(button => button && button.textContent === '삭제'));

  app.dom.window.confirm = () => false;
  buttons[0].click();
  for (let i = 0; i < 6; i++) await tick();
  assert.equal(app.requests.some(r => r.path === '/chatbot/logs/delete'), false);
  assert.equal(doc.querySelectorAll('#chatbot-admin-logs > article').length, 2);

  let prompted = '';
  app.dom.window.confirm = message => { prompted = message; return true; };
  buttons[0].click();
  for (let i = 0; i < 10; i++) await tick();
  assert.equal(prompted, '이 질문 기록을 삭제할까요?');
  const del = app.requests.find(r => r.path === '/chatbot/logs/delete');
  assert.deepEqual(del.input, { id: 'log1' });
  assert.equal(del.authorization, 'Bearer admin-token');
  assert.equal(app.requests.filter(r => r.path === '/chatbot/logs').length, 2);
  const remaining = [...doc.querySelectorAll('#chatbot-admin-logs > article')];
  assert.equal(remaining.length, 1);
  assert.match(remaining[0].textContent, /둘째 질문/);
  assert.equal(doc.querySelector('#chatbot-admin-status').textContent, '질문 기록을 삭제했습니다.');
  app.dom.window.close();
});
