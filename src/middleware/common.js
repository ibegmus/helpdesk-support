'use strict';

const config = require('../config');
const labels = require('../lib/labels');
const permissions = require('../lib/permissions');
const { icon } = require('../lib/icons');

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
    ].join('; '),
  );
  next();
}

function requestLogger(req, res, next) {
  if (config.isProduction) return next();
  const startedAt = Date.now();
  res.on('finish', () => {
    if (req.originalUrl.startsWith('/css') || req.originalUrl.startsWith('/js')) return;
    console.log(
      `${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - startedAt} мс)`,
    );
  });
  next();
}

function locals(req, res, next) {
  res.locals.currentPath = req.path;
  res.locals.currentUrl = req.originalUrl;
  res.locals.currentUser = req.user || null;
  res.locals.query = req.query || {};
  res.locals.currentYear = new Date().getFullYear();
  res.locals.flash = res.locals.flash || null;
  res.locals.icon = icon;
  res.locals.canEditTicket = permissions.canEditTicket;
  res.locals.canDeleteComment = permissions.canDeleteComment;
  res.locals.canManageTicket = permissions.canManageTicket;
  res.locals.ticketNumber = labels.ticketNumber;
  res.locals.statusMeta = labels.statusMeta;
  res.locals.priorityMeta = labels.priorityMeta;
  res.locals.roleLabel = labels.roleLabel;
  res.locals.formatDate = labels.formatDate;
  res.locals.formatDateTime = labels.formatDateTime;
  res.locals.formatTime = labels.formatTime;
  res.locals.formatRelative = labels.formatRelative;
  res.locals.initials = labels.initials;
  res.locals.truncate = labels.truncate;
  res.locals.pluralize = labels.pluralize;
  res.locals.STATUSES = labels.STATUSES;
  res.locals.PRIORITIES = labels.PRIORITIES;
  res.locals.ROLES = labels.ROLES;
  res.locals.buildQuery = (overrides = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined || value === null || value === '') params.delete(key);
      else params.set(key, String(value));
    }
    const string = params.toString();
    return string ? `?${string}` : '';
  };
  next();
}

module.exports = { securityHeaders, requestLogger, locals };
