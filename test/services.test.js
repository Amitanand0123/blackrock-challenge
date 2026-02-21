'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { calculateCeiling, detectDuplicates } = require('../src/services/transactionService');
const { resolveQPeriod, sumPPeriodExtras, applyPeriodRules, isInAnyKPeriod, groupByKPeriods } = require('../src/services/periodService');
const { calculateTax, calculateTaxBenefit } = require('../src/services/taxService');
const { calculateInvestmentYears, compoundInterest, adjustForInflation } = require('../src/services/investmentService');

describe('calculateCeiling', () => {
  it('should round up non-multiples of 100', () => {
    assert.equal(calculateCeiling(250), 300);
    assert.equal(calculateCeiling(1), 100);
    assert.equal(calculateCeiling(99), 100);
    assert.equal(calculateCeiling(101), 200);
    assert.equal(calculateCeiling(1519), 1600);
  });

  it('should return same value for exact multiples of 100', () => {
    assert.equal(calculateCeiling(100), 100);
    assert.equal(calculateCeiling(300), 300);
    assert.equal(calculateCeiling(1000), 1000);
  });

  it('should return 0 for 0', () => {
    assert.equal(calculateCeiling(0), 0);
  });

  it('should handle floating point amounts', () => {
    assert.equal(calculateCeiling(250.5), 300);
    assert.equal(calculateCeiling(99.9), 100);
  });
});

describe('detectDuplicates', () => {
  it('should keep first, mark subsequent as duplicates', () => {
    const txns = [
      { date: '2023-01-01 00:00:00', amount: 100 },
      { date: '2023-01-01 00:00:00', amount: 100 },
      { date: '2023-01-01 00:00:00', amount: 100 }
    ];
    const { valid, invalid } = detectDuplicates(txns);
    assert.equal(valid.length, 1);
    assert.equal(invalid.length, 2);
  });

  it('should not flag different amounts as duplicates', () => {
    const txns = [
      { date: '2023-01-01 00:00:00', amount: 100 },
      { date: '2023-01-01 00:00:00', amount: 200 }
    ];
    const { valid, invalid } = detectDuplicates(txns);
    assert.equal(valid.length, 2);
    assert.equal(invalid.length, 0);
  });

  it('should not flag different dates as duplicates', () => {
    const txns = [
      { date: '2023-01-01 00:00:00', amount: 100 },
      { date: '2023-01-02 00:00:00', amount: 100 }
    ];
    const { valid, invalid } = detectDuplicates(txns);
    assert.equal(valid.length, 2);
    assert.equal(invalid.length, 0);
  });
});

describe('resolveQPeriod', () => {
  it('should return null if no match', () => {
    const qPeriods = [{ fixed: 0, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }];
    const result = resolveQPeriod('2023-01-15 12:00:00', qPeriods);
    assert.equal(result, null);
  });

  it('should return the matching q period', () => {
    const qPeriods = [{ fixed: 50, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }];
    const result = resolveQPeriod('2023-07-15 12:00:00', qPeriods);
    assert.equal(result.fixed, 50);
  });

  it('should pick the one with latest start date when multiple match', () => {
    const qPeriods = [
      { fixed: 100, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
      { fixed: 200, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' }
    ];
    const result = resolveQPeriod('2023-07-15 12:00:00', qPeriods);
    assert.equal(result.fixed, 200);
  });

  it('should pick the first in list when start dates tie', () => {
    const qPeriods = [
      { fixed: 100, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' },
      { fixed: 200, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' }
    ];
    const result = resolveQPeriod('2023-07-15 12:00:00', qPeriods);
    assert.equal(result.fixed, 100);
  });

  it('should include start and end dates (inclusive)', () => {
    const qPeriods = [{ fixed: 10, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }];
    assert.notEqual(resolveQPeriod('2023-07-01 00:00:00', qPeriods), null);
    assert.notEqual(resolveQPeriod('2023-07-31 23:59:59', qPeriods), null);
  });
});

describe('sumPPeriodExtras', () => {
  it('should return 0 when no match', () => {
    const pPeriods = [{ extra: 25, start: '2023-10-01 00:00:00', end: '2023-12-31 23:59:59' }];
    assert.equal(sumPPeriodExtras('2023-01-15 12:00:00', pPeriods), 0);
  });

  it('should sum all matching extras', () => {
    const pPeriods = [
      { extra: 10, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
      { extra: 20, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' }
    ];
    assert.equal(sumPPeriodExtras('2023-07-15 12:00:00', pPeriods), 30);
  });
});

describe('applyPeriodRules', () => {
  it('should replace with q, then add p', () => {
    const q = [{ fixed: 0, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }];
    const p = [{ extra: 25, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }];
    const result = applyPeriodRules(50, '2023-06-15 12:00:00', q, p);
    assert.equal(result, 25);
  });
});

describe('isInAnyKPeriod', () => {
  it('should return true when in range', () => {
    const k = [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }];
    assert.equal(isInAnyKPeriod('2023-06-15 12:00:00', k), true);
  });

  it('should return false when out of range', () => {
    const k = [{ start: '2023-03-01 00:00:00', end: '2023-06-30 23:59:59' }];
    assert.equal(isInAnyKPeriod('2023-01-15 12:00:00', k), false);
  });
});

describe('groupByKPeriods', () => {
  it('should group correctly across multiple k periods', () => {
    const txns = [
      { date: '2023-02-15 12:00:00', adjustedRemanent: 25 },
      { date: '2023-07-15 12:00:00', adjustedRemanent: 50 },
      { date: '2023-11-15 12:00:00', adjustedRemanent: 30 }
    ];
    const k = [
      { start: '2023-01-01 00:00:00', end: '2023-06-30 23:59:59' },
      { start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }
    ];
    const result = groupByKPeriods(txns, k);
    assert.equal(result[0].amount, 25);
    assert.equal(result[1].amount, 105);
  });
});

describe('calculateTax', () => {
  it('should return 0 for income <= 7L', () => {
    assert.equal(calculateTax(700000), 0);
    assert.equal(calculateTax(500000), 0);
    assert.equal(calculateTax(0), 0);
  });

  it('should calculate 10% slab correctly', () => {
    assert.equal(calculateTax(800000), 10000);
  });

  it('should calculate across multiple slabs', () => {
    assert.equal(calculateTax(1200000), 60000);
  });

  it('should calculate highest slab', () => {
    assert.equal(calculateTax(2000000), 270000);
  });
});

describe('calculateTaxBenefit', () => {
  it('should return 0 when income below 7L', () => {
    assert.equal(calculateTaxBenefit(1000, 600000), 0);
  });

  it('should calculate benefit in 10% slab', () => {
    assert.equal(calculateTaxBenefit(10000, 900000), 1000);
  });

  it('should cap deduction at 10% of income', () => {
    assert.equal(calculateTaxBenefit(500000, 800000), 8000);
  });

  it('should cap deduction at 200000', () => {
    const benefit = calculateTaxBenefit(500000, 5000000);
    assert.ok(benefit > 0);
  });
});

describe('calculateInvestmentYears', () => {
  it('should return 60 - age when age < 60', () => {
    assert.equal(calculateInvestmentYears(29), 31);
    assert.equal(calculateInvestmentYears(55), 5);
  });

  it('should return 5 for age >= 60', () => {
    assert.equal(calculateInvestmentYears(60), 5);
    assert.equal(calculateInvestmentYears(65), 5);
  });
});

describe('compoundInterest', () => {
  it('should calculate correctly', () => {
    const result = compoundInterest(100, 0.10, 1);
    assert.ok(Math.abs(result - 110) < 0.01);
  });

  it('should handle 0 principal', () => {
    assert.equal(compoundInterest(0, 0.10, 10), 0);
  });
});

describe('adjustForInflation', () => {
  it('should reduce value for positive inflation', () => {
    const result = adjustForInflation(100, 0.05, 1);
    assert.ok(Math.abs(result - 95.238) < 0.01);
  });

  it('should return same value for 0 inflation', () => {
    assert.equal(adjustForInflation(100, 0, 10), 100);
  });
});
