'use strict';

const config = require('../config');
const sessions = require('../repositories/sessions');
const { setCookie } = require('../lib/cookies');

async function startSession(res, userId) {
  const { token } = await sessions.create(userId);
  setCookie(res, config.sessionCookie, token, {
    maxAge: config.sessionTtlDays * 24 * 60 * 60,
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.isProduction,
    path: '/',
  });
  return token;
}

module.exports = { startSession };
