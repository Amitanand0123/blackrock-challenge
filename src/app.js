'use strict';

const express = require('express');
const helmet = require('helmet');
const {
  handleParse,
  handleValidator,
  handleFilter,
  handleReturns,
  handleCompare,
  handlePerformance
} = require('./routes/handlers');

const app = express();

app.use(helmet());

app.use(express.json({ limit: '50mb' }));

app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${elapsed.toFixed(1)}ms`);
  });
  next();
});

const BASE = '/blackrock/challenge/v1';

app.get(`${BASE}/health`, (req, res) => {
  const uptimeMs = Date.now() - (req.app.get('startTime') || Date.now());
  res.json({
    status: 'healthy',
    uptime: uptimeMs,
    timestamp: new Date().toISOString()
  });
});

app.use(BASE, (req, res, next) => {
  const path = req.path;
  const method = req.method;

  if (method === 'POST') {
    switch (path) {
      case '/transactions:parse':
        return handleParse(req, res);
      case '/transactions:validator':
        return handleValidator(req, res);
      case '/transactions:filter':
        return handleFilter(req, res);
      case '/returns:nps':
        return handleReturns('nps')(req, res);
      case '/returns:index':
        return handleReturns('index')(req, res);
      case '/returns:compare':
        return handleCompare(req, res);
    }
  }

  if (method === 'GET' && path === '/performance') {
    return handlePerformance(req, res);
  }

  res.status(404).json({ error: 'Endpoint not found' });
});

app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }
  console.error(`Unhandled error on ${req.method} ${req.originalUrl}:`, err.message);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
