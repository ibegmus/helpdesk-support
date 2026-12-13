/* HelpDesk — progressive enhancement for the server-rendered pages. */
(function () {
  'use strict';

  const doc = document;
  const header = doc.getElementById('site-header');
  const nav = doc.getElementById('main-nav');
  const toggle = doc.getElementById('mobile-toggle');

  /* Sticky header shadow */
  if (header) {
    const syncHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 6);
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
  }

  /* Mobile navigation */
  if (nav && toggle) {
    const closeNav = () => {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      doc.body.classList.remove('nav-open');
    };

    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      doc.body.classList.toggle('nav-open', open);
    });

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) closeNav();
    });

    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        closeNav();
        toggle.focus();
      }
    });

    doc.addEventListener('click', (event) => {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      closeNav();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) closeNav();
    });
  }

  /* User dropdown: close on outside click / Escape */
  const userMenu = doc.querySelector('.user-menu');
  if (userMenu) {
    doc.addEventListener('click', (event) => {
      if (userMenu.open && !userMenu.contains(event.target)) userMenu.open = false;
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && userMenu.open) userMenu.open = false;
    });
  }

  /* Inline row editors: only one open at a time */
  const editors = Array.from(doc.querySelectorAll('details.row-editor'));
  if (editors.length) {
    doc.addEventListener('click', (event) => {
      editors.forEach((editor) => {
        if (editor.open && !editor.contains(event.target)) editor.open = false;
      });
    });
    editors.forEach((editor) => {
      editor.addEventListener('toggle', () => {
        if (!editor.open) return;
        editors.forEach((other) => {
          if (other !== editor) other.open = false;
        });
      });
    });
  }

  /* Flash toasts: manual close + auto hide */
  doc.querySelectorAll('[data-toast]').forEach((toast) => {
    let removed = false;
    const hide = () => {
      if (removed) return;
      removed = true;
      toast.classList.add('is-hiding');
      window.setTimeout(() => toast.remove(), 230);
    };

    const close = toast.querySelector('[data-toast-close]');
    if (close) close.addEventListener('click', hide);
    window.setTimeout(hide, 7000);
  });

  /* Show / hide password */
  doc.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const wrap = button.closest('.input-with-icon') || button.closest('.field');
      const input = wrap ? wrap.querySelector('input') : null;
      if (!input) return;

      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-label', visible ? 'Скрыть пароль' : 'Показать пароль');
      button.classList.toggle('is-visible', visible);
      input.focus({ preventScroll: true });
    });
  });

  /* Demo credentials on the login page */
  doc.querySelectorAll('[data-demo-email]').forEach((button) => {
    button.addEventListener('click', () => {
      const form = button.closest('.auth-card')?.querySelector('form') || doc.querySelector('.auth-form');
      if (!form) return;

      const email = form.querySelector('input[name="email"]');
      const password = form.querySelector('input[name="password"]');
      const submit = form.querySelector('button[type="submit"]');

      if (email) {
        email.value = button.dataset.demoEmail || '';
        email.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (password) {
        password.value = button.dataset.demoPassword || '';
        password.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (submit) submit.focus();
    });
  });

  /* Textarea character counter */
  doc.querySelectorAll('[data-counter]').forEach((textarea) => {
    const scope = textarea.closest('.field') || doc;
    const output = scope.querySelector('[data-counter-output]');
    if (!output) return;

    const max = Number(textarea.getAttribute('maxlength')) || 5000;
    const update = () => {
      output.textContent = `${textarea.value.length} / ${max}`;
      output.classList.toggle('is-near-limit', textarea.value.length > max * 0.9);
    };

    update();
    textarea.addEventListener('input', update);
  });

  /* Confirmation dialogs for destructive forms */
  doc.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      const message = form.getAttribute('data-confirm') || 'Вы уверены, что хотите выполнить это действие?';
      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    });
  });

  /* Keep the submit button from double-posting */
  doc.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (event.defaultPrevented) return;
      if (!form.checkValidity()) return;
      const button = form.querySelector('button[type="submit"]');
      if (!button || button.disabled) return;
      window.setTimeout(() => {
        button.disabled = true;
        button.classList.add('is-busy');
      }, 0);
    });
  });
})();
