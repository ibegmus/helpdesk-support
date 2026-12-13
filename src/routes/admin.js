'use strict';

const express = require('express');
const tickets = require('../repositories/tickets');
const categories = require('../repositories/categories');
const users = require('../repositories/users');
const stats = require('../repositories/stats');
const { validateCategory, validateUser } = require('../lib/validation');
const { hashPassword } = require('../lib/password');
const { asyncHandler, HttpError } = require('../lib/http');
const { setFlash } = require('../lib/flash');
const { requireAdmin } = require('../middleware/auth');
const { STATUSES, PRIORITIES } = require('../lib/labels');

const router = express.Router();
const statusValues = STATUSES.map((item) => item.value);
const priorityValues = PRIORITIES.map((item) => item.value);

const isUniqueViolation = (error) => error?.code === '23505';
const isForeignKeyViolation = (error) => error?.code === '23503';
const firstError = (errors) => Object.values(errors)[0] || 'Проверьте заполнение формы.';

const parseId = (value) => {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

router.use(requireAdmin);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [overview, distribution, activity, latest, attention] = await Promise.all([
      stats.overview(),
      tickets.categoryDistribution(),
      tickets.recentActivity(7),
      tickets.list({ limit: 5, sort: 'newest' }),
      tickets.list({ limit: 4, status: 'new', priority: 'high', sort: 'priority' }),
    ]);

    res.render('admin/dashboard', {
      title: 'Панель управления',
      overview,
      distribution,
      activity,
      latest: latest.items,
      attention: attention.items,
    });
  }),
);

router.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const filters = {
      q: typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '',
      status: statusValues.includes(req.query.status) ? req.query.status : '',
      priority: priorityValues.includes(req.query.priority) ? req.query.priority : '',
      categoryId: parseId(req.query.category),
      sort: ['newest', 'oldest', 'updated', 'priority'].includes(req.query.sort)
        ? req.query.sort
        : 'newest',
      page: Math.max(1, Number.parseInt(req.query.page, 10) || 1),
      limit: 10,
    };

    const [result, categoryList] = await Promise.all([
      tickets.list(filters),
      categories.list(),
    ]);

    res.render('admin/tickets', {
      title: 'Управление заявками',
      result,
      filters,
      categories: categoryList,
    });
  }),
);

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categoryList = await categories.list();
    res.render('admin/categories', {
      title: 'Категории',
      categories: categoryList,
    });
  }),
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const { values, errors, valid } = validateCategory(req.body);
    if (!valid) {
      setFlash(res, 'error', firstError(errors));
      return res.redirect('/admin/categories');
    }

    try {
      await categories.create(values);
      setFlash(res, 'success', `Категория «${values.name}» добавлена.`);
    } catch (error) {
      if (isUniqueViolation(error)) {
        setFlash(res, 'error', 'Категория с таким названием уже существует.');
      } else {
        throw error;
      }
    }

    return res.redirect('/admin/categories');
  }),
);

router.post(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Категория не найдена.');

    const { values, errors, valid } = validateCategory(req.body);
    if (!valid) {
      setFlash(res, 'error', firstError(errors));
      return res.redirect('/admin/categories');
    }

    try {
      const updated = await categories.update(id, values);
      if (!updated) throw new HttpError(404, 'Категория не найдена.');
      setFlash(res, 'success', 'Категория обновлена.');
    } catch (error) {
      if (isUniqueViolation(error)) {
        setFlash(res, 'error', 'Категория с таким названием уже существует.');
      } else {
        throw error;
      }
    }

    return res.redirect('/admin/categories');
  }),
);

router.post(
  '/categories/:id/delete',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Категория не найдена.');

    const count = await categories.countTickets(id);
    if (count > 0) {
      setFlash(
        res,
        'error',
        `Нельзя удалить категорию: к ней привязано заявок — ${count}. Сначала перенесите их в другую категорию.`,
      );
      return res.redirect('/admin/categories');
    }

    try {
      const removed = await categories.remove(id);
      if (!removed) throw new HttpError(404, 'Категория не найдена.');
      setFlash(res, 'success', 'Категория удалена.');
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        setFlash(res, 'error', 'Категория используется в заявках и не может быть удалена.');
      } else {
        throw error;
      }
    }

    return res.redirect('/admin/categories');
  }),
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const [userList, adminsCount] = await Promise.all([
      users.list({ q: typeof req.query.q === 'string' ? req.query.q : '' }),
      users.countAdmins(),
    ]);

    res.render('admin/users', {
      title: 'Пользователи',
      users: userList,
      adminsCount,
      search: typeof req.query.q === 'string' ? req.query.q : '',
    });
  }),
);

router.post(
  '/users',
  asyncHandler(async (req, res) => {
    const { values, errors, valid } = validateUser(req.body, { withPassword: true });
    if (!valid) {
      setFlash(res, 'error', firstError(errors));
      return res.redirect('/admin/users');
    }

    try {
      const passwordHash = await hashPassword(values.password);
      const user = await users.createWithCheck({
        fullName: values.fullName,
        email: values.email,
        passwordHash,
        role: values.role,
        department: values.department,
      });
      setFlash(res, 'success', `Пользователь ${user.fullName} добавлен.`);
    } catch (error) {
      if (error.code === 'EMAIL_EXISTS' || isUniqueViolation(error)) {
        setFlash(res, 'error', 'Пользователь с таким email уже существует.');
      } else {
        throw error;
      }
    }

    return res.redirect('/admin/users');
  }),
);

router.post(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Пользователь не найден.');

    const target = await users.findById(id);
    if (!target) throw new HttpError(404, 'Пользователь не найден.');

    const { values, errors, valid } = validateUser(req.body);
    if (!valid) {
      setFlash(res, 'error', firstError(errors));
      return res.redirect('/admin/users');
    }

    if (id === req.user.id && values.role !== 'admin') {
      setFlash(res, 'error', 'Нельзя снять с себя роль администратора.');
      return res.redirect('/admin/users');
    }

    if (target.role === 'admin' && values.role !== 'admin') {
      const adminsCount = await users.countAdmins();
      if (adminsCount <= 1) {
        setFlash(res, 'error', 'В системе должен остаться хотя бы один администратор.');
        return res.redirect('/admin/users');
      }
    }

    await users.update(id, values);
    setFlash(res, 'success', 'Данные пользователя обновлены.');
    return res.redirect('/admin/users');
  }),
);

router.post(
  '/users/:id/delete',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Пользователь не найден.');

    if (id === req.user.id) {
      setFlash(res, 'error', 'Нельзя удалить собственную учётную запись.');
      return res.redirect('/admin/users');
    }

    const target = await users.findById(id);
    if (!target) throw new HttpError(404, 'Пользователь не найден.');

    if (target.role === 'admin') {
      const adminsCount = await users.countAdmins();
      if (adminsCount <= 1) {
        setFlash(res, 'error', 'Нельзя удалить единственного администратора.');
        return res.redirect('/admin/users');
      }
    }

    try {
      await users.remove(id);
      setFlash(res, 'success', 'Пользователь удалён.');
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        setFlash(
          res,
          'error',
          'Нельзя удалить пользователя: он является автором заявок или комментариев. Сначала передайте его заявки другому сотруднику.',
        );
      } else {
        throw error;
      }
    }

    return res.redirect('/admin/users');
  }),
);

module.exports = router;
