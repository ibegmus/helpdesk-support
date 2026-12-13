'use strict';

const express = require('express');
const tickets = require('../repositories/tickets');
const categories = require('../repositories/categories');
const comments = require('../repositories/comments');
const history = require('../repositories/history');
const users = require('../repositories/users');
const stats = require('../repositories/stats');
const { query } = require('../db/pool');
const { validateLogin, validateRegistration, validateTicket, validateComment, validateCategory, validateUser } = require('../lib/validation');
const { hashPassword, verifyPassword } = require('../lib/password');
const { startSession } = require('../lib/session');
const { clearSessionCookie, requireAuth, requireAdmin } = require('../middleware/auth');
const { canEditTicket, canDeleteComment } = require('../lib/permissions');
const { asyncHandler, HttpError } = require('../lib/http');
const { STATUSES, PRIORITIES } = require('../lib/labels');
const limiter = require('../lib/login-limiter');
const config = require('../config');
const sessions = require('../repositories/sessions');

const router = express.Router();
const statusValues = STATUSES.map((item) => item.value);
const priorityValues = PRIORITIES.map((item) => item.value);

const parseId = (value) => {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const publicUser = (user) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  role: user.role,
  department: user.department,
  createdAt: user.createdAt,
});

const isUniqueViolation = (error) => error?.code === '23505';
const isForeignKeyViolation = (error) => error?.code === '23503';

function validationError(errors, message = 'Проверьте заполнение полей.') {
  return new HttpError(422, message, { fields: errors });
}

async function validateRelations(values, errors) {
  if (!values.categoryId || !(await categories.findById(values.categoryId))) {
    errors.categoryId = 'Выберите существующую категорию';
  }

  if (values.assigneeId) {
    const assignee = await users.findById(values.assigneeId);
    if (!assignee || assignee.role !== 'admin') {
      errors.assigneeId = 'Исполнителем может быть только администратор';
    }
  }
}

function apiFilters(source) {
  return {
    q: typeof source.q === 'string' ? source.q.slice(0, 120) : '',
    status: statusValues.includes(source.status) ? source.status : '',
    priority: priorityValues.includes(source.priority) ? source.priority : '',
    categoryId: parseId(source.category_id || source.category),
    authorId: parseId(source.author_id),
    assigneeId: parseId(source.assignee_id),
    sort: ['newest', 'oldest', 'updated', 'priority'].includes(source.sort)
      ? source.sort
      : 'newest',
    page: Math.max(1, Number.parseInt(source.page, 10) || 1),
    limit: Math.min(50, Math.max(1, Number.parseInt(source.limit, 10) || 10)),
  };
}

// ---------------------------------------------------------------------------
// Служебные и auth-эндпоинты
// ---------------------------------------------------------------------------

router.get(
  '/health',
  asyncHandler(async (req, res) => {
    await query('SELECT 1');
    res.json({ status: 'ok', database: 'postgresql', timestamp: new Date().toISOString() });
  }),
);

router.get('/auth/me', (req, res) => {
  res.json({
    data: {
      user: req.user ? publicUser(req.user) : null,
      csrfToken: req.csrfToken,
    },
  });
});

router.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const key = req.ip || 'unknown';
    if (limiter.isBlocked(key)) {
      throw new HttpError(429, 'Слишком много неудачных попыток входа. Попробуйте через 15 минут.');
    }

    const { values, errors, valid } = validateLogin(req.body || {});
    if (!valid) throw validationError(errors, 'Введите email и пароль.');

    const user = await users.findByEmail(values.email);
    const passwordValid = user ? await verifyPassword(values.password, user.passwordHash) : false;

    if (!passwordValid) {
      limiter.registerFailure(key);
      throw new HttpError(401, 'Неверный email или пароль.');
    }

    limiter.clearFailures(key);
    await startSession(res, user.id);
    res.json({ data: { user: publicUser(user) } });
  }),
);

router.post(
  '/auth/register',
  asyncHandler(async (req, res) => {
    const { values, errors, valid } = validateRegistration(req.body || {});
    if (!valid) throw validationError(errors);

    if (await users.findByEmail(values.email)) {
      throw new HttpError(409, 'Пользователь с таким email уже зарегистрирован.', {
        fields: { email: 'Email уже занят' },
      });
    }

    const passwordHash = await hashPassword(values.password);
    const user = await users.create({
      fullName: values.fullName,
      email: values.email,
      passwordHash,
      role: 'user',
      department: values.department,
    });

    await startSession(res, user.id);
    res.status(201).json({ data: { user: publicUser(user) } });
  }),
);

router.post(
  '/auth/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[config.sessionCookie];
    await sessions.remove(token);
    clearSessionCookie(res);
    res.status(204).end();
  }),
);

// ---------------------------------------------------------------------------
// Заявки
// ---------------------------------------------------------------------------

router.get(
  '/tickets',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await tickets.list(apiFilters(req.query));
    res.json({
      data: result.items,
      meta: {
        page: result.page,
        pages: result.pages,
        limit: result.limit,
        total: result.total,
      },
    });
  }),
);

router.get(
  '/tickets/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await tickets.findById(id);
    if (!ticket) throw new HttpError(404, 'Заявка не найдена.');

    const [commentList, historyList] = await Promise.all([
      comments.listByTicket(id),
      history.listByTicket(id),
    ]);

    res.json({ data: { ...ticket, comments: commentList, history: historyList } });
  }),
);

router.post(
  '/tickets',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const { values, errors, valid } = validateTicket(req.body || {}, { admin: isAdmin });
    if (valid) await validateRelations(values, errors);
    if (Object.keys(errors).length > 0) throw validationError(errors);

    const id = await tickets.create(
      {
        ...values,
        authorId: req.user.id,
        status: isAdmin ? values.status : 'new',
        assigneeId: isAdmin ? values.assigneeId : null,
      },
      req.user.id,
    );

    const ticket = await tickets.findById(id);
    res.status(201).json({ data: ticket });
  }),
);

router.patch(
  '/tickets/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await tickets.findById(id);
    if (!ticket) throw new HttpError(404, 'Заявка не найдена.');
    if (!canEditTicket(req.user, ticket)) {
      throw new HttpError(403, 'Редактировать заявку может её автор (пока она новая) или администратор.');
    }

    const isAdmin = req.user.role === 'admin';
    const body = req.body || {};
    const merged = {
      title: body.title ?? ticket.title,
      description: body.description ?? ticket.description,
      categoryId: body.categoryId ?? ticket.category.id,
      priority: body.priority ?? ticket.priority,
      status: body.status ?? ticket.status,
      assigneeId: Object.prototype.hasOwnProperty.call(body, 'assigneeId')
        ? body.assigneeId
        : ticket.assignee?.id ?? null,
    };

    const { values, errors, valid } = validateTicket(merged, { admin: isAdmin });
    if (valid) await validateRelations(values, errors);
    if (Object.keys(errors).length > 0) throw validationError(errors);

    await tickets.update(
      id,
      {
        ...values,
        status: isAdmin ? values.status : ticket.status,
        assigneeId: isAdmin ? values.assigneeId : ticket.assignee?.id || null,
      },
      req.user.id,
    );

    res.json({ data: await tickets.findById(id) });
  }),
);

router.patch(
  '/tickets/:id/status',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const ticket = await tickets.findById(id);
    if (!ticket) throw new HttpError(404, 'Заявка не найдена.');

    const status = String(req.body?.status || '');
    if (!statusValues.includes(status)) {
      throw validationError({ status: 'Некорректный статус' });
    }

    let assigneeId = ticket.assignee?.id || null;
    if (req.body?.assigneeId !== undefined) {
      assigneeId = req.body.assigneeId === null ? null : parseId(req.body.assigneeId);
      if (assigneeId) {
        const candidate = await users.findById(assigneeId);
        if (!candidate || candidate.role !== 'admin') {
          throw validationError({ assigneeId: 'Исполнителем может быть только администратор' });
        }
      }
    } else if (status === 'in_progress' && !assigneeId) {
      assigneeId = req.user.id;
    }

    await tickets.changeStatus(id, { status, assigneeId }, req.user.id);
    res.json({ data: await tickets.findById(id) });
  }),
);

router.delete(
  '/tickets/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    const removed = await tickets.remove(id);
    if (!removed) throw new HttpError(404, 'Заявка не найдена.');
    res.status(204).end();
  }),
);

router.post(
  '/tickets/:id/comments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Заявка не найдена.');

    if (!(await tickets.findById(id))) throw new HttpError(404, 'Заявка не найдена.');

    const { values, errors, valid } = validateComment(req.body || {});
    if (!valid) throw validationError(errors);

    const commentId = await comments.create({
      ticketId: id,
      authorId: req.user.id,
      content: values.content,
    });

    res.status(201).json({ data: await comments.findById(commentId) });
  }),
);

router.delete(
  '/comments/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Комментарий не найден.');

    const comment = await comments.findById(id);
    if (!comment) throw new HttpError(404, 'Комментарий не найден.');
    if (!canDeleteComment(req.user, comment)) {
      throw new HttpError(403, 'Удалить комментарий может его автор или администратор.');
    }

    await comments.remove(id);
    res.status(204).end();
  }),
);

// ---------------------------------------------------------------------------
// Категории
// ---------------------------------------------------------------------------

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    res.json({ data: await categories.list() });
  }),
);

router.post(
  '/categories',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { values, errors, valid } = validateCategory(req.body || {});
    if (!valid) throw validationError(errors);

    try {
      const category = await categories.create(values);
      res.status(201).json({ data: category });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'Категория с таким названием уже существует.', {
          fields: { name: 'Название уже занято' },
        });
      }
      throw error;
    }
  }),
);

router.patch(
  '/categories/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Категория не найдена.');

    const current = await categories.findById(id);
    if (!current) throw new HttpError(404, 'Категория не найдена.');

    const { values, errors, valid } = validateCategory({
      name: req.body?.name ?? current.name,
      description: req.body?.description ?? current.description,
    });
    if (!valid) throw validationError(errors);

    try {
      res.json({ data: await categories.update(id, values) });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, 'Категория с таким названием уже существует.');
      }
      throw error;
    }
  }),
);

router.delete(
  '/categories/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Категория не найдена.');

    const count = await categories.countTickets(id);
    if (count > 0) {
      throw new HttpError(409, `Категория используется в ${count} заявк(ах) и не может быть удалена.`);
    }

    const removed = await categories.remove(id);
    if (!removed) throw new HttpError(404, 'Категория не найдена.');
    res.status(204).end();
  }),
);

// ---------------------------------------------------------------------------
// Пользователи (админ)
// ---------------------------------------------------------------------------

router.get(
  '/users',
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json({ data: await users.list({ q: String(req.query.q || '') }) });
  }),
);

router.patch(
  '/users/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Пользователь не найден.');

    const target = await users.findById(id);
    if (!target) throw new HttpError(404, 'Пользователь не найден.');

    const { values, errors, valid } = validateUser({
      fullName: req.body?.fullName ?? target.fullName,
      role: req.body?.role ?? target.role,
      department: req.body?.department ?? target.department ?? '',
    });
    if (!valid) throw validationError(errors);

    if (id === req.user.id && values.role !== 'admin') {
      throw new HttpError(400, 'Нельзя снять с себя роль администратора.');
    }

    if (target.role === 'admin' && values.role !== 'admin') {
      if ((await users.countAdmins()) <= 1) {
        throw new HttpError(400, 'В системе должен остаться хотя бы один администратор.');
      }
    }

    res.json({ data: await users.update(id, values) });
  }),
);

router.delete(
  '/users/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Пользователь не найден.');
    if (id === req.user.id) throw new HttpError(400, 'Нельзя удалить собственную учётную запись.');

    const target = await users.findById(id);
    if (!target) throw new HttpError(404, 'Пользователь не найден.');

    if (target.role === 'admin' && (await users.countAdmins()) <= 1) {
      throw new HttpError(400, 'Нельзя удалить единственного администратора.');
    }

    try {
      await users.remove(id);
      res.status(204).end();
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new HttpError(409, 'Пользователь является автором заявок или комментариев и не может быть удалён.');
      }
      throw error;
    }
  }),
);

// ---------------------------------------------------------------------------
// Статистика
// ---------------------------------------------------------------------------

router.get(
  '/stats',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [overview, distribution] = await Promise.all([
      stats.overview(),
      tickets.categoryDistribution(),
    ]);
    res.json({ data: { ...overview, categories: distribution } });
  }),
);

module.exports = router;
