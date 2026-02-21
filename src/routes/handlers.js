'use strict';

const {
  parseExpenses,
  validateTransactions,
  detectDuplicates,
  calculateCeiling
} = require('../services/transactionService');

const {
  applyPeriodRules,
  isInAnyKPeriod,
  groupByKPeriods
} = require('../services/periodService');

const { calculateReturns } = require('../services/investmentService');

const {
  validateTransactions: validateTxnFields,
  validatePeriods,
  validateReturnsParams
} = require('../services/validationService');

function handleParse(req, res) {
  const expenses = req.body;

  if (!Array.isArray(expenses)) {
    return res.status(400).json({ error: 'Input must be an array of expenses' });
  }

  const fieldErr = validateTxnFields(expenses);
  if (fieldErr) {
    return res.status(400).json({ error: fieldErr });
  }

  const transactions = parseExpenses(expenses);
  return res.json(transactions);
}

function handleValidator(req, res) {
  const { wage, transactions } = req.body;

  if (!transactions || !Array.isArray(transactions)) {
    return res.status(400).json({ error: 'transactions must be an array' });
  }

  const { valid, invalid } = validateTransactions(transactions);
  return res.json({ valid, invalid });
}

function handleFilter(req, res) {
  const {
    q: qPeriods = [],
    p: pPeriods = [],
    k: kPeriods = [],
    wage,
    transactions
  } = req.body;

  if (!transactions || !Array.isArray(transactions)) {
    return res.status(400).json({ error: 'transactions must be an array' });
  }

  const txnErr = validateTxnFields(transactions);
  if (txnErr) return res.status(400).json({ error: txnErr });

  const qErr = validatePeriods(qPeriods, 'q');
  if (qErr) return res.status(400).json({ error: qErr });

  const pErr = validatePeriods(pPeriods, 'p');
  if (pErr) return res.status(400).json({ error: pErr });

  const kErr = validatePeriods(kPeriods, 'k');
  if (kErr) return res.status(400).json({ error: kErr });

  const allInvalid = [];

  const nonNegative = [];
  for (const txn of transactions) {
    if (txn.amount < 0) {
      allInvalid.push({
        date: txn.date,
        amount: txn.amount,
        message: 'Negative amounts are not allowed'
      });
    } else {
      nonNegative.push(txn);
    }
  }

  const { valid: uniqueTxns, invalid: duplicates } = detectDuplicates(nonNegative);
  allInvalid.push(...duplicates);

  const validOutput = [];
  for (const txn of uniqueTxns) {
    const ceiling = calculateCeiling(txn.amount);
    const baseRemanent = ceiling - txn.amount;

    const adjustedRemanent = applyPeriodRules(baseRemanent, txn.date, qPeriods, pPeriods);

    const inKPeriod = isInAnyKPeriod(txn.date, kPeriods);

    validOutput.push({
      date: txn.date,
      amount: txn.amount,
      ceiling,
      remanent: adjustedRemanent,
      inKPeriod
    });
  }

  return res.json({ valid: validOutput, invalid: allInvalid });
}

function handleReturns(fundType) {
  return function (req, res) {
    const {
      age,
      wage,
      inflation,
      q: qPeriods = [],
      p: pPeriods = [],
      k: kPeriods = [],
      transactions
    } = req.body;

    if (!transactions || !Array.isArray(transactions)) {
      return res.status(400).json({ error: 'transactions must be an array' });
    }

    const paramsErr = validateReturnsParams({ age, wage, inflation });
    if (paramsErr) return res.status(400).json({ error: paramsErr });

    const txnErr = validateTxnFields(transactions);
    if (txnErr) return res.status(400).json({ error: txnErr });

    const qErr = validatePeriods(qPeriods, 'q');
    if (qErr) return res.status(400).json({ error: qErr });

    const pErr = validatePeriods(pPeriods, 'p');
    if (pErr) return res.status(400).json({ error: pErr });

    const kErr = validatePeriods(kPeriods, 'k');
    if (kErr) return res.status(400).json({ error: kErr });

    const annualIncome = wage * 12;

    const nonNegative = [];
    for (const txn of transactions) {
      if (txn.amount >= 0) {
        nonNegative.push(txn);
      }
    }

    const { valid: validTxns } = detectDuplicates(nonNegative);

    let totalTransactionAmount = 0;
    let totalCeiling = 0;
    const enrichedTxns = [];

    for (const txn of validTxns) {
      const ceiling = calculateCeiling(txn.amount);
      const baseRemanent = ceiling - txn.amount;
      const adjustedRemanent = applyPeriodRules(baseRemanent, txn.date, qPeriods, pPeriods);

      totalTransactionAmount += txn.amount;
      totalCeiling += ceiling;

      enrichedTxns.push({
        date: txn.date,
        amount: txn.amount,
        ceiling,
        adjustedRemanent
      });
    }

    const kGrouped = groupByKPeriods(enrichedTxns, kPeriods);

    const savingsByDates = kGrouped.map(group => {
      const { profit, taxBenefit } = calculateReturns(
        group.amount,
        fundType,
        age,
        inflation,
        annualIncome
      );

      return {
        start: group.start,
        end: group.end,
        amount: group.amount,
        profit,
        taxBenefit
      };
    });

    return res.json({
      totalTransactionAmount,
      totalCeiling,
      savingsByDates
    });
  };
}

function handleCompare(req, res) {
  const {
    age,
    wage,
    inflation,
    q: qPeriods = [],
    p: pPeriods = [],
    k: kPeriods = [],
    transactions
  } = req.body;

  if (!transactions || !Array.isArray(transactions)) {
    return res.status(400).json({ error: 'transactions must be an array' });
  }

  const paramsErr = validateReturnsParams({ age, wage, inflation });
  if (paramsErr) return res.status(400).json({ error: paramsErr });

  const txnErr = validateTxnFields(transactions);
  if (txnErr) return res.status(400).json({ error: txnErr });

  const qErr = validatePeriods(qPeriods, 'q');
  if (qErr) return res.status(400).json({ error: qErr });

  const pErr = validatePeriods(pPeriods, 'p');
  if (pErr) return res.status(400).json({ error: pErr });

  const kErr = validatePeriods(kPeriods, 'k');
  if (kErr) return res.status(400).json({ error: kErr });

  const annualIncome = wage * 12;

  const nonNegative = [];
  for (const txn of transactions) {
    if (txn.amount >= 0) {
      nonNegative.push(txn);
    }
  }

  const { valid: validTxns } = detectDuplicates(nonNegative);

  let totalTransactionAmount = 0;
  let totalCeiling = 0;
  const enrichedTxns = [];

  for (const txn of validTxns) {
    const ceiling = calculateCeiling(txn.amount);
    const baseRemanent = ceiling - txn.amount;
    const adjustedRemanent = applyPeriodRules(baseRemanent, txn.date, qPeriods, pPeriods);

    totalTransactionAmount += txn.amount;
    totalCeiling += ceiling;

    enrichedTxns.push({
      date: txn.date,
      amount: txn.amount,
      ceiling,
      adjustedRemanent
    });
  }

  const kGrouped = groupByKPeriods(enrichedTxns, kPeriods);

  const nps = kGrouped.map(group => {
    const { profit, taxBenefit } = calculateReturns(group.amount, 'nps', age, inflation, annualIncome);
    return { start: group.start, end: group.end, amount: group.amount, profit, taxBenefit };
  });

  const index = kGrouped.map(group => {
    const { profit, taxBenefit } = calculateReturns(group.amount, 'index', age, inflation, annualIncome);
    return { start: group.start, end: group.end, amount: group.amount, profit, taxBenefit };
  });

  const npsTotalProfit = nps.reduce((s, g) => s + g.profit, 0);
  const npsTotalTaxBenefit = nps.reduce((s, g) => s + g.taxBenefit, 0);
  const indexTotalProfit = index.reduce((s, g) => s + g.profit, 0);

  return res.json({
    totalTransactionAmount,
    totalCeiling,
    nps: {
      savingsByDates: nps,
      totalProfit: Math.round(npsTotalProfit * 100) / 100,
      totalTaxBenefit: Math.round(npsTotalTaxBenefit * 100) / 100
    },
    index: {
      savingsByDates: index,
      totalProfit: Math.round(indexTotalProfit * 100) / 100,
      totalTaxBenefit: 0
    },
    recommendation: indexTotalProfit > (npsTotalProfit + npsTotalTaxBenefit) ? 'index' : 'nps'
  });
}

function handlePerformance(req, res) {
  const startTime = req.app.get('startTime');
  const uptimeMs = Date.now() - startTime;

  const d = new Date(uptimeMs);
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const seconds = String(d.getUTCSeconds()).padStart(2, '0');
  const millis = String(d.getUTCMilliseconds()).padStart(3, '0');
  const timeStr = `1970-01-01 ${hours}:${minutes}:${seconds}.${millis}`;

  const memoryUsage = process.memoryUsage();
  const memoryMB = (memoryUsage.heapUsed / (1024 * 1024)).toFixed(2);

  const os = require('os');
  const threads = os.cpus().length;

  return res.json({
    time: timeStr,
    memory: memoryMB,
    threads
  });
}

module.exports = {
  handleParse,
  handleValidator,
  handleFilter,
  handleReturns,
  handleCompare,
  handlePerformance
};
