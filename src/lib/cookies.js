'use strict';

function parseCookies(header = '') {
  const cookies = {};
  for (const chunk of header.split(';')) {
    const index = chunk.indexOf('=');
    if (index === -1) continue;
    const name = chunk.slice(0, index).trim();
    if (!name) continue;
    const value = chunk.slice(index + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];

  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  parts.push(`Path=${options.path || '/'}`);
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);

  return parts.join('; ');
}

function setCookie(res, name, value, options = {}) {
  res.append('Set-Cookie', serializeCookie(name, value, options));
}

function clearCookie(res, name, options = {}) {
  res.append(
    'Set-Cookie',
    serializeCookie(name, '', { ...options, maxAge: 0 }),
  );
}

module.exports = { parseCookies, serializeCookie, setCookie, clearCookie };
