'use strict';

const { URL } = require('node:url');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Удалённый PostgreSQL (в т.ч. Supabase) требует TLS.
 * Пулер Supabase использует самоподписанный сертификат, поэтому проверка CA отключена —
 * соединение остаётся шифрованным, как в официальной рекомендации Supabase для node-postgres.
 * Если sslmode задан в URL, pg разберёт его сам — тогда явно ssl не передаём.
 */
function sslOptions(connectionString) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    return undefined;
  }

  if (LOCAL_HOSTS.has(parsed.hostname) || parsed.searchParams.has('sslmode')) {
    return undefined;
  }

  return { rejectUnauthorized: false };
}

module.exports = { sslOptions };
