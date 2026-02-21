'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');

const {
  isValidDate,
  isValidNumber,
  validateTransaction,
  validatePeriod
} = require('../src/services/validationService');

const BASE = '/blackrock/challenge/v1';
let server;
let port;

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port,
      path,
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

describe('isValidDate', () => {
  it('should accept valid YYYY-MM-DD HH:mm:ss format', () => {
    assert.equal(isValidDate('2023-01-15 10:30:00'), true);
    assert.equal(isValidDate('2023-12-31 23:59:59'), true);
  });

  it('should reject invalid formats', () => {
    assert.equal(isValidDate('2023/01/01'), false);
    assert.equal(isValidDate('2023-01-01'), false);
    assert.equal(isValidDate('not a date'), false);
    assert.equal(isValidDate(''), false);
  });

  it('should reject non-string types', () => {
    assert.equal(isValidDate(null), false);
    assert.equal(isValidDate(undefined), false);
    assert.equal(isValidDate(12345), false);
    assert.equal(isValidDate({}), false);
  });
});

describe('isValidNumber', () => {
  it('should accept valid finite numbers', () => {
    assert.equal(isValidNumber(100), true);
    assert.equal(isValidNumber(0), true);
    assert.equal(isValidNumber(-50), true);
    assert.equal(isValidNumber(3.14), true);
  });

  it('should reject NaN, Infinity, and non-numbers', () => {
    assert.equal(isValidNumber(NaN), false);
    assert.equal(isValidNumber(Infinity), false);
    assert.equal(isValidNumber(-Infinity), false);
    assert.equal(isValidNumber('100'), false);
    assert.equal(isValidNumber(null), false);
    assert.equal(isValidNumber(undefined), false);
  });
});

describe('validateTransaction', () => {
  it('should return null for valid transaction', () => {
    assert.equal(validateTransaction({ date: '2023-01-01 00:00:00', amount: 100 }, 0), null);
  });

  it('should reject missing date', () => {
    const err = validateTransaction({ amount: 100 }, 0);
    assert.ok(err);
    assert.ok(err.includes('invalid date'));
  });

  it('should reject missing amount', () => {
    const err = validateTransaction({ date: '2023-01-01 00:00:00' }, 0);
    assert.ok(err);
    assert.ok(err.includes('invalid amount'));
  });

  it('should reject null transaction', () => {
    const err = validateTransaction(null, 0);
    assert.ok(err);
    assert.ok(err.includes('not a valid object'));
  });

  it('should reject NaN amount', () => {
    const err = validateTransaction({ date: '2023-01-01 00:00:00', amount: NaN }, 0);
    assert.ok(err);
    assert.ok(err.includes('invalid amount'));
  });
});

describe('validatePeriod', () => {
  it('should return null for valid q period', () => {
    assert.equal(validatePeriod({ fixed: 0, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }, 'q', 0), null);
  });

  it('should reject q period without fixed', () => {
    const err = validatePeriod({ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }, 'q', 0);
    assert.ok(err);
    assert.ok(err.includes('invalid fixed'));
  });

  it('should reject p period without extra', () => {
    const err = validatePeriod({ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }, 'p', 0);
    assert.ok(err);
    assert.ok(err.includes('invalid extra'));
  });

  it('should reject period without start date', () => {
    const err = validatePeriod({ end: '2023-12-31 23:59:59' }, 'k', 0);
    assert.ok(err);
    assert.ok(err.includes('invalid start'));
  });

  it('should reject period with malformed dates', () => {
    const err = validatePeriod({ start: '2023/01/01', end: '2023-12-31 23:59:59' }, 'k', 0);
    assert.ok(err);
    assert.ok(err.includes('invalid start'));
  });
});

describe('POST /transactions:parse - validation', () => {
  before((_, done) => {
    app.set('startTime', Date.now());
    server = app.listen(0, () => {
      port = server.address().port;
      done();
    });
  });

  after((_, done) => {
    server.close(done);
  });

  it('should return 400 for missing date field', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, [
      { amount: 100 }
    ]);
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid date'));
  });

  it('should return 400 for missing amount field', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, [
      { date: '2023-01-01 00:00:00' }
    ]);
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid amount'));
  });

  it('should return 400 for malformed date', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, [
      { date: '2023/01/01 00:00:00', amount: 100 }
    ]);
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid date'));
  });

  it('should return 400 for non-numeric amount', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, [
      { date: '2023-01-01 00:00:00', amount: 'abc' }
    ]);
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid amount'));
  });

  it('should return 400 for null in array', async () => {
    const { status } = await request('POST', `${BASE}/transactions:parse`, [null]);
    assert.equal(status, 400);
  });
});

describe('POST /transactions:filter - validation', () => {
  before((_, done) => {
    if (!server || !server.listening) {
      app.set('startTime', Date.now());
      server = app.listen(0, () => {
        port = server.address().port;
        done();
      });
    } else {
      done();
    }
  });

  after((_, done) => {
    server.close(done);
  });

  it('should return 400 for invalid q period (missing fixed)', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:filter`, {
      q: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      p: [],
      k: [],
      wage: 50000,
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid fixed'));
  });

  it('should return 400 for invalid p period (missing extra)', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:filter`, {
      q: [],
      p: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      k: [],
      wage: 50000,
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid extra'));
  });

  it('should return 400 for invalid k period (malformed date)', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:filter`, {
      q: [],
      p: [],
      k: [{ start: 'bad-date', end: '2023-12-31 23:59:59' }],
      wage: 50000,
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('invalid start'));
  });

  it('should return 400 for transaction with missing fields', async () => {
    const { status } = await request('POST', `${BASE}/transactions:filter`, {
      q: [],
      p: [],
      k: [],
      wage: 50000,
      transactions: [{ date: '2023-06-15 12:00:00' }]
    });
    assert.equal(status, 400);
  });
});

describe('POST /returns:nps - validation', () => {
  before((_, done) => {
    if (!server || !server.listening) {
      app.set('startTime', Date.now());
      server = app.listen(0, () => {
        port = server.address().port;
        done();
      });
    } else {
      done();
    }
  });

  after((_, done) => {
    server.close(done);
  });

  it('should return 400 for missing age', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:nps`, {
      wage: 50000,
      inflation: 5.5,
      q: [], p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('age'));
  });

  it('should return 400 for missing wage', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:nps`, {
      age: 29,
      inflation: 5.5,
      q: [], p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('wage'));
  });

  it('should return 400 for negative inflation', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:nps`, {
      age: 29,
      wage: 50000,
      inflation: -5,
      q: [], p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
    assert.ok(body.error.includes('inflation'));
  });

  it('should return 400 for string amount in transaction', async () => {
    const { status } = await request('POST', `${BASE}/returns:nps`, {
      age: 29,
      wage: 50000,
      inflation: 5.5,
      q: [], p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: '250' }]
    });
    assert.equal(status, 400);
  });

  it('should return 400 for invalid q period in returns', async () => {
    const { status } = await request('POST', `${BASE}/returns:nps`, {
      age: 29,
      wage: 50000,
      inflation: 5.5,
      q: [{ start: '2023-01-01 00:00:00' }],
      p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });
    assert.equal(status, 400);
  });
});

describe('Large input handling', () => {
  before((_, done) => {
    if (!server || !server.listening) {
      app.set('startTime', Date.now());
      server = app.listen(0, () => {
        port = server.address().port;
        done();
      });
    } else {
      done();
    }
  });

  after((_, done) => {
    server.close(done);
  });

  it('should handle 10,000 transactions in parse within 2 seconds', async () => {
    const expenses = [];
    for (let i = 0; i < 10000; i++) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      expenses.push({ date: `2023-${month}-${day} 12:00:00`, amount: (i % 500) + 1 });
    }

    const start = Date.now();
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, expenses);
    const elapsed = Date.now() - start;

    assert.equal(status, 200);
    assert.equal(body.length, 10000);
    assert.ok(elapsed < 2000, `Took ${elapsed}ms, expected < 2000ms`);
  });

  it('should handle 10,000 transactions in filter with multiple periods', async () => {
    const transactions = [];
    for (let i = 0; i < 9990; i++) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      transactions.push({ date: `2023-${month}-${day} 12:00:00`, amount: (i % 500) + 1 });
    }
    transactions.push({ date: '2023-06-15 12:00:00', amount: -100 });
    transactions.push({ date: '2023-01-01 12:00:00', amount: 1 });
    transactions.push({ date: '2023-01-01 12:00:00', amount: 1 });

    const input = {
      q: [
        { fixed: 10, start: '2023-01-01 00:00:00', end: '2023-03-31 23:59:59' },
        { fixed: 20, start: '2023-04-01 00:00:00', end: '2023-06-30 23:59:59' }
      ],
      p: [
        { extra: 5, start: '2023-01-01 00:00:00', end: '2023-06-30 23:59:59' },
        { extra: 10, start: '2023-07-01 00:00:00', end: '2023-12-31 23:59:59' }
      ],
      k: [
        { start: '2023-01-01 00:00:00', end: '2023-06-30 23:59:59' },
        { start: '2023-07-01 00:00:00', end: '2023-12-31 23:59:59' },
        { start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }
      ],
      wage: 50000,
      transactions
    };

    const start = Date.now();
    const { status, body } = await request('POST', `${BASE}/transactions:filter`, input);
    const elapsed = Date.now() - start;

    assert.equal(status, 200);
    assert.ok(body.valid.length > 0);
    assert.ok(body.invalid.length > 0);
    assert.ok(elapsed < 3000, `Took ${elapsed}ms, expected < 3000ms`);
  });

  it('should handle 10,000 transactions in returns:nps', async () => {
    const transactions = [];
    for (let i = 0; i < 10000; i++) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      transactions.push({ date: `2023-${month}-${day} 12:00:00`, amount: (i % 500) + 1 });
    }

    const input = {
      age: 29,
      wage: 50000,
      inflation: 5.5,
      q: [{ fixed: 0, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }],
      p: [{ extra: 25, start: '2023-10-01 00:00:00', end: '2023-12-31 23:59:59' }],
      k: [
        { start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
        { start: '2023-03-01 00:00:00', end: '2023-11-30 23:59:59' }
      ],
      transactions
    };

    const start = Date.now();
    const { status, body } = await request('POST', `${BASE}/returns:nps`, input);
    const elapsed = Date.now() - start;

    assert.equal(status, 200);
    assert.equal(body.savingsByDates.length, 2);
    assert.ok(body.totalTransactionAmount > 0);
    assert.ok(elapsed < 3000, `Took ${elapsed}ms, expected < 3000ms`);
  });
});
