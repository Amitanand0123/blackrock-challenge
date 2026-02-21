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

describe('POST /transactions:parse', () => {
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

  it('should parse expenses into transactions with ceiling and remanent', async () => {
    const input = [
      { date: '2023-10-12 20:15:30', amount: 250 },
      { date: '2023-02-28 15:49:20', amount: 375 },
      { date: '2023-07-01 21:59:00', amount: 620 },
      { date: '2023-12-17 08:09:45', amount: 480 }
    ];

    const { status, body } = await request('POST', `${BASE}/transactions:parse`, input);

    assert.equal(status, 200);
    assert.equal(body.length, 4);

    assert.deepStrictEqual(body[0], { date: '2023-10-12 20:15:30', amount: 250, ceiling: 300, remanent: 50 });
    assert.deepStrictEqual(body[1], { date: '2023-02-28 15:49:20', amount: 375, ceiling: 400, remanent: 25 });
    assert.deepStrictEqual(body[2], { date: '2023-07-01 21:59:00', amount: 620, ceiling: 700, remanent: 80 });
    assert.deepStrictEqual(body[3], { date: '2023-12-17 08:09:45', amount: 480, ceiling: 500, remanent: 20 });
  });

  it('should handle exact multiples of 100 (remanent = 0)', async () => {
    const input = [{ date: '2023-01-01 00:00:00', amount: 300 }];
    const { body } = await request('POST', `${BASE}/transactions:parse`, input);

    assert.equal(body[0].ceiling, 300);
    assert.equal(body[0].remanent, 0);
  });

  it('should handle zero amount', async () => {
    const input = [{ date: '2023-01-01 00:00:00', amount: 0 }];
    const { body } = await request('POST', `${BASE}/transactions:parse`, input);

    assert.equal(body[0].ceiling, 0);
    assert.equal(body[0].remanent, 0);
  });

  it('should handle empty array', async () => {
    const { status, body } = await request('POST', `${BASE}/transactions:parse`, []);
    assert.equal(status, 200);
    assert.deepStrictEqual(body, []);
  });

  it('should handle floating point amounts', async () => {
    const input = [{ date: '2023-01-01 00:00:00', amount: 250.5 }];
    const { body } = await request('POST', `${BASE}/transactions:parse`, input);

    assert.equal(body[0].ceiling, 300);
    assert.ok(Math.abs(body[0].remanent - 49.5) < 0.001);
  });
});
