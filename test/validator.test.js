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

describe('POST /transactions:validator', () => {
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

  it('should separate valid and invalid transactions (negative amounts)', async () => {
    const input = {
      wage: 50000,
      transactions: [
        { date: '2023-01-15 10:30:00', amount: 2000, ceiling: 300, remanent: 50 },
        { date: '2023-03-20 14:45:00', amount: 3500, ceiling: 400, remanent: 70 },
        { date: '2023-06-10 09:15:00', amount: 1500, ceiling: 200, remanent: 30 },
        { date: '2023-07-10 09:15:00', amount: -250, ceiling: 200, remanent: 30 }
      ]
    };

    const { status, body } = await request('POST', `${BASE}/transactions:validator`, input);

    assert.equal(status, 200);
    assert.equal(body.valid.length, 3);
    assert.equal(body.invalid.length, 1);
    assert.equal(body.invalid[0].message, 'Negative amounts are not allowed');
    assert.equal(body.invalid[0].amount, -250);
  });

  it('should accept zero amount as valid', async () => {
    const input = {
      wage: 50000,
      transactions: [
        { date: '2023-01-01 00:00:00', amount: 0, ceiling: 0, remanent: 0 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:validator`, input);
    assert.equal(body.valid.length, 1);
    assert.equal(body.invalid.length, 0);
  });

  it('should handle all valid transactions', async () => {
    const input = {
      wage: 50000,
      transactions: [
        { date: '2023-01-01 00:00:00', amount: 100, ceiling: 100, remanent: 0 },
        { date: '2023-02-01 00:00:00', amount: 200, ceiling: 200, remanent: 0 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:validator`, input);
    assert.equal(body.valid.length, 2);
    assert.equal(body.invalid.length, 0);
  });

  it('should handle all invalid transactions', async () => {
    const input = {
      wage: 50000,
      transactions: [
        { date: '2023-01-01 00:00:00', amount: -100, ceiling: 100, remanent: 0 },
        { date: '2023-02-01 00:00:00', amount: -200, ceiling: 200, remanent: 0 }
      ]
    };

    const { body } = await request('POST', `${BASE}/transactions:validator`, input);
    assert.equal(body.valid.length, 0);
    assert.equal(body.invalid.length, 2);
  });
});
