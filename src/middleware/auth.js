'use strict';

const config = require('../config');
const sessions = require('../repositories/sessions');
const { clearCookie } = require('../lib/cookies');
const { HttpError } = require('../lib/http');

function clearSessionCookie(res) {
  clearCookie(res, config.sessionCookie, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.isProduction,
    path: '/',
  });
}

/** Загружает пользователя из серверной сессии (таблица sessions). */
async function loadUser(req, res, next) {
  try {
    const token = req.cookies?.[config.sessionCookie];
    req.user = null;

    if (token) {
      const user = await sessions.findUserByToken(token);
      if (user) {
        req.user = user;
        res.locals.currentUser = user;
      } else {
        clearSessionCookie(res);
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

function isApiRequest(req) {
  return req.originalUrl.startsWith('/api');
}

function requireAuth(req, res, next) {
  if (req.user) return next();

  if (isApiRequest(req)) {
    return res.status(401).json({
      error: { message: 'Требуется авторизация. Войдите в систему или передайте сессионную cookie.' },
    });
  }

  const target = req.originalUrl && req.originalUrl !== '/' ? req.originalUrl : '/tickets';
  return res.redirect(`/login?next=${encodeURIComponent(target)}`);
}

function requireAdmin(req, res, next) {
  if (!req.user) return requireAuth(req, res, next);

  if (req.user.role !== 'admin') {
    if (isApiRequest(req)) {
      return res.status(403).json({ error: { message: 'Недостаточно прав: требуется роль администратора.' } });
    }
    return next(new HttpError(403, 'У вас нет прав для доступа к этому разделу.'));
  }

  return next();
}

function requireGuest(req, res, next) {
  if (req.user) {
    if (isApiRequest(req)) {
      return res.status(409).json({ error: { message: 'Вы уже авторизованы.' } });
    }
    return res.redirect('/profile');
  }
  return next();
}

module.exports = { loadUser, requireAuth, requireAdmin, requireGuest, clearSessionCookie };
