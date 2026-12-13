'use strict';

const express = require('express');
const config = require('../config');
const users = require('../repositories/users');
const sessions = require('../repositories/sessions');
const { hashPassword, verifyPassword } = require('../lib/password');
const { validateLogin, validateRegistration } = require('../lib/validation');
const { startSession } = require('../lib/session');
const { setFlash } = require('../lib/flash');
const { asyncHandler } = require('../lib/http');
const { requireGuest, clearSessionCookie } = require('../middleware/auth');
const limiter = require('../lib/login-limiter');

const router = express.Router();

function safeNext(value, fallback = '/profile') {
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  return fallback;
}

router.get(
  '/login',
  requireGuest,
  (req, res) => {
    res.render('auth/login', {
      title: 'Вход в систему',
      values: { email: '' },
      errors: {},
      nextUrl: safeNext(req.query.next, ''),
    });
  },
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const nextUrl = safeNext(req.body.next, '/profile');
    const clientKey = req.ip || 'unknown';

    const { values, errors } = validateLogin(req.body);

    if (limiter.isBlocked(clientKey)) {
      return res.status(429).render('auth/login', {
        title: 'Вход в систему',
        values,
        errors: {
          form: 'Слишком много неудачных попыток входа. Подождите 15 минут и попробуйте снова.',
        },
        nextUrl,
      });
    }

    if (!errors.email && !errors.password) {
      const user = await users.findByEmail(values.email);
      const valid = user ? await verifyPassword(values.password, user.passwordHash) : false;

      if (valid) {
        limiter.clearFailures(clientKey);
        await startSession(res, user.id);
        setFlash(res, 'success', `Добро пожаловать, ${user.fullName.split(' ')[0]}!`);
        return res.redirect(nextUrl);
      }

      limiter.registerFailure(clientKey);
      errors.form = 'Неверный email или пароль. Проверьте данные и попробуйте ещё раз.';
    }

    return res.status(422).render('auth/login', {
      title: 'Вход в систему',
      values,
      errors,
      nextUrl,
    });
  }),
);

router.get(
  '/register',
  requireGuest,
  (req, res) => {
    res.render('auth/register', {
      title: 'Регистрация',
      values: { fullName: '', email: '', department: '' },
      errors: {},
      nextUrl: safeNext(req.query.next, ''),
    });
  },
);

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const nextUrl = safeNext(req.body.next, '/profile');
    const { values, errors, valid } = validateRegistration(req.body);

    if (valid) {
      const existing = await users.findByEmail(values.email);
      if (existing) {
        errors.email = 'Пользователь с таким email уже зарегистрирован';
      } else {
        const passwordHash = await hashPassword(values.password);
        const user = await users.create({
          fullName: values.fullName,
          email: values.email,
          passwordHash,
          role: 'user',
          department: values.department,
        });
        await startSession(res, user.id);
        setFlash(res, 'success', 'Аккаунт создан. Добро пожаловать в службу поддержки!');
        return res.redirect(nextUrl);
      }
    }

    return res.status(422).render('auth/register', {
      title: 'Регистрация',
      values,
      errors,
      nextUrl,
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[config.sessionCookie];
    await sessions.remove(token);
    clearSessionCookie(res);
    setFlash(res, 'info', 'Вы вышли из системы.');
    res.redirect('/login');
  }),
);

module.exports = router;
