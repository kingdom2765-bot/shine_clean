import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';

const uid = 'cOLPnjEzpgXYKdowCJcsKIf4xP73';
const stamp = value => ({ toDate: () => new Date(value), toMillis: () => value });
const tick = () => new Promise(resolve => setImmediate(resolve));
async function until(predicate) { for (let i = 0; i < 50; i++) { if (predicate()) return; await tick(); } throw new Error('Expected UI state was not reached'); }
async function harness(clients = false, initialEntries = null) {
  const analytics = clients === 'analytics';
  const field = clients === 'field';
  const html = await readFile(new URL(field ? '../pages/p9-field.html' : analytics ? '../pages/p8-analytics.html' : clients ? '../pages/p7-clients.html' : '../pages/p6-admin.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/p6-admin.html' });
  const document = dom.window.document;
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
  }
  const store = new Map(initialEntries || [['sample-1', {
    clinicName: '<img src=x onerror=alert(1)> 테스트의원', contactName: '가상 담당자', phone: '01012345678',
    address: '서울 강남구', clinicType: '피부과 / 성형외과', frequency: '주 5회 (월~금)',
    toiletIncluded: true, newOpeningConsultation: true, status: 'new', message: '<script>실행되면 안 됨</script>', privacyConsent: true, createdAt: stamp(1000),
  }]]);
  let authListener;
  const auth = { currentUser: null };
  const verifiedUser = { uid, email: 'kingdom2765@naver.com', emailVerified: true, getIdTokenResult: async () => ({ claims: { admin: true } }) };
  const sdk = {
    collection: () => null, doc: (_, __, id) => id, orderBy: () => null, startAfter: () => null, limit: () => null, query: () => null,
    getDocs: async () => ({ docs: [...store].map(([id, value]) => ({ id, data: () => value })), size: store.size }),
    serverTimestamp: () => stamp(2000),
    runTransaction: async (_, callback) => {
      const writes = [];
      await callback({ get: async id => ({ exists: () => store.has(id), data: () => store.get(id) }),
        update: (id, changes) => writes.push(() => store.set(id, { ...store.get(id), ...changes })),
        delete: id => writes.push(() => store.delete(id)) });
      writes.forEach(write => write());
    },
  };
  const authSdk = {
    getAuth: () => auth, browserSessionPersistence: {}, setPersistence: async () => {},
    onAuthStateChanged: (_, listener) => { authListener = listener; listener(null); },
    signOut: async () => { auth.currentUser = null; await authListener(null); },
    signInWithEmailAndPassword: async () => {}, sendPasswordResetEmail: async () => {}, sendEmailVerification: async () => {}, reload: async () => {},
  };
  const context = vm.createContext({ document, window: dom.window, console, Intl, crypto: webcrypto });
  async function mockModule(exports) {
    const module = new vm.SyntheticModule(Object.keys(exports), function () { for (const [key, value] of Object.entries(exports)) this.setExport(key, value); }, { context });
    await module.link(() => {}); await module.evaluate(); return module;
  }
  const connection = await mockModule({ loadFirestore: async () => ({ sdk, db: {}, app: {} }) });
  const authentication = await mockModule(authSdk);
  const analyticsLogins = [];
  const fieldLogins = [];
  const fieldModule = await mockModule({ createFieldManager: async () => ({ clear() {}, login: async value => { fieldLogins.push(value.uid); } }) });
  const analyticsModule = await mockModule({ createAnalyticsManager: () => ({ clear() {}, login: async value => { analyticsLogins.push(value.uid); } }) });
  const model = new vm.SourceTextModule(await readFile(new URL('../admin-model.js', import.meta.url), 'utf8'), { context });
  const clientModel = new vm.SourceTextModule(await readFile(new URL('../client-model.js', import.meta.url), 'utf8'), { context });
  const clientModule = new vm.SourceTextModule(await readFile(new URL('../client-records.js', import.meta.url), 'utf8'), { context });
  const publicModel = new vm.SourceTextModule(await readFile(new URL('../public-client-model.js', import.meta.url), 'utf8'), { context });
  await clientModule.link(specifier => specifier === './public-client-model.js' ? publicModel : clientModel); await clientModule.evaluate();
  sdk.documentId = () => '__name__';
  const application = new vm.SourceTextModule(await readFile(new URL('../admin.js', import.meta.url), 'utf8'), {
    context, importModuleDynamically: async specifier => specifier === './field-records.js' ? fieldModule : specifier === './analytics-admin.js' ? analyticsModule : specifier === './client-records.js' ? clientModule : authentication,
  });
  await application.link(specifier => specifier === './firebase-client.js' ? connection : model);
  await application.evaluate();
  return { dom, document, store, verifiedUser, analyticsLogins, fieldLogins, login: async user => { auth.currentUser = user; await authListener(user); },
    click: id => document.querySelector(id).click(),
    submit: id => document.querySelector(id).dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })) };
}

test('field records reuse the existing account and never load private records before verified owner login', async () => {
  const app = await harness('field');
  assert.equal(app.document.querySelector('#admin-dashboard').hidden, true);
  await app.login({ ...app.verifiedUser, uid: 'different-owner' });
  assert.equal(app.fieldLogins.length, 0);
  await app.login({ ...app.verifiedUser, emailVerified: false });
  assert.equal(app.fieldLogins.length, 0);
  await app.login(app.verifiedUser);
  assert.deepEqual(app.fieldLogins, [uid]);
  assert.equal(app.document.querySelector('#admin-dashboard').hidden, false);
  await app.login(null);
  assert.equal(app.document.querySelector('#admin-dashboard').hidden, true);
  app.dom.window.close();
});

test('verified administrator can view, save, detect conflicts and confirm deletion', async () => {
  const app = await harness(); const $ = selector => app.document.querySelector(selector);
  await app.login(app.verifiedUser);
  assert.equal($('#admin-dashboard').hidden, false);
  assert.equal($('#admin-list').children.length, 1);
  assert.equal($('#admin-list').querySelectorAll('img,script').length, 0, 'untrusted application text is not interpreted as HTML');
  app.click('.admin-row'); assert.equal($('#admin-detail').open, true);
  assert.equal($('#admin-detail-fields').querySelectorAll('script').length, 0);
  assert.match($('#admin-detail-fields').textContent, /화장실 청소포함/);
  assert.match($('#admin-detail-fields').textContent, /신규 OPEN 병원 상담희망/);
  $('#admin-status').value = 'quoted'; $('#admin-notes').value = '가상 상담 기록'; app.submit('#admin-edit-form');
  await until(() => !$('#admin-save').disabled);
  assert.equal(app.store.get('sample-1').status, 'quoted');
  assert.equal(app.store.get('sample-1').adminNotes, '가상 상담 기록');
  assert.equal(app.store.get('sample-1').updatedBy, uid);
  assert.equal(app.store.get('sample-1').phone, '01012345678', 'submission details are preserved');
  app.click('.admin-row');
  app.store.set('sample-1', { ...app.store.get('sample-1'), updatedAt: stamp(3000), adminNotes: '다른 창에서 기록' });
  $('#admin-notes').value = '오래된 창의 기록'; app.submit('#admin-edit-form'); await until(() => !$('#admin-save').disabled);
  assert.match($('#admin-detail-feedback').textContent, /다른 창에서 변경/);
  assert.equal(app.store.get('sample-1').adminNotes, '다른 창에서 기록');
  app.click('#admin-detail-close'); app.click('#admin-refresh'); await until(() => !$('#admin-refresh').disabled);
  app.click('.admin-row'); app.click('#admin-delete'); assert.equal(app.store.size, 1, 'opening confirmation never deletes data');
  app.click('#admin-delete-cancel'); assert.equal(app.store.size, 1);
  app.click('#admin-delete'); app.click('#admin-delete-confirm'); await until(() => !$('#admin-delete-confirm').disabled);
  assert.equal(app.store.size, 0); assert.equal($('#admin-empty').hidden, false);
  app.dom.window.close();
});

test('unverified and other accounts never receive dashboard data', async () => {
  const app = await harness(); const $ = selector => app.document.querySelector(selector);
  await app.login({ ...app.verifiedUser, emailVerified: false });
  assert.equal($('#admin-verification').hidden, false); assert.equal($('#admin-dashboard').hidden, true);
  assert.equal($('#admin-list').children.length, 0);
  await app.login({ ...app.verifiedUser, uid: 'another-user' });
  assert.equal($('#admin-dashboard').hidden, true); assert.equal($('#admin-list').children.length, 0);
  assert.match($('#admin-notice').textContent, /권한이 없는/);
  app.dom.window.close();
});


test('client page shares administrator authentication and blocks unauthorized access', async () => {
  const app = await harness(true); const $ = selector => app.document.querySelector(selector);
  await app.login({ ...app.verifiedUser, emailVerified: false });
  assert.equal($('#admin-dashboard').hidden, true); assert.equal($('#client-list').children.length, 0);
  await app.login(app.verifiedUser);
  assert.equal($('#admin-dashboard').hidden, false); assert.equal($('#client-list').children.length, 1);
  await app.login({ ...app.verifiedUser, uid: 'another-user' });
  assert.equal($('#admin-dashboard').hidden, true); assert.equal($('#client-list').children.length, 0);
  app.dom.window.close();
});
test('analytics page starts its report manager only after verified owner authentication', async () => {
  const app = await harness('analytics');
  await app.login({ ...app.verifiedUser, uid: 'other' }); assert.equal(app.analyticsLogins.length, 0);
  await app.login({ ...app.verifiedUser, emailVerified: false }); assert.equal(app.analyticsLogins.length, 0);
  await app.login(app.verifiedUser); assert.deepEqual(app.analyticsLogins, [uid]); assert.equal(app.document.querySelector('#admin-dashboard').hidden, false);
  await app.login(null); assert.equal(app.document.querySelector('#admin-dashboard').hidden, true);
  app.dom.window.close();
});

test('admin pages share fixed navigation order and p8 removes deprecated blocks', async () => {
  const expected = ['견적 요청 관리', '실제 거래처 관리', '방문·광고 분석', '현장 기록'];
  for (const file of ['p6-admin.html', 'p7-clients.html', 'p8-analytics.html', 'p9-field.html']) {
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const doc = new JSDOM(html).window.document;
    const nav = doc.querySelector('.admin-nav');
    assert.equal(nav.getAttribute('aria-label'), '관리자 메뉴', file);
    assert.deepEqual([...nav.querySelectorAll('a')].map(a => a.textContent.trim()), expected, file);
    assert.equal(nav.querySelectorAll('a[aria-current="page"]').length, 1, file);
  }
  const p8 = await readFile(new URL('../p8-analytics.html', import.meta.url), 'utf8');
  for (const removed of ['전화 버튼 위치', '광고비·노출·클릭 입력', '실제 전화 상담 기록', '장기 추이']) {
    assert.equal(p8.includes(removed), false, removed);
  }
});

test('WON-DEV-35: p6 renders 6 status stages, 3-tier VAT amounts, settlement summary cards and filters settled', async () => {
  const entries = [
    ['rec-contracted', {
      clinicName: '강남 피부과', contactName: '김원장', phone: '01011112222', address: '서울 강남구',
      clinicType: '피부과 / 성형외과', frequency: '주 5회 (월~금)', status: 'contracted',
      contractAmount: 4200000, contractVat: 'exclusive',
      settlementPayments: [{ date: '2027-01-01', amount: 1000000, memo: '1차 입금' }],
      createdAt: stamp(5000),
    }],
    ['rec-settled', {
      clinicName: '서초 치과', contactName: '이실장', phone: '01033334444', address: '서울 서초구',
      clinicType: '안과 / 치과', frequency: '주 3회', status: 'settled',
      contractAmount: 2200000, contractVat: 'inclusive',
      settlementPayments: [{ date: '2027-01-02', amount: 1200000, memo: '초과 완납' }],
      createdAt: stamp(4000),
    }],
    ['rec-unknown-vat', {
      clinicName: '송파 내과', contactName: '박팀장', phone: '01055556666', address: '서울 송파구',
      clinicType: '내과 / 이비인후과', frequency: '주 2회', status: 'contracted',
      contractAmount: 950000, contractVat: 'unknown',
      createdAt: stamp(3000),
    }],
    ['rec-no-amount', {
      clinicName: '마포 한의원', contactName: '최실장', phone: '01077778888', address: '서울 마포구',
      clinicType: '여성 / 한방병원', frequency: '주 1회', status: 'contracted',
      createdAt: stamp(2000),
    }],
    ['rec-quoted', {
      clinicName: '노원 정형외과', contactName: '정팀장', phone: '01099990000', address: '서울 노원구',
      clinicType: '정형외과 / 재활', frequency: '주 5회 (월~금)', status: 'quoted',
      contractAmount: 700000, contractVat: 'exclusive',
      createdAt: stamp(1500),
    }],
    ['rec-quoted-empty', {
      clinicName: '강동 이비인후과', contactName: '한실장', phone: '01088887777', address: '서울 강동구',
      clinicType: '내과 / 이비인후과', frequency: '주 3회', status: 'quoted',
      createdAt: stamp(1000),
    }],
  ];
  const app = await harness(false, entries);
  const $ = selector => app.document.querySelector(selector);
  const $$ = selector => [...app.document.querySelectorAll(selector)];

  assert.deepEqual(
    $$('#admin-filter option').map(o => [o.value, o.textContent]),
    [
      ['all', '전체 상태'],
      ['new', '신규'],
      ['consulting', '상담 중'],
      ['quoted', '견적 전달'],
      ['contracted', '계약 완료'],
      ['settled', '정산 완료'],
      ['closed', '종료'],
    ],
  );
  assert.deepEqual(
    $$('#admin-status option').map(o => [o.value, o.textContent]),
    [
      ['new', '신규'],
      ['consulting', '상담 중'],
      ['quoted', '견적 전달'],
      ['contracted', '계약 완료'],
      ['settled', '정산 완료'],
      ['closed', '종료'],
    ],
  );

  await app.login(app.verifiedUser);

  // 6 status stat cards in exact order
  const statCards = $$('#admin-stats .admin-stat');
  assert.equal(statCards.length, 6);
  assert.deepEqual(
    statCards.map(card => [card.dataset.status, card.querySelector('span').textContent, card.querySelector('strong').textContent]),
    [
      ['new', '신규', '0'],
      ['consulting', '상담 중', '0'],
      ['quoted', '견적 전달', '2'],
      ['contracted', '계약 완료', '3'],
      ['settled', '정산 완료', '1'],
      ['closed', '종료', '0'],
    ],
  );

  // Settlement summary cards reflect exact spec labels and summarizeContractedAmount totals (quoted excluded from totals)
  const summarySection = $('#admin-settlement-summary');
  assert.equal(summarySection.hidden, false);
  const metricLabel = name => summarySection.querySelector(`.admin-settlement-card[data-metric="${name}"] span`).textContent;
  const metric = name => summarySection.querySelector(`.admin-settlement-card[data-metric="${name}"] strong`).textContent;
  assert.equal(metricLabel('inclusive'), 'VAT 포함 합계');
  assert.equal(metricLabel('exclusive'), 'VAT 제외(공급가액) 합계');
  assert.equal(metricLabel('settlement'), '정산금액(50%) 합계');
  assert.equal(metricLabel('paid'), '입금 완료 합계');
  assert.equal(metricLabel('remaining'), '남은 미정산 잔액');
  assert.equal(metricLabel('progress'), '정산 진행 현황');
  assert.equal(metric('inclusive'), '6,820,000원');
  assert.equal(metric('exclusive'), '6,200,000원');
  assert.equal(metric('settlement'), '3,100,000원');
  assert.equal(metric('paid'), '2,200,000원');
  assert.equal(metric('remaining'), '1,100,000원');
  assert.equal(metric('progress'), '완료 1건 · 미정산 3건');
  assert.match(summarySection.querySelector('.admin-settlement-note').textContent, /VAT 미확인 1건/);

  // Summary bar includes settled & unified 정산금액(50%) totals
  assert.match($('#admin-summary-bar').textContent, /계약 완료 3건/);
  assert.match($('#admin-summary-bar').textContent, /정산 완료 1건/);
  assert.match($('#admin-summary-bar').textContent, /정산금액\(50%\) 합계 3,100,000원/);
  assert.match($('#admin-summary-bar').textContent, /남은 미정산 잔액 1,100,000원/);

  // Row 3-tier display and VAT basis badges per record (including quoted with amount)
  const rows = $$('#admin-list .admin-row');
  assert.equal(rows.length, 6);
  assert.equal(rows[0].querySelector('.admin-vat-badge').textContent, 'VAT 별도 기준');
  assert.equal(rows[0].querySelector('.admin-vat-badge').dataset.vat, 'exclusive');
  assert.match(rows[0].textContent, /VAT 포함\(합계\) 4,620,000원/);
  assert.match(rows[0].textContent, /VAT 제외\(공급가액\) 4,200,000원/);
  assert.match(rows[0].textContent, /정산금액\(50%\) 2,100,000원/);
  assert.match(rows[0].textContent, /입금 1,000,000원 · 남은 미정산 잔액 1,100,000원/);

  assert.equal(rows[1].querySelector('.admin-vat-badge').textContent, 'VAT 포함 기준');
  assert.equal(rows[1].querySelector('.admin-vat-badge').dataset.vat, 'inclusive');
  assert.match(rows[1].textContent, /VAT 포함\(합계\) 2,200,000원/);
  assert.match(rows[1].textContent, /VAT 제외\(공급가액\) 2,000,000원/);
  assert.match(rows[1].textContent, /정산금액\(50%\) 1,000,000원/);
  assert.match(rows[1].textContent, /입금 1,200,000원 · 초과 200,000원/);
  assert.equal(rows[1].querySelector('.admin-row-badge').dataset.status, 'settled');
  assert.equal(rows[1].querySelector('.admin-row-badge').textContent, '정산 완료');

  assert.match(rows[2].textContent, /950,000원/);
  assert.match(rows[2].textContent, /VAT 미확인 · 3단 계산 불가/);
  assert.match(rows[3].textContent, /금액 미입력/);

  // Quoted record with amount shows VAT basis + 3-tier badges (while excluded from contracted summary totals)
  assert.equal(rows[4].querySelector('.admin-vat-badge').textContent, 'VAT 별도 기준');
  assert.match(rows[4].textContent, /VAT 포함\(합계\) 770,000원/);
  assert.match(rows[4].textContent, /VAT 제외\(공급가액\) 700,000원/);
  assert.match(rows[4].textContent, /정산금액\(50%\) 350,000원/);
  // Quoted record without amount omits tier block
  assert.equal(rows[5].querySelector('.admin-amount-tiers'), null);

  // Never uses legacy '정산금' label without '액'
  assert.equal(/정산금(?!액)/.test($('#admin-dashboard').textContent), false);

  // Filter by settled status
  $('#admin-filter').value = 'settled';
  $('#admin-filter').dispatchEvent(new app.dom.window.Event('change', { bubbles: true }));
  assert.equal($$('#admin-list .admin-row').length, 1);
  assert.match($('#admin-list .admin-row h3').textContent, /서초 치과/);

  // Logout clears financial summary DOM
  await app.login(null);
  assert.equal(summarySection.hidden, true);
  assert.equal(summarySection.children.length, 0);
  assert.equal($('#admin-summary-bar').hidden, true);
  assert.equal($('#admin-summary-bar').children.length, 0);
  app.dom.window.close();
});

test('WON-DEV-35: detail dialog previews 3-tier VAT live, manages split payments, switches to settled and validates input', async () => {
  const entries = [
    ['rec-1', {
      clinicName: '강남 안과', contactName: '홍원장', phone: '01022223333', address: '서울 강남구',
      clinicType: '안과 / 치과', frequency: '주 5회 (월~금)', status: 'contracted',
      contractAmount: 4200000, contractVat: 'exclusive',
      settlementPayments: [{ date: '2027-01-01', amount: 1000000, memo: '1차 입금' }],
      createdAt: stamp(1000),
    }],
  ];
  const app = await harness(false, entries);
  const $ = selector => app.document.querySelector(selector);
  const $$ = selector => [...app.document.querySelectorAll(selector)];
  await app.login(app.verifiedUser);

  app.click('.admin-row');
  assert.equal($('#admin-detail').open, true);

  // Live 3-tier VAT preview on open with exact spec labels
  assert.match($('#admin-vat-preview').textContent, /VAT 구분: VAT 별도 기준/);
  assert.deepEqual(
    $$('#admin-vat-preview .admin-vat-preview-item').map(item => [
      item.dataset.tier,
      item.querySelector('span').textContent,
      item.querySelector('strong').textContent,
    ]),
    [
      ['inclusive', 'VAT 포함(합계)', '4,620,000원'],
      ['exclusive', 'VAT 제외(공급가액)', '4,200,000원'],
      ['settlement', '정산금액(50%)', '2,100,000원'],
    ],
  );
  assert.match($('#admin-payment-summary').textContent, /누적 입금 1,000,000원/);
  assert.match($('#admin-payment-summary').textContent, /남은 미정산 잔액 1,100,000원/);

  // Switch VAT to unknown shows warning preview
  $('#admin-contract-vat').value = 'unknown';
  $('#admin-contract-vat').dispatchEvent(new app.dom.window.Event('change', { bubbles: true }));
  assert.match($('#admin-vat-preview').textContent, /VAT 구분\(VAT 별도 또는 VAT 포함\)을 선택하면/);
  assert.match($('#admin-vat-preview').textContent, /정산금액\(50%\)/);

  // Switch back to exclusive and add 2nd payment to complete settlement
  $('#admin-contract-vat').value = 'exclusive';
  $('#admin-contract-vat').dispatchEvent(new app.dom.window.Event('change', { bubbles: true }));
  app.click('#admin-add-payment');
  const paymentRows = $$('#admin-payment-list .admin-payment-row');
  assert.equal(paymentRows.length, 2);

  // Invalid negative payment blocks save with feedback
  const secondDate = paymentRows[1].querySelector('.admin-payment-date');
  const secondAmount = paymentRows[1].querySelector('.admin-payment-amount');
  const secondMemo = paymentRows[1].querySelector('.admin-payment-memo');
  secondDate.value = '2027-01-10';
  secondDate.dispatchEvent(new app.dom.window.Event('input', { bubbles: true }));
  secondAmount.value = '-500';
  secondAmount.dispatchEvent(new app.dom.window.Event('input', { bubbles: true }));
  app.submit('#admin-edit-form');
  assert.match($('#admin-detail-feedback').textContent, /입금액은 0원 이상/);
  assert.equal(app.store.get('rec-1').settlementPayments.length, 1);

  // Valid remaining payment triggers exact full-payment notice without auto-mutating status
  secondAmount.value = '1100000';
  secondAmount.dispatchEvent(new app.dom.window.Event('input', { bubbles: true }));
  secondMemo.value = '잔금 완납';
  secondMemo.dispatchEvent(new app.dom.window.Event('input', { bubbles: true }));
  assert.match($('#admin-payment-summary').textContent, /누적 입금 2,100,000원/);
  assert.match($('#admin-payment-summary').textContent, /남은 미정산 잔액 0원/);
  assert.equal(
    $('#admin-payment-summary').textContent.includes('정산금액(50%)이 모두 입금되었습니다. 처리 상태를 "정산 완료"로 변경해 주세요.'),
    true,
  );
  assert.equal($('#admin-status').value, 'contracted', 'status stays manual until admin confirms');
  assert.equal(/정산금(?!액)/.test($('#admin-detail').textContent), false);
  assert.ok($('#admin-apply-settled'));

  app.click('#admin-apply-settled');
  assert.equal($('#admin-status').value, 'settled');

  app.submit('#admin-edit-form');
  await until(() => !$('#admin-save').disabled);
  const saved = app.store.get('rec-1');
  assert.equal(saved.status, 'settled');
  assert.equal(saved.contractAmount, 4200000);
  assert.equal(saved.contractVat, 'exclusive');
  assert.deepEqual(JSON.parse(JSON.stringify(saved.settlementPayments)), [
    { date: '2027-01-01', amount: 1000000, memo: '1차 입금' },
    { date: '2027-01-10', amount: 1100000, memo: '잔금 완납' },
  ]);

  // Dashboard settlement summary updates after reload
  assert.equal($('#admin-settlement-summary [data-metric="remaining"] strong').textContent, '0원');
  assert.equal($('#admin-settlement-summary [data-metric="progress"] strong').textContent, '완료 1건 · 미정산 0건');

  // Reopen, remove 2nd payment row, verify live balance returns to 1,100,000원 and save
  app.click('.admin-row');
  assert.equal($$('#admin-payment-list .admin-payment-row').length, 2);
  $$('#admin-payment-list .admin-payment-remove')[1].click();
  assert.equal($$('#admin-payment-list .admin-payment-row').length, 1);
  assert.match($('#admin-payment-summary').textContent, /남은 미정산 잔액 1,100,000원/);
  $('#admin-status').value = 'contracted';
  app.submit('#admin-edit-form');
  await until(() => !$('#admin-save').disabled);
  assert.equal(app.store.get('rec-1').status, 'contracted');
  assert.deepEqual(JSON.parse(JSON.stringify(app.store.get('rec-1').settlementPayments)), [
    { date: '2027-01-01', amount: 1000000, memo: '1차 입금' },
  ]);
  app.dom.window.close();
});

test('WON-DEV-35: built p6-admin.html includes 6-stage status options and settlement summary/detail containers', async () => {
  const html = await readFile(new URL('../p6-admin.html', import.meta.url), 'utf8');
  const doc = new JSDOM(html).window.document;
  assert.ok(doc.querySelector('#admin-settlement-summary'));
  assert.ok(doc.querySelector('#admin-vat-preview'));
  assert.ok(doc.querySelector('#admin-settlement-section'));
  assert.ok(doc.querySelector('#admin-add-payment'));
  assert.ok(doc.querySelector('#admin-filter option[value="settled"]'));
  assert.ok(doc.querySelector('#admin-status option[value="settled"]'));
});
