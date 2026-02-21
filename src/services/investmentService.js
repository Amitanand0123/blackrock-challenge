'use strict';

const NPS_RATE = 0.0711;
const INDEX_RATE = 0.1449;
const RETIREMENT_AGE = 60;
const MIN_INVEST_YEARS = 5;

function calculateInvestmentYears(age) {
  const years = RETIREMENT_AGE - age;
  return years > MIN_INVEST_YEARS ? years : MIN_INVEST_YEARS;
}

function compoundInterest(principal, rate, years) {
  return principal * Math.pow(1 + rate, years);
}

function adjustForInflation(amount, inflationRate, years) {
  return amount / Math.pow(1 + inflationRate, years);
}

function calculateReturns(principal, fundType, age, inflation, annualIncome) {
  const rate = fundType === 'nps' ? NPS_RATE : INDEX_RATE;
  const years = calculateInvestmentYears(age);
  const inflationRate = inflation / 100;

  const nominalValue = compoundInterest(principal, rate, years);

  const realValue = adjustForInflation(nominalValue, inflationRate, years);

  const profit = Math.round((realValue - principal) * 100) / 100;

  let taxBenefit = 0;
  if (fundType === 'nps') {
    const { calculateTaxBenefit } = require('./taxService');
    taxBenefit = calculateTaxBenefit(principal, annualIncome);
  }

  return { profit, taxBenefit };
}

module.exports = {
  calculateInvestmentYears,
  compoundInterest,
  adjustForInflation,
  calculateReturns,
  NPS_RATE,
  INDEX_RATE
};
