'use strict';

const { query, withTransaction } = require('../db/pool');

const mapUser = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  role: row.role,
  department: row.department,
  createdAt: row.created_at,
  ticketsCount: row.tickets_count ?? undefined,
  commentsCount: row.comments_count ?? undefined,
});

async function findByEmail(email) {
  const { rows } = await query(
    `SELECT id, full_name, email, role, department, password_hash, created_at
     FROM users
     WHERE email = $1`,
    [String(email).toLowerCase()],
  );
  if (!rows[0]) return null;
  return { ...mapUser(rows[0]), passwordHash: rows[0].password_hash };
}

async function findById(id) {
  const { rows } = await query(
    `SELECT id, full_name, email, role, department, created_at
     FROM users
     WHERE id = $1`,
    [id],
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

async function create({ fullName, email, passwordHash, role = 'user', department = null }) {
  const { rows } = await query(
    `INSERT INTO users (full_name, email, password_hash, role, department)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, full_name, email, role, department, created_at`,
    [fullName, String(email).toLowerCase(), passwordHash, role, department || null],
  );
  return mapUser(rows[0]);
}

async function list({ q = '' } = {}) {
  const search = q.trim();
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.role, u.department, u.created_at,
            (SELECT count(*) FROM tickets t WHERE t.author_id = u.id)::int AS tickets_count,
            (SELECT count(*) FROM comments c WHERE c.author_id = u.id)::int AS comments_count
     FROM users u
     WHERE ($1 = '' OR u.full_name ILIKE $2 OR u.email ILIKE $2 OR u.department ILIKE $2)
     ORDER BY (u.role = 'admin') DESC, u.full_name`,
    [search, `%${search}%`],
  );
  return rows.map(mapUser);
}

async function update(id, { fullName, role, department }) {
  const { rows } = await query(
    `UPDATE users
     SET full_name = $2, role = $3, department = $4
     WHERE id = $1
     RETURNING id, full_name, email, role, department, created_at`,
    [id, fullName, role, department || null],
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

async function remove(id) {
  const { rowCount } = await query('DELETE FROM users WHERE id = $1', [id]);
  return rowCount > 0;
}

async function countAdmins() {
  const { rows } = await query("SELECT count(*)::int AS count FROM users WHERE role = 'admin'");
  return rows[0].count;
}

async function listAssignees() {
  const { rows } = await query(
    `SELECT id, full_name, role, department
     FROM users
     WHERE role = 'admin'
     ORDER BY full_name`,
  );
  return rows.map(mapUser);
}

async function statsForUser(userId) {
  const { rows } = await query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE status = 'new')::int AS new_count,
            count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
            count(*) FILTER (WHERE status = 'done')::int AS done
     FROM tickets
     WHERE author_id = $1`,
    [userId],
  );
  return rows[0];
}

async function recentForUser(userId, limit = 5) {
  const { rows } = await query(
    `SELECT t.id, t.title, t.status, t.priority, t.created_at,
            c.name AS category_name
     FROM tickets t
     JOIN categories c ON c.id = t.category_id
     WHERE t.author_id = $1
     ORDER BY t.created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    createdAt: row.created_at,
    categoryName: row.category_name,
  }));
}

/** Создание администратором пользователя вместе с проверкой уникальности email. */
async function createWithCheck(data) {
  return withTransaction(async (client) => {
    const exists = await client.query('SELECT 1 FROM users WHERE email = $1', [
      String(data.email).toLowerCase(),
    ]);
    if (exists.rowCount > 0) {
      const error = new Error('Пользователь с таким email уже существует');
      error.code = 'EMAIL_EXISTS';
      throw error;
    }
    const { rows } = await client.query(
      `INSERT INTO users (full_name, email, password_hash, role, department)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, department, created_at`,
      [data.fullName, String(data.email).toLowerCase(), data.passwordHash, data.role, data.department || null],
    );
    return mapUser(rows[0]);
  });
}

module.exports = {
  findByEmail,
  findById,
  create,
  createWithCheck,
  list,
  update,
  remove,
  countAdmins,
  listAssignees,
  statsForUser,
  recentForUser,
};
