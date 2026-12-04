import {
  api,
  formatDate,
  formatDateTime,
  requireAdmin,
  showToast,
  statusLabel,
} from './api.js';

function badge(status) {
  const span = document.createElement('span');
  span.className = `status-badge status-badge--${status}`;
  span.textContent = statusLabel(status);
  return span;
}

function textCell(value) {
  const cell = document.createElement('td');
  cell.textContent = value || '—';
  return cell;
}

function detailRow(label, value) {
  const wrapper = document.createElement('div');
  wrapper.className = 'detail';
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.textContent = value || '—';
  wrapper.append(term, description);
  return wrapper;
}

function emptyRow(colspan, message) {
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.colSpan = colspan;
  cell.className = 'admin-empty';
  cell.textContent = message;
  row.append(cell);
  return row;
}

function setStat(name, value) {
  document.querySelectorAll(`[data-stat="${name}"]`).forEach((element) => {
    element.textContent = String(value ?? '—');
  });
}

export async function initAdminDashboard() {
  if (!(await requireAdmin())) return;

  try {
    const [stats, list] = await Promise.all([
      api('/api/admin/stats'),
      api('/api/admin/applications?limit=6'),
    ]);

    const counts = stats.counts || {};
    const total = Object.values(counts).reduce((sum, value) => sum + Number(value), 0);
    setStat('total', total);
    setStat('submitted', Number(counts.submitted || 0) + Number(counts.under_review || 0));
    setStat('shortlisted', Number(counts.shortlisted || 0) + Number(counts.audition || 0));
    setStat('finalist', counts.finalist || 0);

    const rows = document.querySelector('[data-recent-rows]');
    if (rows) {
      rows.replaceChildren();
      if (!list.applications?.length) {
        rows.append(emptyRow(4, 'No applications yet.'));
      } else {
        for (const application of list.applications) {
          const row = document.createElement('tr');
          const applicant = document.createElement('td');
          const link = document.createElement('a');
          link.href = `/admin/application/?id=${application.id}`;
          link.textContent = application.fullName || 'Unnamed applicant';
          applicant.append(link);
          const status = document.createElement('td');
          status.append(badge(application.status));
          row.append(
            applicant,
            textCell(application.heritage),
            status,
            textCell(formatDate(application.updatedAt, { hour: '2-digit', minute: '2-digit' })),
          );
          rows.append(row);
        }
      }
    }

    const emails = document.querySelector('[data-email-summary]');
    if (emails) {
      const queued = stats.emails?.queued || 0;
      const sent = stats.emails?.sent || 0;
      const failed = stats.emails?.failed || 0;
      emails.textContent = `${sent} sent · ${queued} queued · ${failed} failed · ${stats.totalUsers || 0} portal accounts · ${stats.submittedLast7Days || 0} submitted in the last 7 days.`;
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

export async function initAdminApplications() {
  if (!(await requireAdmin())) return;

  const form = document.querySelector('[data-filter-form]');
  const rows = document.querySelector('[data-application-rows]');
  const summary = document.querySelector('[data-pagination-summary]');
  const prev = document.querySelector('[data-page-prev]');
  const next = document.querySelector('[data-page-next]');
  const params = new URLSearchParams(window.location.search);
  let currentPage = Math.max(1, Number(params.get('page')) || 1);
  let pages = 1;

  if (form) {
    const q = form.querySelector('[name="q"]');
    const status = form.querySelector('[name="status"]');
    if (q) q.value = params.get('q') || '';
    if (status) status.value = params.get('status') || '';
  }

  const load = async (page = 1) => {
    const q = form?.querySelector('[name="q"]')?.value.trim() || '';
    const status = form?.querySelector('[name="status"]')?.value || '';
    const query = new URLSearchParams();
    if (q) query.set('q', q);
    if (status) query.set('status', status);
    query.set('page', String(page));
    query.set('limit', '25');

    if (rows) {
      rows.replaceChildren();
      rows.append(emptyRow(8, 'Loading applications…'));
    }

    try {
      const data = await api(`/api/admin/applications?${query.toString()}`);
      currentPage = data.pagination.page;
      pages = data.pagination.pages;

      if (rows) {
        rows.replaceChildren();
        if (!data.applications.length) {
          rows.append(emptyRow(8, 'No applications match this filter yet.'));
        } else {
          for (const application of data.applications) {
            const row = document.createElement('tr');
            const applicant = document.createElement('td');
            const link = document.createElement('a');
            link.href = `/admin/application/?id=${application.id}`;
            link.textContent = application.fullName || 'Unnamed applicant';
            applicant.append(link);
            const statusCell = document.createElement('td');
            statusCell.append(badge(application.status));
            const action = document.createElement('td');
            const review = document.createElement('a');
            review.href = `/admin/application/?id=${application.id}`;
            review.textContent = 'Review';
            action.append(review);
            row.append(
              applicant,
              textCell(application.email),
              textCell(application.heritage),
              textCell(application.city),
              textCell(application.preferredCity),
              statusCell,
              textCell(formatDate(application.updatedAt)),
              action,
            );
            rows.append(row);
          }
        }
      }

      if (summary) {
        summary.textContent = `Page ${currentPage} of ${pages} · ${data.pagination.total} application${data.pagination.total === 1 ? '' : 's'}`;
      }
      if (prev instanceof HTMLButtonElement) prev.disabled = currentPage <= 1;
      if (next instanceof HTMLButtonElement) next.disabled = currentPage >= pages;

      const nextParams = new URLSearchParams();
      if (q) nextParams.set('q', q);
      if (status) nextParams.set('status', status);
      if (currentPage > 1) nextParams.set('page', String(currentPage));
      window.history.replaceState({}, '', `${window.location.pathname}${nextParams.toString() ? `?${nextParams}` : ''}`);
    } catch (error) {
      showToast(error.message, 'error');
      if (rows) rows.replaceChildren(emptyRow(8, 'Could not load applications.'));
    }
  };

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    load(1);
  });

  document.querySelector('[data-reset-filter]')?.addEventListener('click', () => {
    form?.querySelectorAll('input, select').forEach((input) => {
      if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) input.value = '';
    });
    load(1);
  });

  prev?.addEventListener('click', () => load(Math.max(1, currentPage - 1)));
  next?.addEventListener('click', () => load(Math.min(pages, currentPage + 1)));

  await load(currentPage);
}

export async function initAdminApplicationDetail() {
  if (!(await requireAdmin())) return;

  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) {
    showToast('No application selected.', 'error');
    return;
  }

  const nameEl = document.querySelector('[data-detail-name]');
  const subtitleEl = document.querySelector('[data-detail-subtitle]');
  const badgeEl = document.querySelector('[data-detail-badge]');
  const emailLink = document.querySelector('[data-detail-email]');
  const grid = document.querySelector('[data-detail-grid]');
  const statement = document.querySelector('[data-detail-statement]');
  const photos = document.querySelector('[data-detail-photos]');
  const statusSelect = document.querySelector('[data-detail-status]');
  const notes = document.querySelector('[data-detail-notes]');
  const saveButton = document.querySelector('[data-save-detail]');
  const savedText = document.querySelector('[data-detail-saved]');
  const eventsEl = document.querySelector('[data-detail-events]');

  const load = async () => {
    try {
      const { application, events } = await api(`/api/admin/applications/${id}`);
      if (nameEl) nameEl.textContent = application.fullName || 'Unnamed applicant';
      if (subtitleEl) subtitleEl.textContent = `${application.email} · ${application.heritage || 'Heritage not added'} · ${application.city || 'City not added'}`;
      if (badgeEl) {
        badgeEl.replaceChildren(badge(application.status));
      }
      if (emailLink instanceof HTMLAnchorElement) {
        emailLink.href = `mailto:${application.email}?subject=${encodeURIComponent('Miss Afro Austria 2027 — your application')}`;
      }

      if (grid) {
        grid.replaceChildren(
          detailRow('Application ID', application.id),
          detailRow('Email', application.email),
          detailRow('Phone / WhatsApp', application.phone),
          detailRow('Date of birth', application.dateOfBirth ? formatDate(`${application.dateOfBirth}T00:00:00`) : ''),
          detailRow('City in Austria', application.city),
          detailRow('Heritage', application.heritage),
          detailRow('Residency', application.residency),
          detailRow('Occupation', application.occupation),
          detailRow('Instagram', application.instagram),
          detailRow('Heard about us', application.heard),
          detailRow('Preferred audition city', application.preferredCity),
          detailRow('Photo link', application.photoLink),
          detailRow('Submitted', application.submittedAt ? formatDateTime(application.submittedAt) : 'Not submitted'),
          detailRow('Last updated', formatDateTime(application.updatedAt)),
        );
      }

      if (statement) statement.textContent = application.statement || 'No statement submitted yet.';

      if (photos) {
        photos.replaceChildren();
        const entries = [
          ['Headshot', application.photos.headshot],
          ['Full-length photograph', application.photos.fullLength],
        ];
        for (const [label, url] of entries) {
          if (!url) continue;
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          const image = document.createElement('img');
          image.src = url;
          image.alt = label;
          const caption = document.createElement('span');
          caption.className = 'admin-photo-label';
          caption.textContent = `${label} ↗`;
          link.append(image, caption);
          photos.append(link);
        }
        if (!photos.children.length) {
          const note = document.createElement('p');
          note.className = 'p-small';
          note.textContent = 'No photographs uploaded yet.';
          photos.append(note);
        }
      }

      if (statusSelect instanceof HTMLSelectElement) statusSelect.value = application.status;
      if (notes instanceof HTMLTextAreaElement) notes.value = application.adminNotes || '';

      if (eventsEl) {
        eventsEl.replaceChildren();
        if (!events.length) {
          const note = document.createElement('p');
          note.className = 'p-small';
          note.textContent = 'No activity recorded yet.';
          eventsEl.append(note);
        } else {
          for (const event of events) {
            const item = document.createElement('div');
            item.className = 'admin-event';
            const title = document.createElement('strong');
            title.textContent = event.type.replaceAll('_', ' ');
            item.append(title, document.createTextNode(`${event.note ? `${event.note} · ` : ''}${formatDateTime(event.created_at)}`));
            eventsEl.append(item);
          }
        }
      }
    } catch (error) {
      showToast(error.message, 'error');
      if (subtitleEl) subtitleEl.textContent = 'Could not load this application.';
    }
  };

  saveButton?.addEventListener('click', async () => {
    if (!(statusSelect instanceof HTMLSelectElement) || !(notes instanceof HTMLTextAreaElement)) return;
    if (saveButton instanceof HTMLButtonElement) {
      saveButton.disabled = true;
      saveButton.textContent = 'Saving…';
    }
    try {
      await api(`/api/admin/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusSelect.value, adminNotes: notes.value }),
      });
      showToast('Review saved.');
      await load();
      if (savedText) savedText.textContent = 'Saved. The applicant will be notified where relevant.';
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      if (saveButton instanceof HTMLButtonElement) {
        saveButton.disabled = false;
        saveButton.textContent = 'Save review';
      }
    }
  });

  await load();
}

export async function initAdminEmails() {
  if (!(await requireAdmin())) return;

  const rows = document.querySelector('[data-email-rows]');
  try {
    const { emails } = await api('/api/admin/emails');
    if (!rows) return;
    rows.replaceChildren();
    if (!emails.length) {
      rows.append(emptyRow(5, 'The outbox is empty.'));
      return;
    }
    for (const email of emails) {
      const row = document.createElement('tr');
      const status = document.createElement('td');
      status.textContent = email.status;
      row.append(
        textCell(email.to_email),
        textCell(email.subject),
        textCell(email.kind),
        status,
        textCell(formatDateTime(email.created_at)),
      );
      rows.append(row);
    }
  } catch (error) {
    showToast(error.message, 'error');
    if (rows) rows.replaceChildren(emptyRow(5, 'Could not load the outbox.'));
  }
}

export async function initAdminUsers() {
  if (!(await requireAdmin())) return;

  const form = document.querySelector('[data-user-search]');
  const rows = document.querySelector('[data-user-rows]');
  const count = document.querySelector('[data-user-count]');
  const previous = document.querySelector('[data-user-prev]');
  const next = document.querySelector('[data-user-next]');
  form.closest('[data-admin-content]').hidden = false;

  let page = 1;
  let query = '';
  let requestId = 0;

  async function loadUsers(targetPage) {
    const currentRequest = ++requestId;
    previous.disabled = true;
    next.disabled = true;
    count.textContent = 'Loading users…';
    rows.replaceChildren();

    try {
      const params = new URLSearchParams({ q: query, page: String(targetPage) });
      const { users, pagination } = await api(`/api/admin/users?${params}`);
      if (currentRequest !== requestId) return;

      page = pagination.page;
      count.textContent = `${pagination.total} ${pagination.total === 1 ? 'user' : 'users'} · Page ${page} of ${pagination.pages}`;
      previous.disabled = page <= 1;
      next.disabled = page >= pagination.pages;
      if (!users.length) rows.append(emptyRow(6, 'No matching accounts.'));

      for (const user of users) {
        const row = document.createElement('tr');
        const application = textCell('No application');
        if (user.application_id) {
          const link = document.createElement('a');
          link.className = 'portal-link';
          link.href = `/admin/application/?id=${encodeURIComponent(user.application_id)}`;
          link.textContent = statusLabel(user.application_status);
          application.replaceChildren(link);
        }
        row.append(
          textCell(user.full_name),
          textCell(user.email),
          textCell(user.role),
          textCell(formatDateTime(user.created_at)),
          textCell(user.last_login_at ? formatDateTime(user.last_login_at) : 'Never'),
          application,
        );
        rows.append(row);
      }
    } catch (error) {
      if (currentRequest !== requestId) return;
      count.textContent = 'Could not load users. Search again to retry.';
      showToast(error.message, 'error');
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    query = new FormData(form).get('q').trim();
    loadUsers(1);
  });
  previous.addEventListener('click', () => loadUsers(page - 1));
  next.addEventListener('click', () => loadUsers(page + 1));
  await loadUsers(1);
}
