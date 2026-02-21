'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');

const BASE = '/blackrock/challenge/v1';
let server;
let port;

function request(method, path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port,
      path,
      method
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('GET /performance', () => {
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

  it('should return time, memory, and threads', async () => {
    const { status, body } = await request('GET', `${BASE}/performance`);

    assert.equal(status, 200);

    assert.ok(typeof body.time === 'string');
    assert.ok(body.time.startsWith('1970-01-01'));
    assert.ok(/\d{2}:\d{2}:\d{2}\.\d{3}$/.test(body.time));

    assert.ok(typeof body.memory === 'string');
    assert.ok(parseFloat(body.memory) > 0);

    assert.ok(typeof body.threads === 'number');
    assert.ok(body.threads > 0);
    assert.equal(body.threads, Math.floor(body.threads));
  });
});
