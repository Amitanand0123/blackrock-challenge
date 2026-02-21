'use strict';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

function isValidDate(str) {
  return typeof str === 'string' && DATE_REGEX.test(str);
}

function isValidNumber(val) {
  return typeof val === 'number' && !Number.isNaN(val) && Number.isFinite(val);
}

function validateTransaction(txn, index) {
  if (txn === null || txn === undefined || typeof txn !== 'object') {
    return `Transaction at index ${index} is not a valid object`;
  }
  if (!isValidDate(txn.date)) {
    return `Transaction at index ${index} has invalid date (expected "YYYY-MM-DD HH:mm:ss")`;
  }
  if (!isValidNumber(txn.amount)) {
    return `Transaction at index ${index} has invalid amount (expected a finite number)`;
  }
  return null;
}

function validatePeriod(period, type, index) {
  if (period === null || period === undefined || typeof period !== 'object') {
    return `${type} period at index ${index} is not a valid object`;
  }
  if (!isValidDate(period.start)) {
    return `${type} period at index ${index} has invalid start date (expected "YYYY-MM-DD HH:mm:ss")`;
  }
  if (!isValidDate(period.end)) {
    return `${type} period at index ${index} has invalid end date (expected "YYYY-MM-DD HH:mm:ss")`;
  }
  if (type === 'q' && !isValidNumber(period.fixed)) {
    return `q period at index ${index} has invalid fixed value (expected a finite number)`;
  }
  if (type === 'p' && !isValidNumber(period.extra)) {
    return `p period at index ${index} has invalid extra value (expected a finite number)`;
  }
  return null;
}

function validateTransactions(transactions) {
  if (!transactions || !Array.isArray(transactions)) {
    return 'transactions must be an array';
  }
  for (let i = 0; i < transactions.length; i++) {
    const err = validateTransaction(transactions[i], i);
    if (err) return err;
  }
  return null;
}

function validatePeriods(periods, type) {
  if (!Array.isArray(periods)) {
    return `${type} must be an array`;
  }
  for (let i = 0; i < periods.length; i++) {
    const err = validatePeriod(periods[i], type, i);
    if (err) return err;
  }
  return null;
}

function validateReturnsParams(params) {
  if (!isValidNumber(params.age) || params.age <= 0) {
    return 'age must be a positive number';
  }
  if (!isValidNumber(params.wage) || params.wage <= 0) {
    return 'wage must be a positive number';
  }
  if (!isValidNumber(params.inflation) || params.inflation < 0) {
    return 'inflation must be a non-negative number';
  }
  return null;
}

module.exports = {
  isValidDate,
  isValidNumber,
  validateTransaction,
  validatePeriod,
  validateTransactions,
  validatePeriods,
  validateReturnsParams
};
