'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');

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
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const exampleInput = {
  age: 29,
  wage: 50000,
  inflation: 5.5,
  q: [{ fixed: 0, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }],
  p: [{ extra: 25, start: '2023-10-01 08:00:00', end: '2023-12-31 19:59:59' }],
  k: [
    { start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
    { start: '2023-03-01 00:00:00', end: '2023-11-31 23:59:59' }
  ],
  transactions: [
    { date: '2023-02-28 15:49:20', amount: 375 },
    { date: '2023-07-01 21:59:00', amount: 620 },
    { date: '2023-10-12 20:15:30', amount: 250 },
    { date: '2023-12-17 08:09:45', amount: 480 },
    { date: '2023-12-17 08:09:45', amount: -10 }
  ]
};

describe('POST /returns:nps', () => {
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

  it('should match the full example from the problem statement', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:nps`, exampleInput);

    assert.equal(status, 200);

    assert.equal(body.totalTransactionAmount, 1725);
    assert.equal(body.totalCeiling, 1900);

    assert.equal(body.savingsByDates.length, 2);

    const k0 = body.savingsByDates[0];
    assert.equal(k0.start, '2023-01-01 00:00:00');
    assert.equal(k0.end, '2023-12-31 23:59:59');
    assert.equal(k0.amount, 145);
    assert.equal(k0.profit, 86.88);
    assert.equal(k0.taxBenefit, 0);

    const k1 = body.savingsByDates[1];
    assert.equal(k1.start, '2023-03-01 00:00:00');
    assert.equal(k1.end, '2023-11-31 23:59:59');
    assert.equal(k1.amount, 75);
    assert.equal(k1.profit, 44.94);
    assert.equal(k1.taxBenefit, 0);
  });

  it('should calculate tax benefit for higher income', async () => {
    const input = {
      age: 30,
      wage: 200000,
      inflation: 5.0,
      q: [],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 50 }
      ]
    };

    const { body } = await request('POST', `${BASE}/returns:nps`, input);

    assert.equal(body.savingsByDates[0].taxBenefit, 15);
  });

  it('should use minimum 5 years for age >= 60', async () => {
    const input = {
      age: 65,
      wage: 50000,
      inflation: 5.0,
      q: [],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/returns:nps`, input);

    assert.ok(body.savingsByDates[0].profit > 0);
    assert.equal(body.savingsByDates[0].amount, 50);
  });

  it('should exclude negative and duplicate transactions', async () => {
    const input = {
      age: 29,
      wage: 50000,
      inflation: 5.0,
      q: [],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 },
        { date: '2023-06-15 12:00:00', amount: 250 },
        { date: '2023-07-15 12:00:00', amount: -100 }
      ]
    };

    const { body } = await request('POST', `${BASE}/returns:nps`, input);

    assert.equal(body.totalTransactionAmount, 250);
    assert.equal(body.totalCeiling, 300);
    assert.equal(body.savingsByDates[0].amount, 50);
  });
});

describe('POST /returns:index', () => {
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

  it('should calculate index fund returns with no tax benefit', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:index`, exampleInput);

    assert.equal(status, 200);
    assert.equal(body.totalTransactionAmount, 1725);
    assert.equal(body.totalCeiling, 1900);
    assert.equal(body.savingsByDates.length, 2);

    assert.equal(body.savingsByDates[0].amount, 145);
    assert.equal(body.savingsByDates[0].taxBenefit, 0);

    assert.ok(body.savingsByDates[0].profit > 86.88);
  });

  it('should handle empty transactions', async () => {
    const input = {
      age: 29,
      wage: 50000,
      inflation: 5.0,
      q: [],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      transactions: []
    };

    const { body } = await request('POST', `${BASE}/returns:index`, input);

    assert.equal(body.totalTransactionAmount, 0);
    assert.equal(body.totalCeiling, 0);
    assert.equal(body.savingsByDates[0].amount, 0);
    assert.equal(body.savingsByDates[0].profit, 0);
  });
});
