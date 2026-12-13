'use strict';

const { query } = require('../db/pool');
const tickets = require('./tickets');

async function overview() {
  const ticketStats = await tickets.stats();
  const { rows } = await query(
    `SELECT (SELECT count(*) FROM users)::int AS users_count,
            (SELECT count(*) FROM categories)::int AS categories_count,
            (SELECT count(*) FROM comments)::int AS comments_count,
            (SELECT count(*) FROM users WHERE role = 'admin')::int AS admins_count`,
  );
  return { ...ticketStats, ...rows[0] };
}

async function usersByRole() {
  const { rows } = await query(
    `SELECT role, count(*)::int AS count FROM users GROUP BY role ORDER BY role`,
  );
  return rows;
}

async function latestComments(limit = 5) {
  const { rows } = await query(
    `SELECT c.id, c.content, c.created_at, c.ticket_id,
            t.title AS ticket_title,
            u.full_name AS author_name
     FROM comments c
     JOIN tickets t ON t.id = c.ticket_id
     JOIN users u ON u.id = c.author_id
     ORDER BY c.created_at DESC
     LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    ticketId: row.ticket_id,
    ticketTitle: row.ticket_title,
    authorName: row.author_name,
  }));
}

module.exports = { overview, usersByRole, latestComments };
