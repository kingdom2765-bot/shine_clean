export const statuses = Object.freeze({
  new: '신규',
  consulting: '상담 중',
  quoted: '견적 전달',
  contracted: '계약 완료',
  settled: '정산 완료',
  closed: '종료',
});
export const vatTypes = Object.freeze({ unknown: '미확인', exclusive: 'VAT 별도', inclusive: 'VAT 포함' });

const PAYMENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidAmount(amount) {
  return typeof amount === 'number' && Number.isFinite(amount) && amount >= 0;
}

export function splitVatAmounts(amount, vatType = 'unknown') {
  if (!isValidAmount(amount)) {
    return { inclusive: null, exclusive: null, settlement: null, known: false };
  }
  const normalized = Math.round(amount);
  if (vatType === 'exclusive') {
    const exclusive = normalized;
    const inclusive = Math.round((exclusive * 11) / 10);
    const settlement = Math.round(exclusive * 0.5);
    return { inclusive, exclusive, settlement, known: true };
  }
  if (vatType === 'inclusive') {
    const inclusive = normalized;
    const exclusive = Math.round((inclusive * 10) / 11);
    const settlement = Math.round(exclusive * 0.5);
    return { inclusive, exclusive, settlement, known: true };
  }
  return { inclusive: null, exclusive: null, settlement: null, known: false };
}

export function summarizePayments(amount, vatType = 'unknown', payments = []) {
  const { settlement, known } = splitVatAmounts(amount, vatType);
  let paidTotal = 0;
  if (Array.isArray(payments)) {
    for (const payment of payments) {
      if (isValidAmount(payment?.amount)) paidTotal += Math.round(payment.amount);
    }
  }
  if (!known) {
    return { paidTotal, remainingBalance: null, overpaid: false, readyToSettle: false };
  }
  const remainingBalance = settlement - paidTotal;
  return {
    paidTotal,
    remainingBalance,
    overpaid: remainingBalance < 0,
    readyToSettle: settlement > 0 && remainingBalance <= 0,
  };
}

export function formatContractAmount(amount, vat = 'unknown') {
  if (!isValidAmount(amount)) return '금액 미입력';
  const formatted = `${Math.round(amount).toLocaleString('ko-KR')}원`;
  return vat && vat !== 'unknown' && Object.hasOwn(vatTypes, vat) ? `${formatted} (${vatTypes[vat]})` : formatted;
}

export function summarizeContractedAmount(records = []) {
  let contracted = 0;
  let priced = 0;
  let settledCount = 0;
  let unsettledCount = 0;
  let unknownVatCount = 0;
  let supplyTotal = 0;
  let inclusiveTotal = 0;
  let settlementTotal = 0;
  let paidTotal = 0;
  let remainingTotal = 0;

  for (const record of records) {
    if (record?.status !== 'contracted' && record?.status !== 'settled') continue;
    contracted++;
    if (record.status === 'settled') settledCount++;
    else unsettledCount++;

    const hasAmount = isValidAmount(record.contractAmount);
    if (hasAmount) priced++;

    const split = splitVatAmounts(record.contractAmount, record.contractVat);
    const paymentSummary = summarizePayments(record.contractAmount, record.contractVat, record.settlementPayments);
    paidTotal += paymentSummary.paidTotal;

    if (split.known) {
      supplyTotal += split.exclusive;
      inclusiveTotal += split.inclusive;
      settlementTotal += split.settlement;
      remainingTotal += Math.max(0, paymentSummary.remainingBalance);
    } else if (hasAmount) {
      unknownVatCount++;
    }
  }

  return {
    total: supplyTotal,
    priced,
    contracted,
    supplyTotal,
    inclusiveTotal,
    settlementTotal,
    paidTotal,
    remainingTotal,
    settledCount,
    unsettledCount,
    unknownVatCount,
  };
}

export function filterEstimates(records, search, status) {
  const needle = search.trim().toLocaleLowerCase();
  const digits = needle.replace(/[^0-9]/g, '');
  return records.filter(record => (status === 'all' || record.status === status) && (!needle ||
    [record.clinicName, record.contactName, record.phone, record.address, record.requestId].some(value => String(value || '').toLocaleLowerCase().includes(needle)) ||
    (digits && /^[0-9\s()+-]+$/.test(needle) && String(record.phone || '').includes(digits))));
}

function validateSettlementPayments(payments) {
  if (!Array.isArray(payments)) throw new Error('입금 내역 형식을 확인해 주세요.');
  if (payments.length > 50) throw new Error('입금 내역은 최대 50건까지 등록할 수 있습니다.');
  return payments.map(entry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('입금 내역 항목 형식을 확인해 주세요.');
    }
    const date = typeof entry.date === 'string' ? entry.date.trim() : '';
    if (!PAYMENT_DATE_PATTERN.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error('입금일은 YYYY-MM-DD 형식으로 입력해 주세요.');
    }
    const amount = typeof entry.amount === 'number'
      ? entry.amount
      : (typeof entry.amount === 'string' && entry.amount.trim() !== '' ? Number(entry.amount.trim()) : NaN);
    if (!Number.isInteger(amount) || amount < 0 || amount > 1000000000) {
      throw new Error('입금액은 0원 이상 10억원 이하의 정수로 입력해 주세요.');
    }
    const memo = entry.memo === undefined ? '' : entry.memo;
    if (typeof memo !== 'string' || memo.length > 200) {
      throw new Error('입금 메모는 200자 이내의 문자열로 입력해 주세요.');
    }
    return { date, amount, memo };
  });
}

export function managementChanges(status, notes, contractAmount, contractVat, settlementPayments) {
  if (!Object.hasOwn(statuses, status)) throw new Error('처리 상태를 확인해 주세요.');
  if (typeof notes !== 'string' || notes.length > 5000) throw new Error('상담 메모는 5,000자 이내로 입력해 주세요.');
  const changes = { status, adminNotes: notes };
  if (contractAmount !== undefined) {
    const raw = String(contractAmount ?? '').trim();
    if (raw !== '') {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000000000) throw new Error('월 계약금액은 0원 이상 10억원 이하의 정수로 입력해 주세요.');
      changes.contractAmount = parsed;
    } else {
      changes.contractAmount = null;
    }
  }
  if (contractVat !== undefined && (changes.contractAmount !== undefined || (contractVat !== 'unknown' && contractVat !== ''))) {
    if (!Object.hasOwn(vatTypes, contractVat)) throw new Error('VAT 구분을 확인해 주세요.');
    changes.contractVat = contractVat;
  }
  if (settlementPayments !== undefined) {
    changes.settlementPayments = validateSettlementPayments(settlementPayments);
  }
  return changes;
}
