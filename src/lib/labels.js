'use strict';

const STATUSES = [
  { value: 'new', label: 'Новая', tone: 'info', description: 'Заявка зарегистрирована и ждёт специалиста' },
  { value: 'in_progress', label: 'В работе', tone: 'warning', description: 'Специалист уже занимается проблемой' },
  { value: 'done', label: 'Выполнена', tone: 'success', description: 'Проблема решена, заявка закрыта' },
];

const PRIORITIES = [
  { value: 'low', label: 'Низкий', tone: 'neutral', description: 'Не мешает работе, можно подождать' },
  { value: 'medium', label: 'Средний', tone: 'warning', description: 'Затрудняет работу, но есть обходной путь' },
  { value: 'high', label: 'Высокий', tone: 'danger', description: 'Блокирует рабочую задачу' },
];

const ROLES = [
  { value: 'user', label: 'Пользователь' },
  { value: 'admin', label: 'Администратор' },
];

const byValue = (list, value) => list.find((item) => item.value === value);

const statusMeta = (value) => byValue(STATUSES, value) || { value, label: value, tone: 'neutral' };
const priorityMeta = (value) => byValue(PRIORITIES, value) || { value, label: value, tone: 'neutral' };
const roleLabel = (value) => (byValue(ROLES, value) || { label: value }).label;

const ticketNumber = (id) => `TCK-${String(id).padStart(5, '0')}`;

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
});

const toDate = (value) => (value instanceof Date ? value : new Date(value));

function formatDate(value) {
  if (!value) return '—';
  return dateFormatter.format(toDate(value));
}

function formatDateTime(value) {
  if (!value) return '—';
  return dateTimeFormatter.format(toDate(value));
}

function formatTime(value) {
  if (!value) return '—';
  return timeFormatter.format(toDate(value));
}

function pluralize(number, one, few, many) {
  const abs = Math.abs(number) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

function formatRelative(value) {
  if (!value) return '—';
  const date = toDate(value);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);

  if (abs < 60) return 'только что';
  if (abs < 3600) {
    const minutes = Math.round(abs / 60);
    return diffSeconds < 0
      ? `${minutes} ${pluralize(minutes, 'минуту', 'минуты', 'минут')} назад`
      : `через ${minutes} ${pluralize(minutes, 'минуту', 'минуты', 'минут')}`;
  }
  if (abs < 86_400) {
    const hours = Math.round(abs / 3600);
    return diffSeconds < 0
      ? `${hours} ${pluralize(hours, 'час', 'часа', 'часов')} назад`
      : `через ${hours} ${pluralize(hours, 'час', 'часа', 'часов')}`;
  }
  if (abs < 172_800) return diffSeconds < 0 ? 'вчера' : 'завтра';
  if (abs < 2_592_000) {
    const days = Math.round(abs / 86_400);
    return diffSeconds < 0
      ? `${days} ${pluralize(days, 'день', 'дня', 'дней')} назад`
      : `через ${days} ${pluralize(days, 'день', 'дня', 'дней')}`;
  }
  return formatDate(date);
}

function initials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function truncate(text = '', length = 160) {
  const normalized = String(text).replace(/\s+/g, ' ').trim();
  if (normalized.length <= length) return normalized;
  return `${normalized.slice(0, length).trimEnd()}…`;
}

module.exports = {
  STATUSES,
  PRIORITIES,
  ROLES,
  statusMeta,
  priorityMeta,
  roleLabel,
  ticketNumber,
  formatDate,
  formatDateTime,
  formatTime,
  formatRelative,
  pluralize,
  initials,
  truncate,
};
