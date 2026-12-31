import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  statuses,
  revenueStatuses,
  isRevenueStatus,
  calculateContractAmount,
  formatWon,
  formatContractAmount,
  formatContractBreakdown,
  summarizeAmountBucket,
  summarizeContractedAmount,
  filterEstimates,
  managementChanges,
} from '../admin-model.js';

const records = [
  { clinicName: '샘플 피부과', contactName: '테스트담당', phone: '01012345678', address: '서울 강남구', status: 'new' },
  { clinicName: '<script>문자열병원', contactName: '다른 담당', phone: '021234567', address: '경기 성남시', status: 'quoted' },
  { clinicName: '정산완료 치과', contactName: '김정산', phone: '01099998888', address: '서울 서초구', status: 'settled' },
];

test('statuses define 6 lifecycle stages including settled and revenue status helpers', () => {
  assert.deepEqual(Object.entries(statuses), [
    ['new', '신규'],
    ['consulting', '상담 중'],
    ['quoted', '견적 전달'],
    ['contracted', '계약 완료'],
    ['settled', '정산 완료'],
    ['closed', '종료'],
  ]);
  assert.deepEqual(revenueStatuses, ['contracted', 'settled']);
  assert.equal(isRevenueStatus('contracted'), true);
  assert.equal(isRevenueStatus('settled'), true);
  assert.equal(isRevenueStatus('quoted'), false);
  assert.equal(isRevenueStatus('closed'), false);
});

test('search normalizes formatted phone and combines status filter including settled', () => {
  assert.equal(filterEstimates(records, '010-1234-5678', 'all').length, 1);
  assert.equal(filterEstimates(records, '강남', 'quoted').length, 0);
  assert.equal(filterEstimates(records, '강남', 'new').length, 1);
  assert.equal(filterEstimates(records, '테스트담당', 'all').length, 1);
  assert.equal(filterEstimates(records, '', 'settled').length, 1);
  assert.equal(filterEstimates(records, '서초', 'settled').length, 1);
  assert.equal(filterEstimates(records, '', 'all').length, 3);
});

test('management changes accept all 6 statuses including settled and enforce notes/amount limits', () => {
  assert.deepEqual(managementChanges('quoted', '견적 전달 완료'), { status: 'quoted', adminNotes: '견적 전달 완료' });
  assert.deepEqual(managementChanges('settled', '정산 완료 처리'), { status: 'settled', adminNotes: '정산 완료 처리' });
  assert.deepEqual(
    managementChanges('settled', '세금계산서 발행 완료', '1100000', 'inclusive'),
    { status: 'settled', adminNotes: '세금계산서 발행 완료', contractAmount: 1100000, contractVat: 'inclusive' },
  );
  assert.throws(() => managementChanges('__proto__', ''));
  assert.throws(() => managementChanges('new', '가'.repeat(5001)));
  assert.throws(() => managementChanges('new', null));
  assert.equal(managementChanges('new', '가'.repeat(5000)).adminNotes.length, 5000);
  assert.deepEqual(
    managementChanges('contracted', '계약 완료', '950000', 'exclusive'),
    { status: 'contracted', adminNotes: '계약 완료', contractAmount: 950000, contractVat: 'exclusive' },
  );
  assert.deepEqual(
    managementChanges('contracted', '0원 계약', '0', 'exclusive'),
    { status: 'contracted', adminNotes: '0원 계약', contractAmount: 0, contractVat: 'exclusive' },
  );
  assert.deepEqual(
    managementChanges('contracted', '금액 삭제', '', 'unknown'),
    { status: 'contracted', adminNotes: '금액 삭제', contractAmount: null, contractVat: 'unknown' },
  );
  assert.throws(() => managementChanges('contracted', '', '-100', 'unknown'));
  assert.throws(() => managementChanges('contracted', '', '1000000001', 'exclusive'));
  assert.throws(() => managementChanges('contracted', '', '950000.5', 'exclusive'));
  assert.throws(() => managementChanges('contracted', '', '950000', 'invalid'));
});

test('3-tier VAT calculation computes supply, vat and total accurately for exclusive, inclusive and unknown', () => {
  assert.deepEqual(calculateContractAmount(950000, 'exclusive'), {
    entered: 950000, vatType: 'exclusive', vatConfirmed: true, supply: 950000, vat: 95000, total: 1045000,
  });
  assert.deepEqual(calculateContractAmount(955, 'exclusive'), {
    entered: 955, vatType: 'exclusive', vatConfirmed: true, supply: 955, vat: 96, total: 1051,
  });
  assert.deepEqual(calculateContractAmount(1100000, 'inclusive'), {
    entered: 1100000, vatType: 'inclusive', vatConfirmed: true, supply: 1000000, vat: 100000, total: 1100000,
  });
  assert.deepEqual(calculateContractAmount(3300000, 'inclusive'), {
    entered: 3300000, vatType: 'inclusive', vatConfirmed: true, supply: 3000000, vat: 300000, total: 3300000,
  });
  assert.deepEqual(calculateContractAmount(950000, 'inclusive'), {
    entered: 950000, vatType: 'inclusive', vatConfirmed: true, supply: 863636, vat: 86364, total: 950000,
  });
  assert.deepEqual(calculateContractAmount(1000000, 'inclusive'), {
    entered: 1000000, vatType: 'inclusive', vatConfirmed: true, supply: 909091, vat: 90909, total: 1000000,
  });
  assert.deepEqual(calculateContractAmount(0, 'exclusive'), {
    entered: 0, vatType: 'exclusive', vatConfirmed: true, supply: 0, vat: 0, total: 0,
  });
  assert.deepEqual(calculateContractAmount(0, 'inclusive'), {
    entered: 0, vatType: 'inclusive', vatConfirmed: true, supply: 0, vat: 0, total: 0,
  });
  assert.deepEqual(calculateContractAmount(950000, 'unknown'), {
    entered: 950000, vatType: 'unknown', vatConfirmed: false, supply: null, vat: null, total: null,
  });
  assert.deepEqual(calculateContractAmount(950000, '__proto__'), {
    entered: 950000, vatType: 'unknown', vatConfirmed: false, supply: null, vat: null, total: null,
  });
  for (const invalid of [undefined, null, NaN, Infinity, -1, '950000']) {
    assert.equal(calculateContractAmount(invalid, 'exclusive'), null);
  }
});

test('contract amount and 3-tier breakdown formatting handle all VAT states', () => {
  assert.equal(formatWon(undefined), '금액 미입력');
  assert.equal(formatWon(950000), '950,000원');
  assert.equal(formatContractAmount(undefined), '금액 미입력');
  assert.equal(formatContractAmount(950000), '950,000원');
  assert.equal(formatContractAmount(950000, 'exclusive'), '950,000원 (VAT 별도)');
  assert.equal(formatContractAmount(1100000, 'inclusive'), '1,100,000원 (VAT 포함)');
  assert.equal(formatContractBreakdown(undefined), '금액 미입력');
  assert.equal(formatContractBreakdown(950000, 'unknown'), '950,000원 (VAT 미확인)');
  assert.equal(formatContractBreakdown(950000, 'exclusive'), '공급가액 950,000원 · 부가세 95,000원 · 합계 1,045,000원');
  assert.equal(formatContractBreakdown(1100000, 'inclusive'), '공급가액 1,000,000원 · 부가세 100,000원 · 합계 1,100,000원');
});

test('summary counts contracted and settled records with 3-tier VAT totals and preserves legacy unknown compatibility', () => {
  const legacy = summarizeContractedAmount([
    { status: 'contracted', contractAmount: 950000 },
    { status: 'contracted' },
    { status: 'quoted', contractAmount: 500000 },
  ]);
  assert.equal(legacy.total, 950000);
  assert.equal(legacy.priced, 1);
  assert.equal(legacy.contracted, 2);
  assert.equal(legacy.unpriced, 1);
  assert.equal(legacy.unknownCount, 1);
  assert.equal(legacy.unknownAmount, 950000);
  assert.equal(legacy.supply, 0);
  assert.equal(legacy.vat, 0);
  assert.equal(legacy.gross, 0);

  const summary = summarizeContractedAmount([
    { status: 'contracted', contractAmount: 1000000, contractVat: 'exclusive' },
    { status: 'settled', contractAmount: 1100000, contractVat: 'inclusive' },
    { status: 'settled', contractAmount: 500000, contractVat: 'unknown' },
    { status: 'settled' },
    { status: 'quoted', contractAmount: 700000, contractVat: 'exclusive' },
    { status: 'closed', contractAmount: 800000, contractVat: 'exclusive' },
  ]);

  assert.deepEqual(summary.byStatus.contracted, {
    count: 1, priced: 1, unpriced: 0, confirmedCount: 1, unknownCount: 0,
    supply: 1000000, vat: 100000, gross: 1100000, unknownAmount: 0, enteredTotal: 1000000, total: 1100000,
  });
  assert.deepEqual(summary.byStatus.settled, {
    count: 3, priced: 2, unpriced: 1, confirmedCount: 1, unknownCount: 1,
    supply: 1000000, vat: 100000, gross: 1100000, unknownAmount: 500000, enteredTotal: 1600000, total: 1600000,
  });
  assert.equal(summary.contracted, 4);
  assert.equal(summary.contractedCount, 1);
  assert.equal(summary.settledCount, 3);
  assert.equal(summary.priced, 3);
  assert.equal(summary.unpriced, 1);
  assert.equal(summary.confirmedCount, 2);
  assert.equal(summary.unknownCount, 1);
  assert.equal(summary.supply, 2000000);
  assert.equal(summary.vat, 200000);
  assert.equal(summary.gross, 2200000);
  assert.equal(summary.unknownAmount, 500000);
  assert.equal(summary.enteredTotal, 2600000);
  assert.equal(summary.total, 2700000);
  assert.equal(summary.supply + summary.vat, summary.gross);
  assert.equal(summary.gross + summary.unknownAmount, summary.total);

  const emptyBucket = summarizeAmountBucket([]);
  assert.deepEqual(emptyBucket, {
    count: 0, priced: 0, unpriced: 0, confirmedCount: 0, unknownCount: 0,
    supply: 0, vat: 0, gross: 0, unknownAmount: 0, enteredTotal: 0, total: 0,
  });
});

test('firestore.rules allows all 6 estimate statuses including settled while preserving field constraints', async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(
    rules,
    /request\.resource\.data\.status in \['new', 'consulting', 'quoted', 'contracted', 'settled', 'closed'\]/,
  );
  assert.match(
    rules,
    /affectedKeys\(\)\.hasOnly\(\['status', 'adminNotes', 'contractAmount', 'contractVat', 'updatedAt', 'updatedBy'\]\)/,
  );
  assert.match(rules, /request\.resource\.data\.contractVat in \['unknown', 'exclusive', 'inclusive'\]/);
});
