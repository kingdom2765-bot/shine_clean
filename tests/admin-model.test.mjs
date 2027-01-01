import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  statuses,
  vatTypes,
  splitVatAmounts,
  summarizePayments,
  formatContractAmount,
  summarizeContractedAmount,
  filterEstimates,
  managementChanges,
} from '../admin-model.js';

const records = [
  { clinicName: '샘플 피부과', contactName: '테스트담당', phone: '01012345678', address: '서울 강남구', status: 'new' },
  { clinicName: '<script>문자열병원', contactName: '다른 담당', phone: '021234567', address: '경기 성남시', status: 'quoted' },
  { clinicName: '정산완료 치과', contactName: '김정산', phone: '01099998888', address: '서울 서초구', status: 'settled' },
];

test('statuses define 6 lifecycle stages including settled', () => {
  assert.deepEqual(Object.entries(statuses), [
    ['new', '신규'],
    ['consulting', '상담 중'],
    ['quoted', '견적 전달'],
    ['contracted', '계약 완료'],
    ['settled', '정산 완료'],
    ['closed', '종료'],
  ]);
  assert.deepEqual(Object.keys(vatTypes), ['unknown', 'exclusive', 'inclusive']);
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

test('splitVatAmounts computes 3-tier VAT and 50% settlement amounts', () => {
  assert.deepEqual(splitVatAmounts(4200000, 'exclusive'), {
    inclusive: 4620000,
    exclusive: 4200000,
    settlement: 2100000,
    known: true,
  });
  assert.deepEqual(splitVatAmounts(4620000, 'inclusive'), {
    inclusive: 4620000,
    exclusive: 4200000,
    settlement: 2100000,
    known: true,
  });
  assert.deepEqual(splitVatAmounts(1000000, 'inclusive'), {
    inclusive: 1000000,
    exclusive: 909091,
    settlement: 454546,
    known: true,
  });
  assert.deepEqual(splitVatAmounts(955, 'exclusive'), {
    inclusive: 1051,
    exclusive: 955,
    settlement: 478,
    known: true,
  });
  assert.deepEqual(splitVatAmounts(0, 'exclusive'), {
    inclusive: 0,
    exclusive: 0,
    settlement: 0,
    known: true,
  });
  assert.deepEqual(splitVatAmounts(0, 'inclusive'), {
    inclusive: 0,
    exclusive: 0,
    settlement: 0,
    known: true,
  });
  const unknownResult = { inclusive: null, exclusive: null, settlement: null, known: false };
  assert.deepEqual(splitVatAmounts(4200000, 'unknown'), unknownResult);
  assert.deepEqual(splitVatAmounts(4200000), unknownResult);
  assert.deepEqual(splitVatAmounts(4200000, '__proto__'), unknownResult);
  for (const invalid of [undefined, null, NaN, Infinity, -1, '4200000']) {
    assert.deepEqual(splitVatAmounts(invalid, 'exclusive'), unknownResult);
  }
});

test('summarizePayments tracks split payments, readyToSettle on full payment, overpayment and unknown VAT', () => {
  assert.deepEqual(summarizePayments(4200000, 'exclusive', []), {
    paidTotal: 0,
    remainingBalance: 2100000,
    overpaid: false,
    readyToSettle: false,
  });
  assert.deepEqual(
    summarizePayments(4200000, 'exclusive', [
      { date: '2027-01-01', amount: 1000000, memo: '1차 입금' },
      { date: '2027-01-05', amount: 500000, memo: '2차 입금' },
    ]),
    {
      paidTotal: 1500000,
      remainingBalance: 600000,
      overpaid: false,
      readyToSettle: false,
    },
  );
  assert.deepEqual(
    summarizePayments(4200000, 'exclusive', [
      { date: '2027-01-01', amount: 1000000, memo: '1차' },
      { date: '2027-01-10', amount: 1100000, memo: '잔금 완납' },
    ]),
    {
      paidTotal: 2100000,
      remainingBalance: 0,
      overpaid: false,
      readyToSettle: true,
    },
  );
  assert.deepEqual(
    summarizePayments(4620000, 'inclusive', [
      { date: '2027-01-01', amount: 1000000, memo: '1차' },
      { date: '2027-01-10', amount: 1300000, memo: '초과 입금' },
    ]),
    {
      paidTotal: 2300000,
      remainingBalance: -200000,
      overpaid: true,
      readyToSettle: true,
    },
  );
  assert.deepEqual(
    summarizePayments(4200000, 'unknown', [{ date: '2027-01-01', amount: 500000, memo: '선입금' }]),
    {
      paidTotal: 500000,
      remainingBalance: null,
      overpaid: false,
      readyToSettle: false,
    },
  );
  assert.deepEqual(summarizePayments(null, 'exclusive'), {
    paidTotal: 0,
    remainingBalance: null,
    overpaid: false,
    readyToSettle: false,
  });
  assert.deepEqual(summarizePayments(0, 'exclusive', []), {
    paidTotal: 0,
    remainingBalance: 0,
    overpaid: false,
    readyToSettle: false,
  });
});

test('managementChanges validates 6 statuses, notes, contractAmount, contractVat and settlementPayments', () => {
  assert.deepEqual(managementChanges('quoted', '견적 전달 완료'), { status: 'quoted', adminNotes: '견적 전달 완료' });
  assert.deepEqual(managementChanges('settled', '정산 완료 처리'), { status: 'settled', adminNotes: '정산 완료 처리' });
  assert.throws(() => managementChanges('__proto__', ''));
  assert.throws(() => managementChanges('new', '가'.repeat(5001)));
  assert.throws(() => managementChanges('new', null));
  assert.equal(managementChanges('new', '가'.repeat(5000)).adminNotes.length, 5000);
  assert.deepEqual(
    managementChanges('contracted', '계약 완료', '950000', 'exclusive'),
    { status: 'contracted', adminNotes: '계약 완료', contractAmount: 950000, contractVat: 'exclusive' },
  );
  assert.deepEqual(
    managementChanges('contracted', '금액 삭제', '', 'unknown'),
    { status: 'contracted', adminNotes: '금액 삭제', contractAmount: null, contractVat: 'unknown' },
  );
  assert.throws(() => managementChanges('contracted', '', '-100', 'unknown'));
  assert.throws(() => managementChanges('contracted', '', '1000000001', 'exclusive'));
  assert.throws(() => managementChanges('contracted', '', '950000.5', 'exclusive'));
  assert.throws(() => managementChanges('contracted', '', '950000', 'invalid'));

  const validPayments = [
    { date: '2027-01-02', amount: 1000000, memo: '1차 입금', ignoredExtra: 'drop' },
    { date: '2027-01-15', amount: 0, memo: '' },
    { date: '2027-01-20', amount: 1000000000, memo: '가'.repeat(200) },
    { date: '2027-01-25', amount: 500000 },
  ];
  assert.deepEqual(
    managementChanges('settled', '정산 완료', '4200000', 'exclusive', validPayments),
    {
      status: 'settled',
      adminNotes: '정산 완료',
      contractAmount: 4200000,
      contractVat: 'exclusive',
      settlementPayments: [
        { date: '2027-01-02', amount: 1000000, memo: '1차 입금' },
        { date: '2027-01-15', amount: 0, memo: '' },
        { date: '2027-01-20', amount: 1000000000, memo: '가'.repeat(200) },
        { date: '2027-01-25', amount: 500000, memo: '' },
      ],
    },
  );
  assert.deepEqual(
    managementChanges('contracted', '입금 초기화', '4200000', 'exclusive', []),
    {
      status: 'contracted',
      adminNotes: '입금 초기화',
      contractAmount: 4200000,
      contractVat: 'exclusive',
      settlementPayments: [],
    },
  );
  const fiftyPayments = Array.from({ length: 50 }, (_, index) => ({
    date: '2027-01-02',
    amount: index * 1000,
    memo: `${index + 1}회차`,
  }));
  assert.equal(
    managementChanges('contracted', '', '4200000', 'exclusive', fiftyPayments).settlementPayments.length,
    50,
  );

  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', null));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', 'invalid'));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [...fiftyPayments, { date: '2027-01-02', amount: 1000, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [null]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027/01/02', amount: 1000, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-02-30', amount: 1000, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '', amount: 1000, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: -1, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: 1000000001, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: 1000.5, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: NaN, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: '', memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: true, memo: '' }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: 1000, memo: '가'.repeat(201) }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: 1000, memo: 123 }]));
  assert.throws(() => managementChanges('contracted', '', '4200000', 'exclusive', [{ date: '2027-01-02', amount: 1000, memo: null }]));
});

test('formatContractAmount handles missing, unknown, exclusive and inclusive amounts', () => {
  assert.equal(formatContractAmount(undefined), '금액 미입력');
  assert.equal(formatContractAmount(950000), '950,000원');
  assert.equal(formatContractAmount(950000, 'unknown'), '950,000원');
  assert.equal(formatContractAmount(950000, 'exclusive'), '950,000원 (VAT 별도)');
  assert.equal(formatContractAmount(1100000, 'inclusive'), '1,100,000원 (VAT 포함)');
});

test('summarizeContractedAmount aggregates 3-tier VAT totals, settlement payments, per-record remaining and excludes unknown VAT', () => {
  const summary = summarizeContractedAmount([
    {
      status: 'contracted',
      contractAmount: 4200000,
      contractVat: 'exclusive',
      settlementPayments: [
        { date: '2027-01-01', amount: 1000000, memo: '1차' },
      ],
    },
    {
      status: 'settled',
      contractAmount: 2200000,
      contractVat: 'inclusive',
      settlementPayments: [
        { date: '2027-01-02', amount: 1200000, memo: '초과 완납' },
      ],
    },
    {
      status: 'contracted',
      contractAmount: 950000,
      contractVat: 'unknown',
    },
    {
      status: 'contracted',
    },
    {
      status: 'quoted',
      contractAmount: 700000,
      contractVat: 'exclusive',
      settlementPayments: [{ date: '2027-01-03', amount: 100000, memo: '무시 대상' }],
    },
    {
      status: 'closed',
      contractAmount: 800000,
      contractVat: 'exclusive',
    },
  ]);

  assert.deepEqual(summary, {
    total: 6200000,
    priced: 3,
    contracted: 4,
    supplyTotal: 6200000,
    inclusiveTotal: 6820000,
    settlementTotal: 3100000,
    paidTotal: 2200000,
    remainingTotal: 1100000,
    settledCount: 1,
    unsettledCount: 3,
    unknownVatCount: 1,
  });

  const unknownOnly = summarizeContractedAmount([
    { status: 'contracted', contractAmount: 950000 },
    { status: 'contracted' },
    { status: 'quoted', contractAmount: 500000 },
  ]);
  assert.deepEqual(unknownOnly, {
    total: 0,
    priced: 1,
    contracted: 2,
    supplyTotal: 0,
    inclusiveTotal: 0,
    settlementTotal: 0,
    paidTotal: 0,
    remainingTotal: 0,
    settledCount: 0,
    unsettledCount: 2,
    unknownVatCount: 1,
  });

  assert.deepEqual(summarizeContractedAmount([]), {
    total: 0,
    priced: 0,
    contracted: 0,
    supplyTotal: 0,
    inclusiveTotal: 0,
    settlementTotal: 0,
    paidTotal: 0,
    remainingTotal: 0,
    settledCount: 0,
    unsettledCount: 0,
    unknownVatCount: 0,
  });
});

test('firestore.rules allows all 6 statuses and settlementPayments list up to 50 items', async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(
    rules,
    /request\.resource\.data\.status in \['new', 'consulting', 'quoted', 'contracted', 'settled', 'closed'\]/,
  );
  assert.match(
    rules,
    /affectedKeys\(\)\.hasOnly\(\['status', 'adminNotes', 'contractAmount', 'contractVat', 'settlementPayments', 'updatedAt', 'updatedBy'\]\)/,
  );
  assert.match(rules, /request\.resource\.data\.contractVat in \['unknown', 'exclusive', 'inclusive'\]/);
  assert.match(
    rules,
    /request\.resource\.data\.settlementPayments is list && request\.resource\.data\.settlementPayments\.size\(\) <= 50/,
  );
});
