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

describe('POST /transactions:filter', () => {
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

  it('should handle the full example from the problem statement', async () => {
    const input = {
      q: [{ fixed: 0, start: '2023-07-01 00:00:00', end: '2023-07-31 23:59:59' }],
      p: [{ extra: 30, start: '2023-10-01 00:00:00', end: '2023-12-31 23:59:59' }],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      wage: 50000,
      transactions: [
        { date: '2023-02-28 15:49:20', amount: 375 },
        { date: '2023-07-15 10:30:00', amount: 620 },
        { date: '2023-10-12 20:15:30', amount: 250 },
        { date: '2023-10-12 20:15:30', amount: 250 },
        { date: '2023-12-17 08:09:45', amount: -480 }
      ]
    };

    const { status, body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(status, 200);

    assert.equal(body.invalid.length, 2);
    const dupInvalid = body.invalid.find(t => t.message === 'Duplicate transaction');
    assert.ok(dupInvalid);
    assert.equal(dupInvalid.amount, 250);

    const negInvalid = body.invalid.find(t => t.message === 'Negative amounts are not allowed');
    assert.ok(negInvalid);
    assert.equal(negInvalid.amount, -480);

    assert.equal(body.valid.length, 3);

    const txn375 = body.valid.find(t => t.amount === 375);
    assert.equal(txn375.ceiling, 400);
    assert.equal(txn375.remanent, 25);
    assert.equal(txn375.inKPeriod, true);

    const txn620 = body.valid.find(t => t.amount === 620);
    assert.equal(txn620.ceiling, 700);
    assert.equal(txn620.remanent, 0);

    const txn250 = body.valid.find(t => t.amount === 250);
    assert.equal(txn250.ceiling, 300);
    assert.equal(txn250.remanent, 80);
    assert.equal(txn250.inKPeriod, true);
  });

  it('should apply q period: replace remanent with fixed amount', async () => {
    const input = {
      q: [{ fixed: 10, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      wage: 50000,
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid[0].remanent, 10);
  });

  it('should apply p period: add extra to remanent', async () => {
    const input = {
      q: [],
      p: [{ extra: 20, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      wage: 50000,
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid[0].remanent, 70);
  });

  it('should apply q then p: replace remanent, then add extra', async () => {
    const input = {
      q: [{ fixed: 0, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      p: [{ extra: 25, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      k: [],
      wage: 50000,
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid[0].remanent, 25);
    assert.equal(body.valid[0].inKPeriod, false);
  });

  it('should handle multiple overlapping q periods: latest start wins', async () => {
    const input = {
      q: [
        { fixed: 100, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
        { fixed: 200, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' }
      ],
      p: [],
      k: [],
      wage: 50000,
      transactions: [
        { date: '2023-07-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid[0].remanent, 200);
  });

  it('should handle multiple p periods: sum all extras', async () => {
    const input = {
      q: [],
      p: [
        { extra: 10, start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' },
        { extra: 20, start: '2023-06-01 00:00:00', end: '2023-12-31 23:59:59' }
      ],
      k: [],
      wage: 50000,
      transactions: [
        { date: '2023-07-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid[0].remanent, 80);
  });

  it('should detect duplicates by date+amount, keep first', async () => {
    const input = {
      q: [],
      p: [],
      k: [],
      wage: 50000,
      transactions: [
        { date: '2023-01-01 00:00:00', amount: 100 },
        { date: '2023-01-01 00:00:00', amount: 100 },
        { date: '2023-01-01 00:00:00', amount: 100 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid.length, 1);
    assert.equal(body.invalid.length, 2);
    assert.equal(body.invalid[0].message, 'Duplicate transaction');
    assert.equal(body.invalid[1].message, 'Duplicate transaction');
  });

  it('should not treat same date but different amount as duplicate', async () => {
    const input = {
      q: [],
      p: [],
      k: [],
      wage: 50000,
      transactions: [
        { date: '2023-01-01 00:00:00', amount: 100 },
        { date: '2023-01-01 00:00:00', amount: 200 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:filter`, input);

    assert.equal(body.valid.length, 2);
    assert.equal(body.invalid.length, 0);
  });
});
