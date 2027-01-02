import { loadFirestore } from './firebase-client.js';
import {
  statuses,
  vatTypes,
  splitVatAmounts,
  summarizePayments,
  formatContractAmount,
  summarizeContractedAmount,
  filterEstimates,
  managementChanges,
} from './admin-model.js';

const ownerEmail = 'kingdom2765@naver.com';
const ownerUid = 'cOLPnjEzpgXYKdowCJcsKIf4xP73';
const $ = selector => document.querySelector(selector);
let authSdk, auth, sdk, db, user, records = [], cursor, selected, hasMore = false, loading = false, busy = false, generation = 0;
let clientManager;
let draftPayments = [];
let paymentsTouched = false;
const isClients = document.body.dataset.page === 'p7-clients';
const isAnalytics = document.body.dataset.page === 'p8-analytics';
const isField = document.body.dataset.page === 'p9-field';
const detail = $('#admin-detail');
const deletion = $('#admin-delete-dialog');
const notice = (message, error = false) => { $('#admin-notice').textContent = message; $('#admin-notice').classList.toggle('error', error); };
const date = value => value?.toDate ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(value.toDate()) : '—';
const won = value => `${Math.round(value).toLocaleString('ko-KR')}원`;
const hasValidAmount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const todayKst = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};
const version = record => record?.updatedAt?.toMillis?.() ?? null;
const errorMessage = error => ({ 'auth/invalid-credential': '이메일 또는 비밀번호를 확인해 주세요.', 'auth/too-many-requests': '요청이 많습니다. 잠시 후 다시 시도해 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/invalid-email': '이메일 형식을 확인해 주세요.', 'auth/user-disabled': '사용이 중지된 계정입니다.', 'permission-denied': '관리자 권한을 확인할 수 없습니다. 다시 로그인해 주세요.', 'unavailable': '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.' }[error.code] || '처리하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.');
function node(tag, text, className) { const element = document.createElement(tag); if (text !== undefined) element.textContent = text; if (className) element.className = className; return element; }
function parseDraftAmount(rawValue) {
  const raw = String(rawValue ?? '').trim();
  if (raw === '') return { empty: true, valid: true, value: null };
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000000000) return { empty: false, valid: false, value: null };
  return { empty: false, valid: true, value: parsed };
}
function normalizePreviewPayments(entries) {
  return entries.map(entry => {
    const raw = typeof entry.amount === 'number' ? String(entry.amount) : String(entry.amount ?? '').trim();
    const parsed = raw !== '' ? Number(raw) : NaN;
    return { ...entry, amount: Number.isInteger(parsed) && parsed >= 0 && parsed <= 1000000000 ? parsed : null };
  });
}
function renderSettlementSummary(summary) {
  const container = $('#admin-settlement-summary');
  if (!container) return;
  container.hidden = false;
  const head = node('div', undefined, 'admin-settlement-head');
  head.append(
    node('h2', '계약·정산 요약'),
    node('p', `계약·정산 ${summary.contracted}건 (금액 입력 ${summary.priced}건 · 정산 완료 ${summary.settledCount}건 · 미정산 ${summary.unsettledCount}건)`, 'admin-small'),
  );
  const cards = [
    ['inclusive', 'VAT 포함 합계', won(summary.inclusiveTotal), '부가세 10% 포함 기준'],
    ['exclusive', 'VAT 제외(공급가액) 합계', won(summary.supplyTotal), '월 계약 공급가액 기준'],
    ['settlement', '정산금액(50%) 합계', won(summary.settlementTotal), '공급가액의 50% 기준'],
    ['paid', '입금 완료 합계', won(summary.paidTotal), '등록된 분할·일괄 입금 누계'],
    ['remaining', '남은 미정산 잔액', won(summary.remainingTotal), '건별 남은 미정산 잔액 합산'],
    ['progress', '정산 진행 현황', `완료 ${summary.settledCount}건 · 미정산 ${summary.unsettledCount}건`, `계약·정산 총 ${summary.contracted}건`],
  ].map(([metric, label, value, subtext]) => {
    const card = node('div', undefined, 'admin-settlement-card');
    card.dataset.metric = metric;
    if (metric === 'remaining' && summary.remainingTotal > 0) card.dataset.hasBalance = 'true';
    card.append(node('span', label), node('strong', value), node('small', subtext));
    return card;
  });
  const grid = node('div', undefined, 'admin-settlement-grid');
  grid.append(...cards);
  const children = [head];
  if (summary.unknownVatCount > 0) {
    const warning = node('p', `VAT 미확인 ${summary.unknownVatCount}건은 3단 금액·정산 합계에서 제외되었습니다. 상세창에서 VAT 구분을 지정해 주세요.`, 'admin-settlement-note');
    warning.setAttribute('role', 'note');
    children.push(warning);
  }
  children.push(grid);
  container.replaceChildren(...children);
}
function renderRowAmountTiers(record) {
  const tiers = node('div', undefined, 'admin-amount-tiers');
  const split = splitVatAmounts(record.contractAmount, record.contractVat);
  const payment = summarizePayments(record.contractAmount, record.contractVat, record.settlementPayments);
  if (split.known) {
    const vatLabel = vatTypes[record.contractVat];
    if (vatLabel) {
      const vatBadge = node('span', `${vatLabel} 기준`, 'admin-badge admin-vat-badge');
      vatBadge.dataset.vat = record.contractVat;
      tiers.append(vatBadge);
    }
    for (const [tier, text] of [
      ['inclusive', `VAT 포함(합계) ${won(split.inclusive)}`],
      ['exclusive', `VAT 제외(공급가액) ${won(split.exclusive)}`],
      ['settlement', `정산금액(50%) ${won(split.settlement)}`],
    ]) {
      const badge = node('span', text, 'admin-badge admin-tier-badge');
      badge.dataset.tier = tier;
      tiers.append(badge);
    }
    if (payment.overpaid) {
      const payBadge = node('span', `입금 ${won(payment.paidTotal)} · 초과 ${won(Math.abs(payment.remainingBalance))}`, 'admin-badge admin-payment-badge');
      payBadge.dataset.state = 'overpaid';
      tiers.append(payBadge);
    } else if (payment.readyToSettle) {
      const payBadge = node('span', `입금 완료 ${won(payment.paidTotal)} (잔액 0원)`, 'admin-badge admin-payment-badge');
      payBadge.dataset.state = 'complete';
      tiers.append(payBadge);
    } else if (payment.paidTotal > 0) {
      const payBadge = node('span', `입금 ${won(payment.paidTotal)} · 남은 미정산 잔액 ${won(payment.remainingBalance)}`, 'admin-badge admin-payment-badge');
      payBadge.dataset.state = 'partial';
      tiers.append(payBadge);
    } else if (record.status === 'settled') {
      const payBadge = node('span', '입금 내역 미기재', 'admin-badge admin-payment-badge');
      payBadge.dataset.state = 'settled-unrecorded';
      tiers.append(payBadge);
    }
  } else if (hasValidAmount(record.contractAmount)) {
    tiers.append(node('span', formatContractAmount(record.contractAmount, record.contractVat), 'admin-badge admin-amount-badge'));
    const unknownBadge = node('span', 'VAT 미확인 · 3단 계산 불가', 'admin-badge admin-amount-badge');
    unknownBadge.dataset.vat = 'unknown';
    tiers.append(unknownBadge);
    if (payment.paidTotal > 0) {
      const payBadge = node('span', `입금 ${won(payment.paidTotal)}`, 'admin-badge admin-payment-badge');
      payBadge.dataset.state = 'partial';
      tiers.append(payBadge);
    }
  } else {
    const emptyBadge = node('span', '금액 미입력', 'admin-badge admin-amount-badge');
    emptyBadge.dataset.empty = 'true';
    tiers.append(emptyBadge);
  }
  return tiers;
}
function renderDetailPreview() {
  const preview = $('#admin-vat-preview');
  const paymentSummary = $('#admin-payment-summary');
  const addButton = $('#admin-add-payment');
  if (addButton) addButton.disabled = busy || draftPayments.length >= 50;
  const parsed = parseDraftAmount($('#admin-contract-amount')?.value);
  const vat = $('#admin-contract-vat')?.value || 'unknown';
  const split = parsed.valid && !parsed.empty ? splitVatAmounts(parsed.value, vat) : splitVatAmounts(null, vat);
  if (preview) {
    if (!parsed.valid) {
      preview.replaceChildren(node('p', '월 계약금액은 0원 이상 10억원 이하의 정수로 입력해 주세요.', 'admin-vat-preview-msg error'));
    } else if (parsed.empty) {
      preview.replaceChildren(node('p', '월 계약금액과 VAT 구분을 입력하면 VAT 포함(합계)·VAT 제외(공급가액)·정산금액(50%)이 자동 계산됩니다.', 'admin-vat-preview-msg'));
    } else if (!split.known) {
      preview.replaceChildren(node('p', 'VAT 구분(VAT 별도 또는 VAT 포함)을 선택하면 VAT 포함(합계)·VAT 제외(공급가액)·정산금액(50%)이 자동 계산됩니다.', 'admin-vat-preview-msg warn'));
    } else {
      const basis = node('p', `VAT 구분: ${vatTypes[vat]} 기준`, 'admin-vat-preview-basis');
      basis.dataset.vat = vat;
      const grid = node('div', undefined, 'admin-vat-preview-grid');
      for (const [tier, label, value] of [
        ['inclusive', 'VAT 포함(합계)', won(split.inclusive)],
        ['exclusive', 'VAT 제외(공급가액)', won(split.exclusive)],
        ['settlement', '정산금액(50%)', won(split.settlement)],
      ]) {
        const item = node('div', undefined, 'admin-vat-preview-item');
        item.dataset.tier = tier;
        item.append(node('span', label), node('strong', value));
        grid.append(item);
      }
      preview.replaceChildren(basis, grid);
    }
  }
  if (paymentSummary) {
    const pay = summarizePayments(parsed.valid && !parsed.empty ? parsed.value : null, vat, normalizePreviewPayments(draftPayments));
    const parts = [node('span', '누적 입금 '), node('strong', won(pay.paidTotal))];
    if (pay.remainingBalance !== null) {
      if (pay.overpaid) {
        parts.push(node('span', ' · 초과 입금 '), node('strong', won(Math.abs(pay.remainingBalance)), 'admin-payment-overpaid'));
      } else {
        parts.push(node('span', ' · 남은 미정산 잔액 '), node('strong', won(pay.remainingBalance)));
      }
      if (pay.readyToSettle) {
        if ($('#admin-status')?.value !== 'settled') {
          const readyRow = node('div', undefined, 'admin-payment-ready-row');
          readyRow.append(node('span', '정산금액(50%)이 모두 입금되었습니다. 처리 상태를 "정산 완료"로 변경해 주세요.', 'admin-payment-ready'));
          const applyButton = node('button', '정산 완료로 전환', 'admin-text-button admin-apply-settled');
          applyButton.type = 'button';
          applyButton.id = 'admin-apply-settled';
          applyButton.disabled = busy;
          applyButton.addEventListener('click', () => {
            if ($('#admin-status')) $('#admin-status').value = 'settled';
            renderDetailPreview();
          });
          readyRow.append(applyButton);
          parts.push(readyRow);
        } else {
          parts.push(node('span', ' · 정산 완료 상태', 'admin-payment-ready'));
        }
      }
    } else {
      parts.push(node('span', ' · VAT 구분 입력 시 남은 미정산 잔액 자동 계산'));
    }
    paymentSummary.replaceChildren(...parts);
  }
}
function renderPaymentList() {
  const list = $('#admin-payment-list');
  if (!list) return;
  if (!draftPayments.length) {
    list.replaceChildren(node('p', '등록된 입금 내역이 없습니다.', 'admin-small admin-payment-empty'));
    renderDetailPreview();
    return;
  }
  list.replaceChildren(...draftPayments.map((entry, index) => {
    const row = node('div', undefined, 'admin-payment-row');
    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.className = 'admin-payment-date';
    dateInput.setAttribute('aria-label', `입금 ${index + 1} 입금일`);
    dateInput.value = entry.date || '';
    dateInput.disabled = busy;
    dateInput.addEventListener('input', () => { draftPayments[index].date = dateInput.value; paymentsTouched = true; });
    dateInput.addEventListener('change', () => { draftPayments[index].date = dateInput.value; paymentsTouched = true; });

    const amountInput = document.createElement('input');
    amountInput.type = 'number';
    amountInput.min = '0';
    amountInput.max = '1000000000';
    amountInput.step = '1';
    amountInput.inputMode = 'numeric';
    amountInput.className = 'admin-payment-amount';
    amountInput.placeholder = '입금액 (원)';
    amountInput.setAttribute('aria-label', `입금 ${index + 1} 금액`);
    amountInput.value = entry.amount === '' || entry.amount === undefined || entry.amount === null ? '' : String(entry.amount);
    amountInput.disabled = busy;
    amountInput.addEventListener('input', () => { draftPayments[index].amount = amountInput.value; paymentsTouched = true; renderDetailPreview(); });

    const memoInput = document.createElement('input');
    memoInput.type = 'text';
    memoInput.maxLength = 200;
    memoInput.className = 'admin-payment-memo';
    memoInput.placeholder = '메모 (예: 1차 입금)';
    memoInput.setAttribute('aria-label', `입금 ${index + 1} 메모`);
    memoInput.value = entry.memo || '';
    memoInput.disabled = busy;
    memoInput.addEventListener('input', () => { draftPayments[index].memo = memoInput.value; paymentsTouched = true; });

    const removeButton = node('button', '삭제', 'admin-text-button danger admin-payment-remove');
    removeButton.type = 'button';
    removeButton.disabled = busy;
    removeButton.addEventListener('click', () => {
      if (busy) return;
      draftPayments.splice(index, 1);
      paymentsTouched = true;
      renderPaymentList();
    });

    row.append(dateInput, amountInput, memoInput, removeButton);
    return row;
  }));
  renderDetailPreview();
}
function render() {
  const filtered = filterEstimates(records, $('#admin-search').value, $('#admin-filter').value);
  $('#admin-count').textContent = `불러온 ${records.length}건 중 ${filtered.length}건 표시 · 최신 접수순${hasMore ? ' · 이전 견적을 더 불러올 수 있습니다' : ''}`;
  const summary = summarizeContractedAmount(records);
  const summaryBar = $('#admin-summary-bar');
  if (summaryBar) {
    const newCount = records.filter(item => item.status === 'new').length;
    const consultingCount = records.filter(item => item.status === 'consulting').length;
    summaryBar.hidden = false;
    const barParts = [
      node('span', '전체 '), node('strong', `${records.length}건`),
      node('span', ' · 신규 '), node('strong', `${newCount}건`),
      node('span', ' · 상담 중 '), node('strong', `${consultingCount}건`),
      node('span', ' · 계약 완료 '), node('strong', `${summary.unsettledCount}건`),
      node('span', ' · 정산 완료 '), node('strong', `${summary.settledCount}건`),
      node('span', ' · 정산금액(50%) 합계 '), node('strong', won(summary.settlementTotal)),
      node('span', ` (남은 미정산 잔액 ${won(summary.remainingTotal)})`),
    ];
    if (summary.unknownVatCount > 0) {
      barParts.push(node('span', ` · VAT 미확인 ${summary.unknownVatCount}건`));
    }
    summaryBar.replaceChildren(...barParts);
  }
  $('#admin-stats').replaceChildren(...Object.entries(statuses).map(([key, label]) => {
    const card = node('div', undefined, 'admin-stat');
    card.dataset.status = key;
    card.append(node('span', label), node('strong', String(records.filter(item => item.status === key).length)));
    return card;
  }));
  renderSettlementSummary(summary);
  $('#admin-list').replaceChildren(...filtered.map(record => {
    const button = node('button', undefined, 'admin-row'); button.type = 'button';
    const title = node('div'); title.append(node('h3', record.clinicName || '병원명 없음'), node('p', record.clinicType));
    if (record.status === 'contracted' || record.status === 'settled' || hasValidAmount(record.contractAmount)) {
      title.append(renderRowAmountTiers(record));
    }
    const time = node('time', date(record.createdAt));
    const badge = node('span', statuses[record.status] || '상태 확인', 'admin-badge admin-row-badge'); badge.dataset.status = record.status;
    button.append(time, title, node('span', record.phone || '—', 'admin-row-phone'), node('span', record.contactName || '—', 'admin-row-contact'), badge, node('span', '↗', 'admin-row-arrow'));
    button.addEventListener('click', () => openDetail(record)); return button;
  }));
  $('#admin-empty').hidden = filtered.length > 0;
  $('#admin-empty').textContent = records.length ? '검색 조건에 맞는 견적이 없습니다. 이전 견적이 있다면 더 불러와 주세요.' : '아직 접수된 견적이 없습니다.';
  $('#admin-more').hidden = !hasMore;
}
async function load(reset = true) {
  if (!user || loading) return;
  const currentGeneration = generation; loading = true; $('#admin-refresh').disabled = true; $('#admin-more').disabled = true;
  try {
    const constraints = [sdk.orderBy('createdAt', 'desc'), ...(reset || !cursor ? [] : [sdk.startAfter(cursor)]), sdk.limit(50)];
    const snapshot = await sdk.getDocs(sdk.query(sdk.collection(db, 'estimate_requests'), ...constraints));
    if (currentGeneration !== generation || !user) return;
    const incoming = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
    records = reset ? incoming : [...records, ...incoming.filter(item => !records.some(old => old.id === item.id))];
    cursor = snapshot.docs.at(-1) || cursor; hasMore = snapshot.size === 50; render();
    notice('');
  } catch (error) { if (currentGeneration === generation) notice(errorMessage(error), true); }
  finally { loading = false; $('#admin-refresh').disabled = false; $('#admin-more').disabled = false; }
}
function openDetail(record) {
  selected = record;
  $('#admin-detail-title').textContent = record.clinicName || '견적 상세';
  $('#admin-detail-id').textContent = `접수번호 ${record.id}`;
  const fields = [['접수일', date(record.createdAt)], ['담당자', record.contactName], ['연락처', record.phone], ['소재지', record.address], ['진료 유형', record.clinicType], ['전용면적', record.area || '미기재'], ['관리 주기', record.frequency], ['화장실 청소', typeof record.toiletIncluded === 'boolean' ? (record.toiletIncluded ? '포함' : '미포함') : '미기재'], ['신규 OPEN 병원 상담', typeof record.newOpeningConsultation === 'boolean' ? (record.newOpeningConsultation ? '희망' : '신청하지 않음') : '미기재'], ['업체 교체 상담', record.changeConsultation ? '희망' : '신청하지 않음'], ['요청사항', record.message || '미기재'], ['개인정보 동의', record.privacyConsent ? '동의함' : '확인 필요'], ['마지막 수정', date(record.updatedAt)]];
  $('#admin-detail-fields').replaceChildren(...fields.flatMap(([label, value]) => [node('dt', label), node('dd', value || '—')]));
  if (record.analyticsContext) {
    const context = record.analyticsContext;
    $('#admin-detail-fields').append(...[['최초 유입', context.first?.channel], ['이번 방문 유입', context.source?.channel], ['문의 성과 경로', context.attributed?.channel], ['캠페인', context.attributed?.campaign || '미지정']].flatMap(([label, value]) => [node('dt', label), node('dd', value || '출처 불명')]));
  }
  $('#admin-status').value = Object.hasOwn(statuses, record.status) ? record.status : 'new'; $('#admin-contract-amount').value = typeof record.contractAmount === 'number' ? String(record.contractAmount) : ''; $('#admin-contract-vat').value = record.contractVat || 'unknown'; $('#admin-notes').value = record.adminNotes || ''; $('#admin-detail-feedback').textContent = '';
  draftPayments = Array.isArray(record.settlementPayments) ? record.settlementPayments.map(entry => ({ date: entry?.date ?? '', amount: entry?.amount ?? '', memo: entry?.memo ?? '' })) : [];
  paymentsTouched = false;
  renderPaymentList();
  detail.showModal();
}
function setBusy(value) {
  busy = value;
  for (const id of ['admin-save', 'admin-delete', 'admin-detail-close', 'admin-delete-confirm', 'admin-delete-cancel', 'admin-status', 'admin-contract-amount', 'admin-contract-vat', 'admin-notes', 'admin-logout', 'admin-apply-settled']) { const el = $('#' + id); if (el) el.disabled = value; }
  const addButton = $('#admin-add-payment');
  if (addButton) addButton.disabled = value || draftPayments.length >= 50;
  for (const control of document.querySelectorAll('.admin-payment-row input, .admin-payment-row button')) control.disabled = value;
}
async function mutate(remove = false) {
  if (busy || !selected || !user) return;
  const feedback = $(remove ? '#admin-delete-feedback' : '#admin-detail-feedback');
  const original = selected; const currentGeneration = generation;
  let changes;
  try {
    if (!remove) {
      const rawAmount = $('#admin-contract-amount')?.value;
      const rawVat = $('#admin-contract-vat')?.value;
      const hadAmount = typeof original.contractAmount === 'number' || (original.contractVat && original.contractVat !== 'unknown');
      const includeAmount = Boolean(rawAmount || (rawVat && rawVat !== 'unknown') || hadAmount);
      const hadPayments = Array.isArray(original.settlementPayments) && original.settlementPayments.length > 0;
      const includePayments = hadPayments || draftPayments.length > 0 || paymentsTouched;
      changes = managementChanges(
        $('#admin-status').value,
        $('#admin-notes').value,
        includeAmount ? (rawAmount ?? '') : undefined,
        includeAmount ? (rawVat ?? 'unknown') : undefined,
        includePayments ? draftPayments : undefined,
      );
    }
  } catch (error) { feedback.textContent = error.message; return; }
  setBusy(true); feedback.textContent = remove ? '삭제 중입니다…' : '저장 중입니다…';
  let amountFallback = false;
  try {
    const saveChanges = async payload => {
      await sdk.runTransaction(db, async transaction => {
        const reference = sdk.doc(db, 'estimate_requests', original.id);
        const latest = await transaction.get(reference);
        if (!latest.exists()) throw new Error('이 견적은 이미 삭제되었습니다. 새로고침해 주세요.');
        if (version(latest.data()) !== version(original)) throw new Error('다른 창에서 변경한 견적입니다. 창을 닫고 새로고침한 후 다시 확인해 주세요.');
        if (remove) transaction.delete(reference);
        else transaction.update(reference, { ...payload, updatedAt: sdk.serverTimestamp(), updatedBy: user.uid });
      });
    };
    try {
      await saveChanges(changes);
    } catch (error) {
      if (!remove && error?.code === 'permission-denied' && ('contractAmount' in changes || 'contractVat' in changes || 'settlementPayments' in changes)) {
        await saveChanges({ status: changes.status, adminNotes: changes.adminNotes });
        amountFallback = true;
      } else {
        throw error;
      }
    }
    if (currentGeneration !== generation) return;
    if (remove) { deletion.close(); detail.close(); selected = undefined; }
    else { detail.close(); selected = undefined; }
    draftPayments = []; paymentsTouched = false;
    await load(true);
    notice(remove ? '견적을 삭제했습니다.' : amountFallback ? '처리 상태와 상담 메모를 저장했습니다. (금액·정산 내역 저장은 firestore.rules 배포 후 반영됩니다.)' : '처리 상태와 정산·상담 정보를 저장했습니다.');
  } catch (error) { feedback.textContent = error.code ? errorMessage(error) : error.message; }
  finally { setBusy(false); }
}
async function handleUser(nextUser) {
  generation++; user = undefined; records = []; cursor = undefined; hasMore = false; draftPayments = []; paymentsTouched = false;
  $('#admin-list')?.replaceChildren(); $('#admin-stats')?.replaceChildren();
  const settlementSummary = $('#admin-settlement-summary'); if (settlementSummary) { settlementSummary.replaceChildren(); settlementSummary.hidden = true; }
  const summaryBar = $('#admin-summary-bar'); if (summaryBar) { summaryBar.replaceChildren(); summaryBar.hidden = true; }
  $('#admin-vat-preview')?.replaceChildren(); $('#admin-payment-summary')?.replaceChildren(); $('#admin-payment-list')?.replaceChildren();
  detail?.close(); deletion?.close(); clientManager?.clear();
  $('#admin-login').hidden = true; $('#admin-verification').hidden = true; $('#admin-dashboard').hidden = true; $('#admin-logout').hidden = !nextUser;
  if (!nextUser) { $('#admin-login').hidden = false; notice('관리자 계정으로 로그인해 주세요.'); return; }
  const currentGeneration = generation;
  try {
    const token = await nextUser.getIdTokenResult(true);
    if (currentGeneration !== generation) return;
    if (nextUser.uid !== ownerUid || nextUser.email?.toLowerCase() !== ownerEmail || token.claims.admin !== true) { await authSdk.signOut(auth); notice('관리 권한이 없는 계정입니다.', true); return; }
    if (!nextUser.emailVerified) { $('#admin-verification').hidden = false; notice('이메일 인증을 완료해 주세요.'); return; }
    user = nextUser; $('#admin-dashboard').hidden = false; notice(''); if (clientManager) await clientManager.login(nextUser); else await load(true);
  } catch (error) { notice(errorMessage(error), true); }
}
$('#admin-login-form').addEventListener('submit', async event => {
  event.preventDefault(); $('#admin-signin').disabled = true;
  try { await authSdk.signInWithEmailAndPassword(auth, $('#admin-email').value.trim(), $('#admin-password').value); $('#admin-password').value = ''; }
  catch (error) { notice(errorMessage(error), true); }
  finally { $('#admin-signin').disabled = false; }
});
$('#admin-reset').addEventListener('click', async () => {
  if ($('#admin-email').value.trim().toLowerCase() !== ownerEmail) { notice('지정된 관리자 이메일을 입력해 주세요.', true); return; }
  $('#admin-reset').disabled = true;
  try { auth.languageCode = 'ko'; await authSdk.sendPasswordResetEmail(auth, ownerEmail); notice('비밀번호 설정 메일을 요청했습니다. 받은편지함과 스팸함을 확인해 주세요.'); }
  catch (error) { notice(errorMessage(error), true); }
  finally { $('#admin-reset').disabled = false; }
});
$('#admin-send-verification').addEventListener('click', async () => {
  $('#admin-send-verification').disabled = true;
  try { auth.languageCode = 'ko'; await authSdk.sendEmailVerification(auth.currentUser); notice('인증 메일을 요청했습니다. 이메일의 링크를 누른 뒤 인증 완료 확인 버튼을 눌러 주세요.'); }
  catch (error) { notice(errorMessage(error), true); }
  finally { $('#admin-send-verification').disabled = false; }
});
$('#admin-check-verification').addEventListener('click', async () => { try { await authSdk.reload(auth.currentUser); await handleUser(auth.currentUser); } catch (error) { notice(errorMessage(error), true); } });
$('#admin-logout').addEventListener('click', async () => { try { await authSdk.signOut(auth); } catch (error) { notice(errorMessage(error), true); } });
$('#admin-search')?.addEventListener('input', render); $('#admin-filter')?.addEventListener('change', render);
$('#admin-contract-amount')?.addEventListener('input', renderDetailPreview);
$('#admin-contract-vat')?.addEventListener('change', renderDetailPreview);
$('#admin-status')?.addEventListener('change', renderDetailPreview);
$('#admin-add-payment')?.addEventListener('click', () => {
  if (busy || draftPayments.length >= 50) return;
  draftPayments.push({ date: todayKst(), amount: '', memo: '' });
  paymentsTouched = true;
  renderPaymentList();
});
$('#admin-refresh')?.addEventListener('click', () => load(true)); $('#admin-more')?.addEventListener('click', () => load(false));
$('#admin-edit-form')?.addEventListener('submit', event => { event.preventDefault(); mutate(); });
$('#admin-detail-close')?.addEventListener('click', () => { if (!busy) detail.close(); });
$('#admin-delete')?.addEventListener('click', () => { $('#admin-delete-name').textContent = selected.clinicName; $('#admin-delete-feedback').textContent = ''; deletion.showModal(); });
$('#admin-delete-cancel')?.addEventListener('click', () => { if (!busy) deletion.close(); });
$('#admin-delete-confirm')?.addEventListener('click', () => mutate(true));
for (const dialog of [detail, deletion]) dialog?.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
try {
  const connection = await loadFirestore(); sdk = connection.sdk; db = connection.db;
  authSdk = await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js'); auth = authSdk.getAuth(connection.app);
  await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
  if (isClients) {
    const { createClientManager } = await import('./client-records.js');
    clientManager = createClientManager(connection);
  }
  if (isAnalytics) {
    const { createAnalyticsManager } = await import('./analytics-admin.js');
    clientManager = createAnalyticsManager();
  }
  if (isField) {
    const { createFieldManager } = await import('./field-records.js');
    clientManager = await createFieldManager(connection);
  }
  authSdk.onAuthStateChanged(auth, handleUser);
} catch (error) { notice('로그인 서비스를 불러오지 못했습니다. 인터넷 연결을 확인한 후 새로고침해 주세요.', true); }
