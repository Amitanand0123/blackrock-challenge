'use strict';

function calculateCeiling(amount) {
  if (amount <= 0) return 0;
  return Math.ceil(amount / 100) * 100;
}

function parseExpenses(expenses) {
  return expenses.map(expense => {
    const ceiling = calculateCeiling(expense.amount);
    const remanent = ceiling - expense.amount;
    return {
      date: expense.date,
      amount: expense.amount,
      ceiling,
      remanent
    };
  });
}

function validateTransactions(transactions) {
  const valid = [];
  const invalid = [];

  for (const txn of transactions) {
    if (txn.amount < 0) {
      invalid.push({
        ...txn,
        message: 'Negative amounts are not allowed'
      });
    } else {
      valid.push({ ...txn });
    }
  }

  return { valid, invalid };
}

function detectDuplicates(transactions) {
  const valid = [];
  const invalid = [];
  const seen = new Set();

  for (const txn of transactions) {
    const key = `${txn.date}|${txn.amount}`;
    if (seen.has(key)) {
      invalid.push({
        date: txn.date,
        amount: txn.amount,
        message: 'Duplicate transaction'
      });
    } else {
      seen.add(key);
      valid.push(txn);
    }
  }

  return { valid, invalid };
}

module.exports = {
  calculateCeiling,
  parseExpenses,
  validateTransactions,
  detectDuplicates
};
