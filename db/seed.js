'use strict';

const { hashPassword } = require('../src/lib/password');

const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours) => new Date(Date.now() - hours * HOUR);

/**
 * Наполняет пустую базу демонстрационными данными.
 * Если пользователи уже существуют — ничего не делает.
 */
async function seed(pool) {
  const {
    rows: [{ count }],
  } = await pool.query('SELECT count(*)::int AS count FROM users');
  if (count > 0) {
    return { seeded: false, reason: 'База уже содержит данные' };
  }

  const usersSeed = [
    {
      key: 'admin',
      fullName: 'Алексей Смирнов',
      email: 'admin@support.ru',
      password: 'admin123',
      role: 'admin',
      department: 'IT-отдел',
      createdHoursAgo: 24 * 120,
    },
    {
      key: 'specialist',
      fullName: 'Ольга Соколова',
      email: 'specialist@support.ru',
      password: 'specialist123',
      role: 'admin',
      department: 'Служба поддержки',
      createdHoursAgo: 24 * 110,
    },
    {
      key: 'user',
      fullName: 'Иван Петров',
      email: 'user@support.ru',
      password: 'user123',
      role: 'user',
      department: 'Бухгалтерия',
      createdHoursAgo: 24 * 80,
    },
    {
      key: 'maria',
      fullName: 'Мария Ковалёва',
      email: 'maria@support.ru',
      password: 'maria123',
      role: 'user',
      department: 'Отдел продаж',
      createdHoursAgo: 24 * 70,
    },
    {
      key: 'dmitry',
      fullName: 'Дмитрий Волков',
      email: 'dmitry@support.ru',
      password: 'dmitry123',
      role: 'user',
      department: 'Логистика',
      createdHoursAgo: 24 * 60,
    },
  ];

  const categoriesSeed = [
    {
      key: 'equipment',
      name: 'Оборудование',
      description: 'Компьютеры, мониторы, принтеры и другая техника',
    },
    {
      key: 'software',
      name: 'Программное обеспечение',
      description: 'Установка, обновление и ошибки приложений',
    },
    {
      key: 'network',
      name: 'Сеть и интернет',
      description: 'Подключение, Wi-Fi, VPN и доступ в интернет',
    },
    {
      key: 'access',
      name: 'Доступы и учётные записи',
      description: 'Пароли, корпоративная почта, права доступа',
    },
    {
      key: 'print',
      name: 'Печать и сканирование',
      description: 'Настройка печати, сканеров и расходных материалов',
    },
    {
      key: 'other',
      name: 'Другое',
      description: 'Вопросы, которые не попали в другие категории',
    },
  ];

  const ticketsSeed = [
    {
      key: 'printer',
      title: 'Не работает принтер HP LaserJet в кабинете 304',
      description:
        'Принтер перестал печатать ещё утром: индикатор мигает оранжевым, задания остаются в очереди. Бумага и картридж на месте, перезагрузка принтера не помогла. Нужно распечатать договоры до конца дня.',
      status: 'new',
      priority: 'high',
      category: 'print',
      author: 'user',
      assignee: null,
      createdHoursAgo: 2,
    },
    {
      key: 'email',
      title: 'Нет доступа к корпоративной почте после смены пароля',
      description:
        'Вчера меняла пароль от учётной записи, после этого почта в Outlook не подключается. Пишет «Требуется пароль», новый пароль не принимается. Через веб-версию тоже не пускает.',
      status: 'in_progress',
      priority: 'high',
      category: 'access',
      author: 'maria',
      assignee: 'specialist',
      createdHoursAgo: 26,
    },
    {
      key: '1c',
      title: 'Не запускается 1С: Бухгалтерия после обновления',
      description:
        'После ночного обновления 1С выдаёт ошибку «Не найден файл конфигурации» и закрывается. У коллег в отделе та же проблема. Закрытие месяца под угрозой, прошу помочь как можно быстрее.',
      status: 'in_progress',
      priority: 'high',
      category: 'software',
      author: 'user',
      assignee: 'admin',
      createdHoursAgo: 50,
    },
    {
      key: 'internet',
      title: 'Пропал интернет на рабочем месте в кабинете 210',
      description:
        'С утра нет доступа ни к сайтам, ни к корпоративным сервисам. Кабель подключён, индикатор на сетевой карте горит. У соседнего рабочего места интернет работает нормально.',
      status: 'new',
      priority: 'high',
      category: 'network',
      author: 'user',
      assignee: null,
      createdHoursAgo: 1,
    },
    {
      key: 'crm',
      title: 'Ошибка при печати чеков из CRM',
      description:
        'При печати чека из CRM появляется сообщение «Не удалось отправить документ на печать». Другие документы печатаются. Проблема началась после подключения нового принтера.',
      status: 'new',
      priority: 'high',
      category: 'software',
      author: 'dmitry',
      assignee: null,
      createdHoursAgo: 5,
    },
    {
      key: 'office',
      title: 'Установить Microsoft Office на новый ноутбук',
      description:
        'Выдали новый ноутбук, Office не установлен. Нужны Word, Excel и PowerPoint для работы с отчётами. Ноутбук находится в кабинете 118, могу подойти в удобное время.',
      status: 'new',
      priority: 'low',
      category: 'software',
      author: 'maria',
      assignee: null,
      createdHoursAgo: 18,
    },
    {
      key: 'scanner',
      title: 'Сканер не определяется в программе «Скан-Мастер»',
      description:
        'Сканер включается и работает как копир, но программа его не видит. Переустановка драйвера не помогла. Нужно сканировать акты для бухгалтерии.',
      status: 'in_progress',
      priority: 'medium',
      category: 'print',
      author: 'maria',
      assignee: 'specialist',
      createdHoursAgo: 70,
    },
    {
      key: 'wifi',
      title: 'Wi-Fi не подключается в переговорной «Восток»',
      description:
        'Во время встреч ноутбук не подключается к корпоративной сети. Сеть видна, но соединение сбрасывается. Мобильный интернет в переговорной почти не ловит.',
      status: 'done',
      priority: 'low',
      category: 'network',
      author: 'dmitry',
      assignee: 'specialist',
      createdHoursAgo: 100,
    },
    {
      key: 'vpn',
      title: 'Настроить VPN для удалённой работы',
      description:
        'Согласован удалённый формат работы два дня в неделю. Нужен доступ к внутренним ресурсам через VPN: файловый сервер и CRM. Инструкцию по подключению пришлите, пожалуйста, на почту.',
      status: 'in_progress',
      priority: 'medium',
      category: 'network',
      author: 'dmitry',
      assignee: 'admin',
      createdHoursAgo: 122,
    },
    {
      key: 'monitor',
      title: 'Монитор мерцает после обновления драйвера',
      description:
        'После автоматического обновления драйвера изображение на мониторе периодически мерцает, особенно при прокрутке документов. Второй монитор работает нормально. Устал от головной боли, помогите, пожалуйста.',
      status: 'done',
      priority: 'medium',
      category: 'equipment',
      author: 'user',
      assignee: 'specialist',
      createdHoursAgo: 190,
    },
    {
      key: 'password',
      title: 'Сбросить пароль от учётной записи Windows',
      description:
        'Забыла пароль от рабочего компьютера, три попытки ввода закончились блокировкой. Нужно разблокировать учётную запись и выдать временный пароль. Нахожусь в кабинете 402.',
      status: 'done',
      priority: 'medium',
      category: 'access',
      author: 'maria',
      assignee: 'admin',
      createdHoursAgo: 215,
    },
    {
      key: 'folder',
      title: 'Доступ к общей папке отдела кадров',
      description:
        'Нужен доступ на чтение к папке «Кадровый архив» на файловом сервере. Согласование с руководителем отдела получено. Логин домена: i.petrov.',
      status: 'done',
      priority: 'low',
      category: 'access',
      author: 'user',
      assignee: 'specialist',
      createdHoursAgo: 260,
    },
  ];

  const commentsSeed = [
    {
      ticket: 'printer',
      author: 'admin',
      content:
        'Здравствуйте! Приняли заявку в работу. Уточните, пожалуйста, отображается ли на экране принтера код ошибки и подключён ли он по USB или по сети.',
      hoursAgo: 1.5,
    },
    {
      ticket: 'printer',
      author: 'user',
      content:
        'Принтер подключён по сети, на экране горит «49.4C02» и мигает оранжевая кнопка. Кабинет 304, принтер стоит у окна.',
      hoursAgo: 1,
    },
    {
      ticket: 'email',
      author: 'specialist',
      content:
        'Проверяю учётную запись в каталоге. Похоже, после смены пароля не синхронизировался кэш учётных данных. Сброшу сеанс и попрошу вас заново ввести пароль.',
      hoursAgo: 20,
    },
    {
      ticket: 'email',
      author: 'maria',
      content:
        'Спасибо, письмо с инструкцией получила. Попробую войти и напишу результат.',
      hoursAgo: 19,
    },
    {
      ticket: '1c',
      author: 'admin',
      content:
        'Проблема связана с ночным обновлением платформы. Восстанавливаю предыдущую версию конфигурации на сервере, это займёт около получаса. Данные не потеряются.',
      hoursAgo: 45,
    },
    {
      ticket: '1c',
      author: 'user',
      content:
        'Хорошо, ждём. Если нужно, можем приостановить работу в базе, чтобы никто не мешал восстановлению.',
      hoursAgo: 40,
    },
    {
      ticket: 'scanner',
      author: 'specialist',
      content:
        'Драйвер установлен, но программа использует старый порт. Переключу сканер на сетевой адрес и проверю сканирование тестовой страницы.',
      hoursAgo: 66,
    },
    {
      ticket: 'wifi',
      author: 'specialist',
      content:
        'Перезагрузил точку доступа в переговорной и обновил профиль сети. Проверьте, пожалуйста, подключение на ноутбуке.',
      hoursAgo: 97,
    },
    {
      ticket: 'wifi',
      author: 'dmitry',
      content: 'Подключение работает, скорость нормальная. Спасибо за оперативность!',
      hoursAgo: 96,
    },
    {
      ticket: 'vpn',
      author: 'admin',
      content:
        'Подготовил учётную запись и сертификат. Отправлю инструкцию на корпоративную почту, после подключения нужно будет проверить доступ к файловому серверу.',
      hoursAgo: 120,
    },
    {
      ticket: 'vpn',
      author: 'dmitry',
      content: 'Инструкцию получил, вечером протестирую подключение из дома.',
      hoursAgo: 118,
    },
    {
      ticket: 'monitor',
      author: 'specialist',
      content:
        'Откатил драйвер к стабильной версии и обновил прошивку монитора. Понаблюдайте, пожалуйста, в течение дня — мерцание не должно повторяться.',
      hoursAgo: 186,
    },
    {
      ticket: 'monitor',
      author: 'user',
      content: 'Работает стабильно, мерцание прошло. Большое спасибо!',
      hoursAgo: 184,
    },
    {
      ticket: 'password',
      author: 'admin',
      content:
        'Учётная запись разблокирована, временный пароль выдан лично в кабинете 402. При первом входе система попросит задать новый пароль.',
      hoursAgo: 212,
    },
    {
      ticket: 'folder',
      author: 'specialist',
      content:
        'Права на чтение папки «Кадровый архив» выданы. Доступ появится после повторного входа в систему.',
      hoursAgo: 255,
    },
    {
      ticket: 'crm',
      author: 'dmitry',
      content:
        'Дополню: новый принтер подключён по Wi-Fi, в системе он отображается как «HP-Office». Чек из другого приложения печатается.',
      hoursAgo: 3,
    },
  ];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userIds = {};
    for (const user of usersSeed) {
      const passwordHash = await hashPassword(user.password);
      const { rows } = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, department, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          user.fullName,
          user.email,
          passwordHash,
          user.role,
          user.department,
          hoursAgo(user.createdHoursAgo),
        ],
      );
      userIds[user.key] = rows[0].id;
    }

    const categoryIds = {};
    for (const [index, category] of categoriesSeed.entries()) {
      const { rows } = await client.query(
        `INSERT INTO categories (name, description, created_at)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [category.name, category.description, hoursAgo(24 * (150 - index))],
      );
      categoryIds[category.key] = rows[0].id;
    }

    const ticketIds = {};
    const userName = Object.fromEntries(usersSeed.map((user) => [user.key, user.fullName]));

    for (const ticket of ticketsSeed) {
      const createdAt = hoursAgo(ticket.createdHoursAgo);
      const { rows } = await client.query(
        `INSERT INTO tickets
           (title, description, status, priority, category_id, author_id, assignee_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
         RETURNING id`,
        [
          ticket.title,
          ticket.description,
          ticket.status,
          ticket.priority,
          categoryIds[ticket.category],
          userIds[ticket.author],
          ticket.assignee ? userIds[ticket.assignee] : null,
          createdAt,
        ],
      );
      const ticketId = rows[0].id;
      ticketIds[ticket.key] = ticketId;

      await client.query(
        `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, created_at)
         VALUES ($1, $2, 'created', NULL, 'Заявка создана', $3)`,
        [ticketId, userIds[ticket.author], createdAt],
      );

      if (ticket.status !== 'new') {
        const startedAt = new Date(createdAt.getTime() + 2 * HOUR);
        const effectiveStart = startedAt < new Date() ? startedAt : createdAt;
        await client.query(
          `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, created_at)
           VALUES ($1, $2, 'status', 'Новая', 'В работе', $3)`,
          [ticketId, ticket.assignee ? userIds[ticket.assignee] : userIds.admin, effectiveStart],
        );

        if (ticket.assignee) {
          await client.query(
            `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, created_at)
             VALUES ($1, $2, 'assignee', 'Не назначен', $3, $4)`,
            [ticketId, userIds.admin, userName[ticket.assignee], effectiveStart],
          );
        }

        if (ticket.status === 'done') {
          const doneAt = new Date(createdAt.getTime() + 24 * HOUR);
          const effectiveDone = doneAt < new Date() ? doneAt : new Date(createdAt.getTime() + 3 * HOUR);
          await client.query(
            `INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, created_at)
             VALUES ($1, $2, 'status', 'В работе', 'Выполнена', $3)`,
            [ticketId, ticket.assignee ? userIds[ticket.assignee] : userIds.admin, effectiveDone],
          );
        }
      }
    }

    for (const comment of commentsSeed) {
      await client.query(
        `INSERT INTO comments (ticket_id, author_id, content, created_at)
         VALUES ($1, $2, $3, $4)`,
        [
          ticketIds[comment.ticket],
          userIds[comment.author],
          comment.content,
          hoursAgo(comment.hoursAgo),
        ],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return {
    seeded: true,
    counts: {
      users: usersSeed.length,
      categories: categoriesSeed.length,
      tickets: ticketsSeed.length,
      comments: commentsSeed.length,
    },
  };
}

module.exports = { seed };
