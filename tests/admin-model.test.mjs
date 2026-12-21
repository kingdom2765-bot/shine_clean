import test from 'node:test';
import assert from 'node:assert/strict';
import { filterEstimates, managementChanges, formatContractAmount, summarizeContractedAmount } from '../admin-model.js';
const records = [
  { clinicName: '샘플 피부과', contactName: '테스트담당', phone: '01012345678', address: '서울 강남구', status: 'new' },
  { clinicName: '<script>문자열병원', contactName: '다른 담당', phone: '021234567', address: '경기 성남시', status: 'quoted' },
];
test('search normalizes formatted phone and combines status filter', () => {
  assert.equal(filterEstimates(records, '010-1234-5678', 'all').length, 1);
  assert.equal(filterEstimates(records, '강남', 'quoted').length, 0);
  assert.equal(filterEstimates(records, '강남', 'new').length, 1);
  assert.equal(filterEstimates(records, '테스트담당', 'all').length, 1);
  assert.equal(filterEstimates(records, '', 'all').length, 2);
});
test('management changes accept known statuses and enforce notes limit', () => {
  assert.deepEqual(managementChanges('quoted', '견적 전달 완료'), { status: 'quoted', adminNotes: '견적 전달 완료' });
  assert.throws(() => managementChanges('__proto__', ''));
  assert.throws(() => managementChanges('new', '가'.repeat(5001)));
  assert.equal(managementChanges('new', '가'.repeat(5000)).adminNotes.length, 5000);
  assert.deepEqual(managementChanges('contracted', '계약 완료', '950000', 'exclusive'), { status: 'contracted', adminNotes: '계약 완료', contractAmount: 950000, contractVat: 'exclusive' });
  assert.deepEqual(managementChanges('contracted', '금액 삭제', '', 'unknown'), { status: 'contracted', adminNotes: '금액 삭제', contractAmount: null, contractVat: 'unknown' });
  assert.throws(() => managementChanges('contracted', '', '-100', 'unknown'));
  assert.throws(() => managementChanges('contracted', '', '950000', 'invalid'));
});
test('contract amount formatting and summary count only contracted records', () => {
  assert.equal(formatContractAmount(undefined), '금액 미입력');
  assert.equal(formatContractAmount(950000, 'exclusive'), '950,000원 (VAT 별도)');
  const summary = summarizeContractedAmount([
    { status: 'contracted', contractAmount: 950000 },
    { status: 'contracted' },
    { status: 'quoted', contractAmount: 500000 }
  ]);
  assert.deepEqual(summary, { total: 950000, priced: 1, contracted: 2 });
});
