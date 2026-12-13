'use strict';

const path = require('node:path');
const express = require('express');
const config = require('./config');
const { parseCookies } = require('./lib/cookies');
const { flashMiddleware } = require('./lib/flash');
const { csrfMiddleware } = require('./middleware/csrf');
const { loadUser } = require('./middleware/auth');
const { securityHeaders, requestLogger, locals } = require('./middleware/common');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.disable('x-powered-by');
if (config.isProduction) app.set('trust proxy', 1);

app.set('views', path.join(__dirname, '..', 'views'));
app.set('view engine', 'ejs');

app.use(securityHeaders);
app.use(requestLogger);
app.use(
  express.static(path.join(__dirname, '..', 'public'), {
    maxAge: config.isProduction ? '7d' : 0,
    etag: true,
  }),
);

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '200kb' }));
app.use((req, res, next) => {
  req.cookies = parseCookies(req.headers.cookie || '');
  next();
});
app.use(flashMiddleware);
app.use(csrfMiddleware);
app.use(loadUser);
app.use(locals);

app.use('/', require('./routes/pages'));
app.use('/', require('./routes/auth'));
app.use('/tickets', require('./routes/tickets'));
app.use('/comments', require('./routes/comments'));
app.use('/profile', require('./routes/profile'));
app.use('/admin', require('./routes/admin'));
app.use('/api', require('./routes/api'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
