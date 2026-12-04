import { translatePortal } from '../data/portal-de.js';

export const portalGerman = () => document.documentElement.lang === 'de' && location.pathname.startsWith('/de/portal');
export const portalText = (message) => translatePortal(message, portalGerman());
export const portalHref = (path) => portalGerman() && path.startsWith('/portal/') ? '/de' + path : path;

export function getCookie(name) {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  const isForm = options.body instanceof FormData;

  if (options.body && !isForm) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    let csrf = getCookie('maa_csrf');
    if (!csrf) {
      await fetch('/api/auth/me', { credentials: 'same-origin' }).catch(() => {});
      csrf = getCookie('maa_csrf');
    }
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    error.code = data.code;
    error.errors = data.errors || {};
    throw error;
  }
  return data;
}

export async function uploadWithProgress(path, formData, onProgress) {
  let csrf = getCookie('maa_csrf');
  if (!csrf) {
    await fetch('/api/auth/me', { credentials: 'same-origin' }).catch(() => {});
    csrf = getCookie('maa_csrf');
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    xhr.withCredentials = true;
    if (csrf) xhr.setRequestHeader('X-CSRF-Token', csrf);

    xhr.upload.addEventListener('progress', (event) => {
      if (!onProgress || !event.lengthComputable || event.total <= 0) return;
      const percent = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
      onProgress(percent);
    });

    xhr.addEventListener('load', () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
        return;
      }
      const error = new Error(data.error || 'Upload failed. Please try again.');
      error.status = xhr.status;
      error.code = data.code;
      error.errors = data.errors || {};
      reject(error);
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading. Please check your connection.'));
    });

    xhr.addEventListener('abort', () => {
      reject(new Error('Upload cancelled.'));
    });

    xhr.send(formData);
  });
}

let toastTimer;

export function showToast(message, type = 'info') {
  const toast = document.querySelector('[data-toast]');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('is-error', type === 'error');
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 4200);
}

export function currentPath() {
  return `${window.location.pathname}${window.location.search}`;
}

export function redirectToLogin() {
  const next = encodeURIComponent(currentPath());
  const login = window.location.pathname.startsWith('/admin/') ? '/admin/login/' : portalHref('/portal/login/');
  window.location.href = `${login}?next=${next}`;
}

export async function requireUser() {
  try {
    const { user } = await api('/api/auth/me');
    return user;
  } catch (error) {
    if (error.status === 401) {
      redirectToLogin();
      return null;
    }
    throw error;
  }
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user) return null;
  if (user.role !== 'admin') {
    document.querySelectorAll('[data-admin-content]').forEach((element) => {
      if (element instanceof HTMLElement) element.hidden = true;
    });
    const denied = document.querySelector('[data-admin-denied]');
    if (denied) denied.hidden = false;
    return null;
  }
  return user;
}

export const STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'In review',
  shortlisted: 'Shortlisted',
  audition: 'Audition',
  finalist: 'Finalist',
  declined: 'Not selected',
  withdrawn: 'Withdrawn',
};

export const STATUS_ORDER = [
  'submitted',
  'under_review',
  'shortlisted',
  'audition',
  'finalist',
  'declined',
  'withdrawn',
  'draft',
];

export function statusLabel(status) {
  return portalText(STATUS_LABELS[status] || status);
}

export function statusBadge(status) {
  return `<span class="status-badge status-badge--${status}">${statusLabel(status)}</span>`;
}

export function formatDate(value, options = {}) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(portalGerman() ? 'de-AT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(date);
}

export function formatDateTime(value) {
  return formatDate(value, { hour: '2-digit', minute: '2-digit' });
}

export function wordCount(value) {
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function countdownText(deadline) {
  const end = new Date(deadline).getTime();
  const diff = end - Date.now();
  if (diff <= 0) return portalText('Applications have closed');
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  return portalGerman() ? `Noch ${days} Tage und ${hours} Stunden` : `${days} days, ${hours} hours left`;
}

export function setText(selector, value) {
  document.querySelectorAll(selector).forEach((element) => {
    element.textContent = value;
  });
}

export function setVisible(selector, visible) {
  document.querySelectorAll(selector).forEach((element) => {
    if (element instanceof HTMLElement) element.hidden = !visible;
  });
}
