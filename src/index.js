'use strict';

const app = require('./app');

const PORT = process.env.PORT || 5477;

app.set('startTime', Date.now());

const server = app.listen(PORT, () => {
  console.log(`BlackRock Retirement API running on port ${PORT}`);
});

function shutdown(signal) {
  console.log(`${signal} received — shutting down gracefully`);
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
