'use strict';

require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  isProduction,
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://postgres:postgres@localhost:5432/helpdesk',
  cookieSecret: process.env.COOKIE_SECRET || 'helpdesk-dev-secret',
  sessionCookie: 'helpdesk_sid',
  csrfCookie: 'helpdesk_csrf',
  sessionTtlDays: 7,
};
