'use strict';

const { query } = require('../db/pool');

async function listByTicket(ticketId) {
  const { rows } = await query(
    `SELECT h.id, h.ticket_id, h.field_name, h.old_value, h.new_value, h.created_at,
            u.full_name AS actor_name
     FROM ticket_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.ticket_id = $1
     ORDER BY h.created_at DESC, h.id DESC`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticket_id,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    createdAt: row.created_at,
    actorName: row.actor_name || 'Система',
  }));
}

module.exports = { listByTicket };
