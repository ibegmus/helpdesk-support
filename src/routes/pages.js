'use strict';

const express = require('express');
const tickets = require('../repositories/tickets');
const categories = require('../repositories/categories');
const stats = require('../repositories/stats');
const { asyncHandler } = require('../lib/http');

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [overview, categoryList, latest] = await Promise.all([
      stats.overview(),
      categories.list(),
      req.user
        ? tickets.list({ limit: 4, sort: 'newest' })
        : Promise.resolve({ items: [] }),
    ]);

    res.render('home', {
      title: 'HelpDesk — служба поддержки',
      description:
        'Внутренняя система обработки заявок технической поддержки: создавайте обращения, следите за статусом и общайтесь со специалистами.',
      overview,
      categories: categoryList,
      latest: latest.items,
    });
  }),
);

router.get(
  '/about',
  asyncHandler(async (req, res) => {
    const [overview, categoryList] = await Promise.all([stats.overview(), categories.list()]);
    res.render('about', {
      title: 'О системе',
      description:
        'Как устроена служба поддержки: роли пользователей, жизненный цикл заявки и технологии проекта.',
      overview,
      categories: categoryList,
    });
  }),
);

router.get(
  '/faq',
  asyncHandler(async (req, res) => {
    res.render('faq', {
      title: 'Вопросы и ответы',
      description: 'Ответы на частые вопросы о создании заявок, статусах, приоритетах и доступе.',
    });
  }),
);

module.exports = router;
