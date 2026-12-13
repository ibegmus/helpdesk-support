'use strict';

const express = require('express');
const comments = require('../repositories/comments');
const { canDeleteComment } = require('../lib/permissions');
const { asyncHandler, HttpError } = require('../lib/http');
const { setFlash } = require('../lib/flash');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/:id/delete',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'Комментарий не найден.');

    const comment = await comments.findById(id);
    if (!comment) throw new HttpError(404, 'Комментарий не найден.');

    if (!canDeleteComment(req.user, comment)) {
      throw new HttpError(403, 'Удалить комментарий может его автор или администратор.');
    }

    await comments.remove(id);
    setFlash(res, 'success', 'Комментарий удалён.');
    return res.redirect(`/tickets/${comment.ticketId}#comments`);
  }),
);

module.exports = router;
