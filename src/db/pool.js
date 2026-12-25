'use strict';

const { Pool, types } = require('pg');
const config = require('../config');
const { sslOptions } = require('./connection');

// BIGINT (OID 20) из PostgreSQL по умолчанию приходит строкой.
// Для идентификаторов и счётчиков проекта достаточно Number.
types.setTypeParser(types.builtins.INT8, (value) => Number(value));
types.setTypeParser(types.builtins.NUMERIC, (value) => Number(value));

const ssl = sslOptions(config.databaseUrl);

const pool = new Pool({
  connectionString: config.databaseUrl,
  ...(ssl ? { ssl } : {}),
  // В serverless (Vercel) держим мало соединений на инстанс, чтобы не исчерпать пул Supabase.
  max: config.isProduction ? 2 : 10,
  idleTimeoutMillis: config.isProduction ? 10_000 : 30_000,
  connectionTimeoutMillis: 10_000,
  application_name: 'helpdesk-web',
});

pool.on('error', (error) => {
  console.error('[db] Неожиданная ошибка пула соединений:', error.message);
});

async function query(text, params) {
  const startedAt = Date.now();
  const result = await pool.query(text, params);
  if (!config.isProduction) {
    const duration = Date.now() - startedAt;
    if (duration > 200) {
      console.warn(`[db] Медленный запрос ${duration} мс: ${text.slice(0, 120)}`);
    }
  }
  return result;
}

/** Выполняет функцию внутри транзакции на отдельном соединении. */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
