'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { Client, Pool } = require('pg');
const { sslOptions } = require('../src/db/connection');

require('dotenv').config();

const databaseUrl =
  process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/helpdesk';

const reset = process.argv.includes('--reset');
const seedRequested = !process.argv.includes('--no-seed');
const parsedUrl = new URL(databaseUrl);
const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\//, ''));
const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(parsedUrl.hostname);
const ssl = sslOptions(databaseUrl);

if (!/^[a-zA-Z0-9_]+$/.test(databaseName)) {
  console.error(`Некорректное имя базы данных: ${databaseName}`);
  process.exit(1);
}

async function ensureDatabase() {
  const maintenanceUrl = new URL(databaseUrl);
  maintenanceUrl.pathname = '/postgres';

  const client = new Client({ connectionString: maintenanceUrl.toString(), ...(ssl ? { ssl } : {}) });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      databaseName,
    ]);
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${databaseName}"`);
      console.log(`Создана база данных «${databaseName}»`);
    } else {
      console.log(`База данных «${databaseName}» уже существует`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  console.log('Подготовка PostgreSQL...');
  if (isLocalHost) {
    await ensureDatabase();
  } else {
    console.log(`Удалённая БД «${databaseName}»: создание базы пропущено (управляется хостингом)`);
  }

  const client = new Client({ connectionString: databaseUrl, ...(ssl ? { ssl } : {}) });
  await client.connect();

  try {
    if (reset) {
      console.log('Удаление существующих таблиц...');
      await client.query(`
        DROP TABLE IF EXISTS sessions, ticket_history, comments, tickets, categories, users CASCADE;
      `);
    }

    const schema = await fs.readFile(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
    await client.query(schema);
    console.log('Схема базы данных применена (6 связанных таблиц)');

    if (seedRequested) {
      const { seed } = require('../db/seed');
      const pool = new Pool({ connectionString: databaseUrl, ...(ssl ? { ssl } : {}) });
      try {
        const result = await seed(pool);
        if (result.seeded) {
          console.log(
            `Демо-данные добавлены: ${result.counts.users} пользователей, ` +
              `${result.counts.categories} категорий, ${result.counts.tickets} заявок, ` +
              `${result.counts.comments} комментариев`,
          );
        } else {
          console.log(`Демо-данные не добавлены: ${result.reason}`);
        }
      } finally {
        await pool.end();
      }
    }
  } finally {
    await client.end();
  }

  console.log('\nГотово. Запуск сервера: npm start');
  console.log('Администратор: admin@support.ru / admin123');
  console.log('Пользователь:  user@support.ru / user123');
}

main().catch((error) => {
  console.error('\nНе удалось подготовить базу данных:', error.message);
  process.exit(1);
});
