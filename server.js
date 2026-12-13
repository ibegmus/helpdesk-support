'use strict';

const app = require('./src/app');
const config = require('./src/config');
const { pool } = require('./src/db/pool');

const server = app.listen(config.port, () => {
  console.log('──────────────────────────────────────────────');
  console.log('  HelpDesk — служба поддержки');
  console.log(`  Сайт:  http://localhost:${config.port}`);
  console.log(`  API:   http://localhost:${config.port}/api/health`);
  console.log(`  Режим: ${config.isProduction ? 'production' : 'development'}`);
  console.log('──────────────────────────────────────────────');
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Порт ${config.port} уже занят. Измените PORT в файле .env.`);
  } else {
    console.error('Не удалось запустить сервер:', error.message);
  }
  process.exit(1);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nПолучен ${signal}. Останавливаю сервер...`);

  server.close(async () => {
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  });

  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
