'use strict';

const crypto = require('node:crypto');
const { query } = require('../db/pool');
const config = require('../config');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function create(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const id = hashToken(token);
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);

  await query('DELETE FROM sessions WHERE expires_at < now()');
  await query(
    `INSERT INTO sessions (id, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [id, userId, expiresAt],
  );

  return { token, expiresAt };
}

async function findUserByToken(token) {
  if (!token) return null;
  const id = hashToken(token);
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.role, u.department, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [id],
  );
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    fullName: rows[0].full_name,
    email: rows[0].email,
    role: rows[0].role,
    department: rows[0].department,
    createdAt: rows[0].created_at,
  };
}

async function remove(token) {
  if (!token) return;
  await query('DELETE FROM sessions WHERE id = $1', [hashToken(token)]);
}

async function removeForUser(userId) {
  await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
}

module.exports = { create, findUserByToken, remove, removeForUser };
