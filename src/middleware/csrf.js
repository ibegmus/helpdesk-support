'use strict';

const crypto = require('node:crypto');
const config = require('../config');
const { setCookie } = require('../lib/cookies');
const { HttpError } = require('../lib/http');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function safeEqual(left, right) {
  if (!left || !right) return false;
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Double-submit CSRF: токен хранится в httpOnly-cookie,
 * а форма отправляет его в скрытом поле _csrf.
 * Для REST API токен передаётся заголовком X-CSRF-Token.
 */
function csrfMiddleware(req, res, next) {
  let token = req.cookies?.[config.csrfCookie];

  if (!token || token.length < 32) {
    token = crypto.randomBytes(24).toString('hex');
    setCookie(res, config.csrfCookie, token, {
      maxAge: config.sessionTtlDays * 24 * 60 * 60,
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.isProduction,
      path: '/',
    });
  }

  req.csrfToken = token;
  res.locals.csrfToken = token;

  if (SAFE_METHODS.has(req.method)) return next();

  const submitted = req.body?._csrf || req.get('x-csrf-token');
  if (!safeEqual(submitted, token)) {
    return next(
      new HttpError(
        403,
        'Срок действия формы истёк или запрос не прошёл проверку безопасности. Обновите страницу и попробуйте снова.',
      ),
    );
  }

  return next();
}

module.exports = { csrfMiddleware };
