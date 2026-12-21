export const statuses = Object.freeze({ new: '신규', consulting: '상담 중', quoted: '견적 전달', contracted: '계약 완료', closed: '종료' });
export const vatTypes = Object.freeze({ unknown: '미확인', exclusive: 'VAT 별도', inclusive: 'VAT 포함' });
export function formatContractAmount(amount, vat = 'unknown') {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return '금액 미입력';
  const formatted = `${Math.round(amount).toLocaleString('ko-KR')}원`;
  return vat && vat !== 'unknown' && Object.hasOwn(vatTypes, vat) ? `${formatted} (${vatTypes[vat]})` : formatted;
}
export function summarizeContractedAmount(records) {
  let total = 0, priced = 0, contracted = 0;
  for (const record of records) {
    if (record.status !== 'contracted') continue;
    contracted++;
    if (typeof record.contractAmount === 'number' && Number.isFinite(record.contractAmount) && record.contractAmount >= 0) {
      total += Math.round(record.contractAmount);
      priced++;
    }
  }
  return { total, priced, contracted };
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
  if (notes.length > 5000) throw new Error('상담 메모는 5,000자 이내로 입력해 주세요.');
  const changes = { status, adminNotes: notes };
  if (contractAmount !== undefined) {
    const raw = String(contractAmount ?? '').trim();
    if (raw !== '') {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000000000) throw new Error('월 계약금액은 0원 이상 10억원 이하의 정수로 입력해 주세요.');
      changes.contractAmount = parsed;
    } else if (contractVat && contractVat !== 'unknown') {
      changes.contractAmount = null;
    }
  }
  if (contractVat !== undefined && (changes.contractAmount !== undefined || (contractVat !== 'unknown' && contractVat !== ''))) {
    if (!Object.hasOwn(vatTypes, contractVat)) throw new Error('VAT 구분을 확인해 주세요.');
    changes.contractVat = contractVat;
  }
  return changes;
}
