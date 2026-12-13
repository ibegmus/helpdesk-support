'use strict';

const express = require('express');
const tickets = require('../repositories/tickets');
const categories = require('../repositories/categories');
const comments = require('../repositories/comments');
const history = require('../repositories/history');
const users = require('../repositories/users');
const { validateTicket, validateComment } = require('../lib/validation');
const { STATUSES, PRIORITIES } = require('../lib/labels');
const { canEditTicket } = require('../lib/permissions');
const { asyncHandler, HttpError } = require('../lib/http');
const { setFlash } = require('../lib/flash');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const statusValues = STATUSES.map((item) => item.value);
const priorityValues = PRIORITIES.map((item) => item.value);

const parseId = (value) => {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const cleanFilters = (query, user, scopeOverride) => {
  const scope = scopeOverride || (query.scope === 'mine' ? 'mine' : 'all');
  return {
    q: typeof query.q === 'string' ? query.q.slice(0, 120) : '',
    status: statusValues.includes(query.status) ? query.status : '',
    priority: priorityValues.includes(query.priority) ? query.priority : '',
    categoryId: parseId(query.category),
    sort: ['newest', 'oldest', 'updated', 'priority'].includes(query.sort)
      ? query.sort
      : 'newest',
    page: Math.max(1, Number.parseInt(query.page, 10) || 1),
    limit: 8,
    authorId: scope === 'mine' ? user.id : undefined,
    scope,
  };
};

async function loadTicketOr404(id) {
  const ticket = await tickets.findById(id);
  if (!ticket) throw new HttpError(404, 'Заявка не найдена. Возможно, она была удалена.');
  return ticket;
}

async function validateRelations(values, errors) {
  const category = values.categoryId ? await categories.findById(values.categoryId) : null;
  if (!category) errors.categoryId = 'Выберите существующую категорию';

  let assignee = null;
  if (values.assigneeId) {
    assignee = await users.findById(values.assigneeId);
    if (!assignee || assignee.role !== 'admin') {
      errors.assigneeId = 'Исполнителем может быть только администратор';
    }
  }

  return { category, assignee };
}

async function renderForm(res, { mode, values, errors, ticket = null, user, status = 200 }) {
  const [categoryList, assignees] = await Promise.all([
    categories.list(),
    user.role === 'admin' ? users.listAssignees() : Promise.resolve([]),
  ]);

  return res.status(status).render('tickets/form', {
    title: mode === 'create' ? 'Новая заявка' : `Редактирование заявки #${ticket.id}`,
    mode,
    values,
    errors,
    ticket,
    categories: categoryList,
    assignees,
    isAdmin: user.role === 'admin',
  });
}

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filters = cleanFilters(req.query, req.user);
    const [result, categoryList] = await Promise.all([
      tickets.list(filters),
      categories.list(),
    ]);

    res.render('tickets/index', {
      title: filters.scope === 'mine' ? 'Мои заявки' : 'Все заявки',
      result,
      filters,
      categories: categoryList,
      isAdmin: req.user.role === 'admin',
    });
  }),
);

router.get('/new', async (req, res) => {
  const values = {
    title: '',
    description: '',
    categoryId: '',
    priority: 'medium',
    status: 'new',
    assigneeId: '',
  };
  return renderForm(res, { mode: 'create', values, errors: {}, user: req.user });
});

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const { values, errors, valid } = validateTicket(req.body, { admin: isAdmin });

    if (valid) {
      await validateRelations(values, errors);
    }

    if (Object.keys(errors).length > 0) {
      return renderForm(res, {
        mode: 'create',
        values,
        errors,
        user: req.user,
        status: 422,
      });
    }

    const ticketId = await tickets.create(
      {
        ...values,
        authorId: req.user.id,
        status: isAdmin ? values.status : 'new',
        assigneeId: isAdmin ? values.assigneeId : null,
      },
      req.user.id,
    );

    setFlash(res, 'success', 'Заявка создана. Специалисты поддержки уже видят её.');
    return res.redirect(`/tickets/${ticketId}`);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await loadTicketOr404(id);
    const [commentList, historyList, assignees] = await Promise.all([
      comments.listByTicket(id),
      history.listByTicket(id),
      req.user.role === 'admin' ? users.listAssignees() : Promise.resolve([]),
    ]);

    res.render('tickets/show', {
      title: ticket.title,
      ticket,
      comments: commentList,
      history: historyList,
      assignees,
      isAdmin: req.user.role === 'admin',
      canEdit: canEditTicket(req.user, ticket),
    });
  }),
);

router.get(
  '/:id/edit',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await loadTicketOr404(id);
    if (!canEditTicket(req.user, ticket)) {
      throw new HttpError(403, 'Редактировать заявку может её автор (пока она новая) или администратор.');
    }

    const values = {
      title: ticket.title,
      description: ticket.description,
      categoryId: ticket.category.id,
      priority: ticket.priority,
      status: ticket.status,
      assigneeId: ticket.assignee?.id || '',
    };

    return renderForm(res, {
      mode: 'edit',
      values,
      errors: {},
      ticket,
      user: req.user,
    });
  }),
);

router.post(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await loadTicketOr404(id);
    if (!canEditTicket(req.user, ticket)) {
      throw new HttpError(403, 'Редактировать заявку может её автор (пока она новая) или администратор.');
    }

    const isAdmin = req.user.role === 'admin';
    const { values, errors, valid } = validateTicket(req.body, { admin: isAdmin });

    if (valid) {
      await validateRelations(values, errors);
    }

    if (Object.keys(errors).length > 0) {
      return renderForm(res, {
        mode: 'edit',
        values,
        errors,
        ticket,
        user: req.user,
        status: 422,
      });
    }

    await tickets.update(
      id,
      {
        ...values,
        status: isAdmin ? values.status : ticket.status,
        assigneeId: isAdmin ? values.assigneeId : ticket.assignee?.id || null,
      },
      req.user.id,
    );

    setFlash(res, 'success', 'Изменения сохранены.');
    return res.redirect(`/tickets/${id}`);
  }),
);

router.post(
  '/:id/status',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await loadTicketOr404(id);
    const status = String(req.body.status || '');

    if (!statusValues.includes(status)) {
      setFlash(res, 'error', 'Некорректный статус заявки.');
      return res.redirect(`/tickets/${id}`);
    }

    let assigneeId = ticket.assignee?.id || null;
    if (req.body.assigneeId === 'self') {
      assigneeId = req.user.id;
    } else if (req.body.assigneeId === '') {
      assigneeId = null;
    } else if (req.body.assigneeId) {
      const candidate = await users.findById(parseId(req.body.assigneeId));
      if (!candidate || candidate.role !== 'admin') {
        setFlash(res, 'error', 'Исполнителем может быть только администратор.');
        return res.redirect(`/tickets/${id}`);
      }
      assigneeId = candidate.id;
    }

    if (status === 'in_progress' && !assigneeId) {
      assigneeId = req.user.id;
    }

    await tickets.changeStatus(id, { status, assigneeId }, req.user.id);
    setFlash(res, 'success', `Статус заявки изменён на «${STATUSES.find((item) => item.value === status).label}».`);
    return res.redirect(`/tickets/${id}`);
  }),
);

router.post(
  '/:id/comments',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    await loadTicketOr404(id);
    const { values, errors, valid } = validateComment(req.body);

    if (!valid) {
      setFlash(res, 'error', errors.content || 'Не удалось добавить комментарий.');
      return res.redirect(`/tickets/${id}#comment-form`);
    }

    await comments.create({ ticketId: id, authorId: req.user.id, content: values.content });
    setFlash(res, 'success', 'Комментарий добавлен.');
    return res.redirect(`/tickets/${id}#comments`);
  }),
);

router.post(
  '/:id/delete',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const removed = await tickets.remove(id);
    if (!removed) throw new HttpError(404, 'Заявка не найдена.');

    setFlash(res, 'success', 'Заявка удалена вместе с комментариями и историей.');
    return res.redirect('/tickets');
  }),
);

module.exports = router;
