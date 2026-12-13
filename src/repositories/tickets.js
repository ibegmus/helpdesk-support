'use strict';

const { query, withTransaction } = require('../db/pool');
const { statusMeta, priorityMeta, STATUSES, PRIORITIES } = require('../lib/labels');

const statusValues = STATUSES.map((item) => item.value);
const priorityValues = PRIORITIES.map((item) => item.value);

const SELECT_BASE = `
  SELECT t.id, t.title, t.description, t.status, t.priority,
         t.created_at, t.updated_at,
         c.id AS category_id, c.name AS category_name,
         a.id AS author_id, a.full_name AS author_name,
         a.department AS author_department, a.email AS author_email,
         s.id AS assignee_id, s.full_name AS assignee_name,
         (SELECT count(*) FROM comments cm WHERE cm.ticket_id = t.id)::int AS comments_count
  FROM tickets t
  JOIN categories c ON c.id = t.category_id
  JOIN users a ON a.id = t.author_id
  LEFT JOIN users s ON s.id = t.assignee_id
`;

const SORTS = {
  newest: 't.created_at DESC, t.id DESC',
  oldest: 't.created_at ASC, t.id ASC',
  updated: 't.updated_at DESC, t.id DESC',
  priority: `CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, t.created_at DESC`,
};

const mapTicket = (row) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  status: row.status,
  priority: row.priority,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  category: { id: row.category_id, name: row.category_name },
  author: {
    id: row.author_id,
    name: row.author_name,
    department: row.author_department ?? null,
    email: row.author_email ?? null,
  },
  assignee: row.assignee_id
    ? { id: row.assignee_id, name: row.assignee_name }
    : null,
  commentsCount: row.comments_count ?? 0,
});

function buildWhere(filters, params) {
  const conditions = [];

  if (filters.status && statusValues.includes(filters.status)) {
    params.push(filters.status);
    conditions.push(`t.status = $${params.length}`);
  }

  if (filters.priority && priorityValues.includes(filters.priority)) {
    params.push(filters.priority);
    conditions.push(`t.priority = $${params.length}`);
  }

  if (filters.categoryId) {
    params.push(filters.categoryId);
    conditions.push(`t.category_id = $${params.length}`);
  }

  if (filters.authorId) {
    params.push(filters.authorId);
    conditions.push(`t.author_id = $${params.length}`);
  }

  if (filters.assigneeId) {
    params.push(filters.assigneeId);
    conditions.push(`t.assignee_id = $${params.length}`);
  }

  const search = String(filters.q || '').trim();
  if (search) {
    const parts = [];

    params.push(`%${search}%`);
    parts.push(`t.title ILIKE $${params.length}`);
    params.push(`%${search}%`);
    parts.push(`t.description ILIKE $${params.length}`);

    const digits = search.replace(/^tck-?/i, '').replace(/\D/g, '');
    if (digits) {
      params.push(`%${digits}%`);
      parts.push(`lpad(t.id::text, 5, '0') LIKE $${params.length}`);
    }

    conditions.push(`(${parts.join(' OR ')})`);
  }

  return conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
}

async function list(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 8));
  const offset = (page - 1) * limit;

  const params = [];
  const where = buildWhere(filters, params);
  const order = SORTS[filters.sort] || SORTS.newest;

  const countResult = await query(`SELECT count(*)::int AS total FROM tickets t ${where}`, params);

  const listParams = [...params, limit, offset];
  const { rows } = await query(
    `${SELECT_BASE}
     ${where}
     ORDER BY ${order}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams,
  );

  const total = countResult.rows[0].total;
  return {
    items: rows.map(mapTicket),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

async function findById(id) {
  const { rows } = await query(`${SELECT_BASE} WHERE t.id = $1`, [id]);
  return rows[0] ? mapTicket(rows[0]) : null;
}

async function create(data, actorId) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO tickets
         (title, description, status, priority, category_id, author_id, assignee_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        data.title,
        data.description,
        data.status || 'new',
        data.priority || 'medium',
        data.categoryId,
        data.authorId,
        data.assigneeId || null,
      ],
    );

    const ticketId = rows[0].id;
    await client.query(
      `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value)
       VALUES ($1, $2, 'created', NULL, 'Заявка создана')`,
      [ticketId, actorId],
    );

    return ticketId;
  });
}

async function update(id, data, actorId) {
  return withTransaction(async (client) => {
    const currentResult = await client.query(
      `SELECT t.*, s.full_name AS assignee_name
       FROM tickets t
       LEFT JOIN users s ON s.id = t.assignee_id
       WHERE t.id = $1
       FOR UPDATE OF t`,
      [id],
    );
    const current = currentResult.rows[0];
    if (!current) return null;

    let assigneeName = current.assignee_name;
    if (data.assigneeId !== current.assignee_id) {
      if (data.assigneeId) {
        const assignee = await client.query('SELECT full_name FROM users WHERE id = $1', [
          data.assigneeId,
        ]);
        assigneeName = assignee.rows[0]?.full_name || null;
      } else {
        assigneeName = null;
      }
    }

    await client.query(
      `UPDATE tickets
       SET title = $2, description = $3, category_id = $4,
           priority = $5, status = $6, assignee_id = $7
       WHERE id = $1`,
      [
        id,
        data.title,
        data.description,
        data.categoryId,
        data.priority,
        data.status,
        data.assigneeId || null,
      ],
    );

    const history = [];
    if (current.status !== data.status) {
      history.push([
        'status',
        statusMeta(current.status).label,
        statusMeta(data.status).label,
      ]);
    }
    if (current.priority !== data.priority) {
      history.push([
        'priority',
        priorityMeta(current.priority).label,
        priorityMeta(data.priority).label,
      ]);
    }
    if (current.assignee_id !== (data.assigneeId || null)) {
      history.push([
        'assignee',
        current.assignee_name || 'Не назначен',
        assigneeName || 'Не назначен',
      ]);
    }
    if (
      current.title !== data.title ||
      current.description !== data.description ||
      current.category_id !== data.categoryId
    ) {
      history.push(['updated', null, 'Заявка отредактирована']);
    }

    for (const [field, oldValue, newValue] of history) {
      await client.query(
        `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, actorId, field, oldValue, newValue],
      );
    }

    return id;
  });
}

async function changeStatus(id, { status, assigneeId }, actorId) {
  return withTransaction(async (client) => {
    const currentResult = await client.query(
      `SELECT t.*, s.full_name AS assignee_name
       FROM tickets t
       LEFT JOIN users s ON s.id = t.assignee_id
       WHERE t.id = $1
       FOR UPDATE OF t`,
      [id],
    );
    const current = currentResult.rows[0];
    if (!current) return null;

    let assigneeName = current.assignee_name;
    if (assigneeId !== undefined && assigneeId !== current.assignee_id) {
      if (assigneeId) {
        const assignee = await client.query('SELECT full_name FROM users WHERE id = $1', [
          assigneeId,
        ]);
        assigneeName = assignee.rows[0]?.full_name || null;
      } else {
        assigneeName = null;
      }
    }

    await client.query('UPDATE tickets SET status = $2, assignee_id = $3 WHERE id = $1', [
      id,
      status,
      assigneeId === undefined ? current.assignee_id : assigneeId || null,
    ]);

    if (current.status !== status) {
      await client.query(
        `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value)
         VALUES ($1, $2, 'status', $3, $4)`,
        [id, actorId, statusMeta(current.status).label, statusMeta(status).label],
      );
    }

    if (assigneeId !== undefined && current.assignee_id !== (assigneeId || null)) {
      await client.query(
        `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value)
         VALUES ($1, $2, 'assignee', $3, $4)`,
        [id, actorId, current.assignee_name || 'Не назначен', assigneeName || 'Не назначен'],
      );
    }

    return id;
  });
}

async function remove(id) {
  const { rowCount } = await query('DELETE FROM tickets WHERE id = $1', [id]);
  return rowCount > 0;
}

async function stats() {
  const { rows } = await query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE status = 'new')::int AS new_count,
            count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
            count(*) FILTER (WHERE status = 'done')::int AS done,
            count(*) FILTER (WHERE priority = 'high' AND status <> 'done')::int AS high_open
     FROM tickets`,
  );
  return rows[0];
}

async function categoryDistribution() {
  const { rows } = await query(
    `SELECT c.id, c.name, count(t.id)::int AS count
     FROM categories c
     LEFT JOIN tickets t ON t.category_id = c.id
     GROUP BY c.id
     ORDER BY count DESC, c.name`,
  );
  return rows;
}

async function recentActivity(limit = 8) {
  const { rows } = await query(
    `SELECT h.id, h.ticket_id, h.field_name, h.old_value, h.new_value, h.created_at,
            t.title AS ticket_title,
            u.full_name AS actor_name
     FROM ticket_history h
     JOIN tickets t ON t.id = h.ticket_id
     LEFT JOIN users u ON u.id = h.changed_by
     ORDER BY h.created_at DESC, h.id DESC
     LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticket_id,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    createdAt: row.created_at,
    ticketTitle: row.ticket_title,
    actorName: row.actor_name,
  }));
}

module.exports = {
  list,
  findById,
  create,
  update,
  changeStatus,
  remove,
  stats,
  categoryDistribution,
  recentActivity,
  mapTicket,
};
