'use strict';

const { query } = require('../db/pool');

const mapComment = (row) => ({
  id: row.id,
  ticketId: row.ticket_id,
  content: row.content,
  createdAt: row.created_at,
  authorId: row.author_id,
  author: {
    id: row.author_id,
    name: row.author_name,
    role: row.author_role,
    department: row.author_department,
  },
});

async function listByTicket(ticketId) {
  const { rows } = await query(
    `SELECT c.id, c.ticket_id, c.content, c.created_at,
            u.id AS author_id, u.full_name AS author_name,
            u.role AS author_role, u.department AS author_department
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.ticket_id = $1
     ORDER BY c.created_at ASC, c.id ASC`,
    [ticketId],
  );
  return rows.map(mapComment);
}

async function findById(id) {
  const { rows } = await query(
    `SELECT c.id, c.ticket_id, c.content, c.created_at,
            u.id AS author_id, u.full_name AS author_name,
            u.role AS author_role, u.department AS author_department
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.id = $1`,
    [id],
  );
  return rows[0] ? mapComment(rows[0]) : null;
}

async function create({ ticketId, authorId, content }) {
  const { rows } = await query(
    `INSERT INTO comments (ticket_id, author_id, content)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [ticketId, authorId, content],
  );
  return rows[0].id;
}

async function remove(id) {
  const { rowCount } = await query('DELETE FROM comments WHERE id = $1', [id]);
  return rowCount > 0;
}

async function countForUser(userId) {
  const { rows } = await query(
    'SELECT count(*)::int AS count FROM comments WHERE author_id = $1',
    [userId],
  );
  return rows[0].count;
}

module.exports = { listByTicket, findById, create, remove, countForUser };
