'use strict';

function lowerBound(sortedArr, target) {
  let lo = 0;
  let hi = sortedArr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedArr[mid].date < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function upperBound(sortedArr, target) {
  let lo = 0;
  let hi = sortedArr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedArr[mid].date <= target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function resolveQPeriod(date, qPeriods) {
  let best = null;
  let bestIndex = -1;

  for (let i = 0; i < qPeriods.length; i++) {
    const q = qPeriods[i];
    if (date >= q.start && date <= q.end) {
      if (
        best === null ||
        q.start > best.start ||
        (q.start === best.start && i < bestIndex)
      ) {
        best = q;
        bestIndex = i;
      }
    }
  }

  return best;
}

function sumPPeriodExtras(date, pPeriods) {
  let totalExtra = 0;
  for (const p of pPeriods) {
    if (date >= p.start && date <= p.end) {
      totalExtra += p.extra;
    }
  }
  return totalExtra;
}

function applyPeriodRules(baseRemanent, date, qPeriods, pPeriods) {
  let remanent = baseRemanent;

  const winningQ = resolveQPeriod(date, qPeriods);
  if (winningQ !== null) {
    remanent = winningQ.fixed;
  }

  remanent += sumPPeriodExtras(date, pPeriods);

  return remanent;
}

function isInAnyKPeriod(date, kPeriods) {
  for (const k of kPeriods) {
    if (date >= k.start && date <= k.end) {
      return true;
    }
  }
  return false;
}

function groupByKPeriods(transactions, kPeriods) {
  if (transactions.length === 0) {
    return kPeriods.map(k => ({ start: k.start, end: k.end, amount: 0 }));
  }

  const sorted = transactions.slice().sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    return 0;
  });

  const prefixSum = new Array(sorted.length + 1);
  prefixSum[0] = 0;
  for (let i = 0; i < sorted.length; i++) {
    prefixSum[i + 1] = prefixSum[i] + sorted[i].adjustedRemanent;
  }

  return kPeriods.map(k => {
    const lo = lowerBound(sorted, k.start);
    const hi = upperBound(sorted, k.end);
    const amount = prefixSum[hi] - prefixSum[lo];
    return { start: k.start, end: k.end, amount };
  });
}

module.exports = {
  resolveQPeriod,
  sumPPeriodExtras,
  applyPeriodRules,
  isInAnyKPeriod,
  groupByKPeriods
};
