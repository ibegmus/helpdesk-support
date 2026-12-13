'use strict';

const { HttpError } = require('../lib/http');

function isApi(req) {
  return req.originalUrl.startsWith('/api');
}

function notFound(req, res, next) {
  if (isApi(req)) {
    return res.status(404).json({ error: { message: 'Ресурс не найден.' } });
  }
  return res.status(404).render('errors/error', {
    title: 'Страница не найдена',
    status: 404,
    message: 'Похоже, такой страницы не существует. Возможно, ссылка устарела или в адресе опечатка.',
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status = Number(error.status) || 500;

  if (status >= 500) {
    console.error('[error]', req.method, req.originalUrl, error);
  }

  if (isApi(req)) {
    return res.status(status).json({
      error: {
        message:
          status >= 500
            ? 'Внутренняя ошибка сервера. Попробуйте позже.'
            : error.message,
        ...(error.details?.fields ? { fields: error.details.fields } : {}),
      },
    });
  }

  if (status === 403) {
    return res.status(403).render('errors/error', {
      title: 'Доступ запрещён',
      status: 403,
      message: error.message || 'У вас нет прав для просмотра этой страницы.',
    });
  }

  return res.status(status).render('errors/error', {
    title: status >= 500 ? 'Что-то пошло не так' : 'Ошибка запроса',
    status,
    message:
      status >= 500
        ? 'На сервере произошла непредвиденная ошибка. Мы уже записали её в журнал — попробуйте обновить страницу чуть позже.'
        : error.message,
  });
}

module.exports = { notFound, errorHandler, HttpError };
