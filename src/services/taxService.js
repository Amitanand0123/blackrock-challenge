'use strict';

function calculateTax(income) {
  if (income <= 700000) return 0;

  let tax = 0;
  let remaining = income;

  if (remaining > 1500000) {
    tax += (remaining - 1500000) * 0.30;
    remaining = 1500000;
  }
  if (remaining > 1200000) {
    tax += (remaining - 1200000) * 0.20;
    remaining = 1200000;
  }
  if (remaining > 1000000) {
    tax += (remaining - 1000000) * 0.15;
    remaining = 1000000;
  }
  if (remaining > 700000) {
    tax += (remaining - 700000) * 0.10;
  }

  return tax;
}

function calculateTaxBenefit(investedAmount, annualIncome) {
  const npsDeduction = Math.min(investedAmount, annualIncome * 0.10, 200000);
  const taxBefore = calculateTax(annualIncome);
  const taxAfter = calculateTax(annualIncome - npsDeduction);
  return Math.round((taxBefore - taxAfter) * 100) / 100;
}

module.exports = {
  calculateTax,
  calculateTaxBenefit
};
