'use strict';

const { setCookie, clearCookie } = require('./cookies');
const config = require('../config');

const FLASH_COOKIE = 'helpdesk_flash';
const ALLOWED_TYPES = new Set(['success', 'error', 'info', 'warning']);

function setFlash(res, type, message) {
  const payload = JSON.stringify({
    type: ALLOWED_TYPES.has(type) ? type : 'info',
    message: String(message).slice(0, 500),
  });
  setCookie(res, FLASH_COOKIE, payload, {
    maxAge: 60,
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.isProduction,
    path: '/',
  });
}

function flashMiddleware(req, res, next) {
  const raw = req.cookies?.[FLASH_COOKIE];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.message === 'string') {
        res.locals.flash = {
          type: ALLOWED_TYPES.has(parsed.type) ? parsed.type : 'info',
          message: parsed.message,
        };
      }
    } catch {
      // повреждённая cookie игнорируется
    }
    clearCookie(res, FLASH_COOKIE, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.isProduction,
      path: '/',
    });
  }
  next();
}

module.exports = { setFlash, flashMiddleware, FLASH_COOKIE };
