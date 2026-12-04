import { api, portalHref, portalText as t } from './api.js';

function nextPath(admin = false) {
  const value = new URLSearchParams(window.location.search).get('next');
  if (admin) return value?.startsWith('/admin/') && !value.startsWith('/admin/login/') ? value : '/admin/';
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return portalHref('/portal/');
  return portalHref(value);
}

function showFormError(form, message) {
  const alert = form.querySelector('[data-auth-error]');
  if (!alert) return;
  alert.textContent = t(message);
  alert.hidden = !message;
}

function clearFieldErrors(form) {
  form.querySelectorAll('[data-error-for]').forEach((element) => {
    element.textContent = '';
    element.classList.remove('is-visible');
  });
  form.querySelectorAll('[aria-invalid]').forEach((element) => element.removeAttribute('aria-invalid'));
}

function applyFieldErrors(form, errors) {
  for (const [field, message] of Object.entries(errors || {})) {
    const input = form.querySelector(`[name="${field}"]`);
    const target = form.querySelector(`[data-error-for="${field}"]`);
    if (input) input.setAttribute('aria-invalid', 'true');
    if (target) {
      target.textContent = t(message);
      target.classList.add('is-visible');
    }
  }
  const first = form.querySelector('[aria-invalid="true"]');
  if (first instanceof HTMLElement) first.focus();
}

async function redirectIfSignedIn(admin = false) {
  try {
    const { user } = await api('/api/auth/me');
    if (!admin || user.role === 'admin') window.location.replace(nextPath(admin));
  } catch {
    // Not signed in — stay on the page.
  }
}

export function initLogin(admin = false) {
  const form = document.querySelector('[data-login-form]');
  if (!form) return;
  redirectIfSignedIn(admin);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormError(form, '');
    clearFieldErrors(form);

    const submit = form.querySelector('button[type="submit"]');
    const data = new FormData(form);
    if (submit instanceof HTMLButtonElement) {
      submit.disabled = true;
      submit.dataset.label = submit.textContent || 'Sign in';
      submit.textContent = t('Signing in…');
    }

    try {
      await api(admin ? '/api/auth/admin-login' : '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: data.get('email'),
          password: data.get('password'),
        }),
      });
      window.location.href = nextPath(admin);
    } catch (error) {
      showFormError(form, error.message);
      applyFieldErrors(form, error.errors);
      if (submit instanceof HTMLButtonElement) {
        submit.disabled = false;
        submit.textContent = submit.dataset.label || 'Sign in';
      }
    }
  });
}

export function initRegister() {
  const form = document.querySelector('[data-register-form]');
  if (!form) return;
  redirectIfSignedIn();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormError(form, '');
    clearFieldErrors(form);

    const data = new FormData(form);
    const password = String(data.get('password') || '');
    const confirm = String(data.get('confirmPassword') || '');

    if (password !== confirm) {
      applyFieldErrors(form, { confirmPassword: 'The passwords do not match.' });
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    if (submit instanceof HTMLButtonElement) {
      submit.disabled = true;
      submit.dataset.label = submit.textContent || 'Create account';
      submit.textContent = t('Creating your account…');
    }

    try {
      await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: data.get('fullName'),
          email: data.get('email'),
          password,
          acceptTerms: data.get('acceptTerms') === 'on',
        }),
      });
      window.location.href = portalHref('/portal/apply/');
    } catch (error) {
      showFormError(form, error.message);
      applyFieldErrors(form, error.errors);
      if (submit instanceof HTMLButtonElement) {
        submit.disabled = false;
        submit.textContent = submit.dataset.label || 'Create account';
      }
    }
  });
}
