'use strict';

const { query } = require('../db/pool');

const mapCategory = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  createdAt: row.created_at,
  ticketsCount: row.tickets_count ?? 0,
});

async function list() {
  const { rows } = await query(
    `SELECT c.id, c.name, c.description, c.created_at,
            count(t.id)::int AS tickets_count
     FROM categories c
     LEFT JOIN tickets t ON t.category_id = c.id
     GROUP BY c.id
     ORDER BY c.name`,
  );
  return rows.map(mapCategory);
}

async function findById(id) {
  const { rows } = await query(
    `SELECT c.id, c.name, c.description, c.created_at,
            count(t.id)::int AS tickets_count
     FROM categories c
     LEFT JOIN tickets t ON t.category_id = c.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [id],
  );
  return rows[0] ? mapCategory(rows[0]) : null;
}

async function create({ name, description }) {
  const { rows } = await query(
    `INSERT INTO categories (name, description)
     VALUES ($1, $2)
     RETURNING id, name, description, created_at`,
    [name, description || null],
  );
  return mapCategory(rows[0]);
}

async function update(id, { name, description }) {
  const { rows } = await query(
    `UPDATE categories
     SET name = $2, description = $3
     WHERE id = $1
     RETURNING id, name, description, created_at`,
    [id, name, description || null],
  );
  return rows[0] ? mapCategory(rows[0]) : null;
}

async function remove(id) {
  const { rowCount } = await query('DELETE FROM categories WHERE id = $1', [id]);
  return rowCount > 0;
}

async function countTickets(id) {
  const { rows } = await query(
    'SELECT count(*)::int AS count FROM tickets WHERE category_id = $1',
    [id],
  );
  return rows[0].count;
}

module.exports = { list, findById, create, update, remove, countTickets };
