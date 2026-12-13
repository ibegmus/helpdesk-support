'use strict';

/** Может ли пользователь редактировать содержимое заявки. */
function canEditTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (user.role === 'admin') return true;
  return ticket.author.id === user.id && ticket.status === 'new';
}

/** Может ли пользователь удалить заявку. */
function canDeleteTicket(user) {
  return Boolean(user && user.role === 'admin');
}

/** Может ли пользователь удалить комментарий. */
function canDeleteComment(user, comment) {
  if (!user || !comment) return false;
  return user.role === 'admin' || comment.authorId === user.id;
}

/** Может ли пользователь менять служебные поля заявки. */
function canManageTicket(user) {
  return Boolean(user && user.role === 'admin');
}

module.exports = { canEditTicket, canDeleteTicket, canDeleteComment, canManageTicket };
