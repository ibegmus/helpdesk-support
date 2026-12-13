'use strict';

const { STATUSES, PRIORITIES, ROLES } = require('./labels');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const statusValues = STATUSES.map((item) => item.value);
const priorityValues = PRIORITIES.map((item) => item.value);
const roleValues = ROLES.map((item) => item.value);

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const number = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

function validateLogin(input) {
  const values = { email: text(input.email).toLowerCase(), password: input.password || '' };
  const errors = {};

  if (!values.email) errors.email = 'Введите email';
  else if (!emailPattern.test(values.email)) errors.email = 'Некорректный email';

  if (!values.password) errors.password = 'Введите пароль';

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateRegistration(input) {
  const values = {
    fullName: text(input.fullName).replace(/\s+/g, ' '),
    email: text(input.email).toLowerCase(),
    department: text(input.department),
    password: input.password || '',
    passwordConfirm: input.passwordConfirm || '',
  };
  const errors = {};

  if (values.fullName.length < 2) errors.fullName = 'Укажите имя и фамилию';
  else if (values.fullName.length > 120) errors.fullName = 'Слишком длинное имя';

  if (!emailPattern.test(values.email)) errors.email = 'Введите корректный email';
  else if (values.email.length > 190) errors.email = 'Слишком длинный email';

  if (values.department.length > 120) errors.department = 'Слишком длинное название отдела';

  if (values.password.length < 6) errors.password = 'Пароль должен содержать минимум 6 символов';
  else if (values.password.length > 72) errors.password = 'Пароль слишком длинный';

  if (values.password !== values.passwordConfirm) errors.passwordConfirm = 'Пароли не совпадают';

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateTicket(input, { admin = false } = {}) {
  const values = {
    title: text(input.title).replace(/\s+/g, ' '),
    description: text(input.description),
    categoryId: number(input.categoryId),
    priority: text(input.priority),
    status: text(input.status) || 'new',
    assigneeId: number(input.assigneeId),
  };
  const errors = {};

  if (values.title.length < 5) errors.title = 'Заголовок должен содержать минимум 5 символов';
  else if (values.title.length > 160) errors.title = 'Заголовок не длиннее 160 символов';

  if (values.description.length < 10) errors.description = 'Опишите проблему подробнее (минимум 10 символов)';
  else if (values.description.length > 5000) errors.description = 'Описание не длиннее 5000 символов';

  if (!values.categoryId) errors.categoryId = 'Выберите категорию';

  if (!priorityValues.includes(values.priority)) {
    errors.priority = 'Выберите приоритет';
    values.priority = 'medium';
  }

  if (admin && !statusValues.includes(values.status)) {
    errors.status = 'Некорректный статус';
    values.status = 'new';
  }
  if (!admin) {
    values.status = 'new';
    values.assigneeId = null;
  }

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateComment(input) {
  const values = { content: text(input.content) };
  const errors = {};

  if (values.content.length < 2) errors.content = 'Комментарий слишком короткий';
  else if (values.content.length > 3000) errors.content = 'Комментарий не длиннее 3000 символов';

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateCategory(input) {
  const values = {
    name: text(input.name).replace(/\s+/g, ' '),
    description: text(input.description),
  };
  const errors = {};

  if (values.name.length < 2) errors.name = 'Название должно содержать минимум 2 символа';
  else if (values.name.length > 100) errors.name = 'Название не длиннее 100 символов';

  if (values.description.length > 300) errors.description = 'Описание не длиннее 300 символов';

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateUser(input, { withPassword = false } = {}) {
  const values = {
    fullName: text(input.fullName).replace(/\s+/g, ' '),
    email: text(input.email).toLowerCase(),
    department: text(input.department),
    role: text(input.role) || 'user',
    password: input.password || '',
  };
  const errors = {};

  if (values.fullName.length < 2) errors.fullName = 'Укажите имя пользователя';
  else if (values.fullName.length > 120) errors.fullName = 'Слишком длинное имя';

  if (!roleValues.includes(values.role)) errors.role = 'Некорректная роль';

  if (withPassword) {
    if (!emailPattern.test(values.email)) errors.email = 'Введите корректный email';
    if (values.password.length < 6) errors.password = 'Пароль должен содержать минимум 6 символов';
  }

  if (values.department.length > 120) errors.department = 'Слишком длинное название отдела';

  return { values, errors, valid: Object.keys(errors).length === 0 };
}

module.exports = {
  validateLogin,
  validateRegistration,
  validateTicket,
  validateComment,
  validateCategory,
  validateUser,
  emailPattern,
};
