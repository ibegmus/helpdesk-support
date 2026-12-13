'use strict';

const express = require('express');
const users = require('../repositories/users');
const comments = require('../repositories/comments');
const { asyncHandler } = require('../lib/http');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [stats, recent, commentsCount] = await Promise.all([
      users.statsForUser(req.user.id),
      users.recentForUser(req.user.id, 6),
      comments.countForUser(req.user.id),
    ]);

    res.render('profile', {
      title: 'Личный кабинет',
      stats,
      recent,
      commentsCount,
    });
  }),
);

module.exports = router;
