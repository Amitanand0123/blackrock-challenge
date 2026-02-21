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
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

describe('GET /health', () => {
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

  it('should return healthy status with uptime and timestamp', async () => {
    const { status, body } = await request('GET', `${BASE}/health`);

    assert.equal(status, 200);
    assert.equal(body.status, 'healthy');
    assert.ok(typeof body.uptime === 'number');
    assert.ok(body.uptime >= 0);
    assert.ok(typeof body.timestamp === 'string');
    assert.ok(body.timestamp.includes('T'));
  });
});

describe('Security headers (helmet)', () => {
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

  it('should include security headers in response', async () => {
    const { headers } = await request('GET', `${BASE}/health`);

    assert.ok(headers['x-content-type-options']);
    assert.equal(headers['x-content-type-options'], 'nosniff');
  });
});

describe('Global error handler', () => {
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

  it('should return 404 for unknown endpoints', async () => {
    const { status, body } = await request('GET', `${BASE}/unknown`);

    assert.equal(status, 404);
    assert.equal(body.error, 'Endpoint not found');
  });

  it('should return 400 for malformed JSON body', async () => {
    const { status } = await new Promise((resolve, reject) => {
      const options = {
        hostname: 'localhost',
        port,
        path: `${BASE}/transactions:parse`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      };
      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ status: res.statusCode }));
      });
      req.on('error', reject);
      req.write('{bad json}');
      req.end();
    });

    assert.equal(status, 400);
  });
});

describe('POST /returns:compare', () => {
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

  it('should return NPS and Index side-by-side with recommendation', async () => {
    const input = {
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

    const { status, body } = await request('POST', `${BASE}/returns:compare`, input);

    assert.equal(status, 200);

    assert.equal(body.totalTransactionAmount, 1725);
    assert.equal(body.totalCeiling, 1900);

    assert.ok(body.nps);
    assert.ok(body.index);
    assert.ok(body.recommendation);

    assert.equal(body.nps.savingsByDates.length, 2);
    assert.equal(body.index.savingsByDates.length, 2);

    assert.equal(body.nps.savingsByDates[0].amount, 145);
    assert.equal(body.index.savingsByDates[0].amount, 145);

    assert.ok(body.index.savingsByDates[0].profit > body.nps.savingsByDates[0].profit);

    assert.equal(body.nps.savingsByDates[0].taxBenefit, 0);
    assert.equal(body.index.savingsByDates[0].taxBenefit, 0);

    assert.ok(['nps', 'index'].includes(body.recommendation));

    assert.ok(typeof body.nps.totalProfit === 'number');
    assert.ok(typeof body.index.totalProfit === 'number');
  });

  it('should return 400 for missing parameters', async () => {
    const { status, body } = await request('POST', `${BASE}/returns:compare`, {
      wage: 50000,
      inflation: 5.5,
      q: [], p: [], k: [],
      transactions: [{ date: '2023-06-15 12:00:00', amount: 250 }]
    });

    assert.equal(status, 400);
    assert.ok(body.error.includes('age'));
  });

  it('should recommend index when profit is higher than NPS + tax benefit', async () => {
    const input = {
      age: 29,
      wage: 30000,
      inflation: 5.0,
      q: [],
      p: [],
      k: [{ start: '2023-01-01 00:00:00', end: '2023-12-31 23:59:59' }],
      transactions: [
        { date: '2023-06-15 12:00:00', amount: 250 }
      ]
    };

    const { body } = await request('POST', `${BASE}/returns:compare`, input);

    assert.ok(body.index.totalProfit > body.nps.totalProfit);
    assert.equal(body.recommendation, 'index');
  });
});
