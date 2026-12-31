export const statuses = Object.freeze({
  new: '신규',
  consulting: '상담 중',
  quoted: '견적 전달',
  contracted: '계약 완료',
  settled: '정산 완료',
  closed: '종료',
});
export const revenueStatuses = Object.freeze(['contracted', 'settled']);
export const vatTypes = Object.freeze({ unknown: '미확인', exclusive: 'VAT 별도', inclusive: 'VAT 포함' });
export const VAT_RATE = 0.1;

export function isRevenueStatus(status) {
  return status === 'contracted' || status === 'settled';
}

export function calculateContractAmount(amount, vat = 'unknown') {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  const entered = Math.round(amount);
  const vatType = typeof vat === 'string' && Object.hasOwn(vatTypes, vat) ? vat : 'unknown';
  if (vatType === 'exclusive') {
    const supply = entered;
    const vatAmount = Math.round(supply / 10);
    return { entered, vatType, vatConfirmed: true, supply, vat: vatAmount, total: supply + vatAmount };
  }
  if (vatType === 'inclusive') {
    const total = entered;
    const supply = Math.round((total * 10) / 11);
    return { entered, vatType, vatConfirmed: true, supply, vat: total - supply, total };
  }
  return { entered, vatType: 'unknown', vatConfirmed: false, supply: null, vat: null, total: null };
}

export function formatWon(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return '금액 미입력';
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

export function formatContractAmount(amount, vat = 'unknown') {
  const breakdown = calculateContractAmount(amount, vat);
  if (!breakdown) return '금액 미입력';
  const formatted = formatWon(breakdown.entered);
  return breakdown.vatType !== 'unknown' ? `${formatted} (${vatTypes[breakdown.vatType]})` : formatted;
}

export function formatContractBreakdown(amount, vat = 'unknown') {
  const breakdown = calculateContractAmount(amount, vat);
  if (!breakdown) return '금액 미입력';
  if (!breakdown.vatConfirmed) return `${formatWon(breakdown.entered)} (VAT 미확인)`;
  return `공급가액 ${formatWon(breakdown.supply)} · 부가세 ${formatWon(breakdown.vat)} · 합계 ${formatWon(breakdown.total)}`;
}

export function summarizeAmountBucket(records = []) {
  let count = 0, priced = 0, confirmedCount = 0, unknownCount = 0;
  let supply = 0, vat = 0, gross = 0, unknownAmount = 0, enteredTotal = 0;
  for (const record of records) {
    count++;
    const breakdown = calculateContractAmount(record?.contractAmount, record?.contractVat);
    if (!breakdown) continue;
    priced++;
    enteredTotal += breakdown.entered;
    if (breakdown.vatConfirmed) {
      confirmedCount++;
      supply += breakdown.supply;
      vat += breakdown.vat;
      gross += breakdown.total;
    } else {
      unknownCount++;
      unknownAmount += breakdown.entered;
    }
  }
  return {
    count,
    priced,
    unpriced: count - priced,
    confirmedCount,
    unknownCount,
    supply,
    vat,
    gross,
    unknownAmount,
    enteredTotal,
    total: gross + unknownAmount,
  };
}

export function summarizeContractedAmount(records = []) {
  const contractedRecords = [];
  const settledRecords = [];
  for (const record of records) {
    if (record?.status === 'contracted') contractedRecords.push(record);
    else if (record?.status === 'settled') settledRecords.push(record);
  }
  const contractedSummary = summarizeAmountBucket(contractedRecords);
  const settledSummary = summarizeAmountBucket(settledRecords);
  const combined = summarizeAmountBucket([...contractedRecords, ...settledRecords]);
  return {
    total: combined.total,
    priced: combined.priced,
    contracted: combined.count,
    unpriced: combined.unpriced,
    confirmedCount: combined.confirmedCount,
    unknownCount: combined.unknownCount,
    supply: combined.supply,
    vat: combined.vat,
    gross: combined.gross,
    unknownAmount: combined.unknownAmount,
    enteredTotal: combined.enteredTotal,
    contractedCount: contractedSummary.count,
    settledCount: settledSummary.count,
    byStatus: {
      contracted: contractedSummary,
      settled: settledSummary,
    },
  };
}

export function filterEstimates(records, search, status) {
  const needle = search.trim().toLocaleLowerCase();
  const digits = needle.replace(/[^0-9]/g, '');
  return records.filter(record => (status === 'all' || record.status === status) && (!needle ||
    [record.clinicName, record.contactName, record.phone, record.address, record.requestId].some(value => String(value || '').toLocaleLowerCase().includes(needle)) ||
    (digits && /^[0-9\s()+-]+$/.test(needle) && String(record.phone || '').includes(digits))));
}

export function managementChanges(status, notes, contractAmount, contractVat) {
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
  return changes;
}
