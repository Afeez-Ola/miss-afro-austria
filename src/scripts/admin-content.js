import { api, formatDate, formatDateTime, requireAdmin, showToast, statusLabel } from './api.js';

function badgeFor(status) {
  const span = document.createElement('span');
  span.className = `status-badge status-badge--${status}`;
  span.textContent = statusLabel(status) === status ? status.charAt(0).toUpperCase() + status.slice(1) : statusLabel(status);
  return span;
}

function textCell(value) {
  const cell = document.createElement('td');
  cell.textContent = value || '—';
  return cell;
}

function badgeCell(status) {
  const cell = document.createElement('td');
  cell.append(badgeFor(status));
  return cell;
}

function setFormStatus(form, message, isError = false) {
  const el = form.querySelector('[data-form-status]');
  if (!el) return;
  el.textContent = message || '';
  el.style.color = isError ? 'var(--crimson)' : 'var(--muted)';
}

function showPreview(container, key) {
  if (!container) return;
  container.replaceChildren();
  if (!key) {
    container.textContent = 'No image';
    return;
  }
  const image = document.createElement('img');
  image.src = `/media/${key}`;
  image.alt = '';
  container.append(image);
}

async function uploadImage(file, form) {
  if (!file) return null;
  if (file.size > 12 * 1024 * 1024) {
    showToast('Images must be 12 MB or smaller.', 'error');
    return null;
  }
  const status = form.querySelector('[data-media-status]');
  if (status) status.textContent = 'Uploading…';
  const body = new FormData();
  body.append('file', file);
  try {
    const data = await api('/api/admin/media', { method: 'POST', body });
    if (status) status.textContent = 'Uploaded';
    const keyInput = form.querySelector('[data-field-image-key]');
    if (keyInput instanceof HTMLInputElement) keyInput.value = data.media.key;
    const keyLabel = form.querySelector('[data-media-key]');
    if (keyLabel) keyLabel.textContent = data.media.key;
    showPreview(form.querySelector('[data-media-preview]'), data.media.key);
    return data.media.key;
  } catch (error) {
    if (status) status.textContent = error.message;
    showToast(error.message, 'error');
    return null;
  }
}

function wireMedia(form) {
  const input = form.querySelector('[data-media-input]');
  const remove = form.querySelector('[data-media-remove]');
  input?.addEventListener('change', async () => {
    if (input instanceof HTMLInputElement && input.files?.[0]) {
      await uploadImage(input.files[0], form);
      input.value = '';
    }
  });
  remove?.addEventListener('click', () => {
    const keyInput = form.querySelector('[data-field-image-key]');
    if (keyInput instanceof HTMLInputElement) keyInput.value = '';
    const keyLabel = form.querySelector('[data-media-key]');
    if (keyLabel) keyLabel.textContent = '';
    showPreview(form.querySelector('[data-media-preview]'), null);
  });
}

function resetMedia(form) {
  const keyInput = form.querySelector('[data-field-image-key]');
  if (keyInput instanceof HTMLInputElement) keyInput.value = '';
  const keyLabel = form.querySelector('[data-media-key]');
  if (keyLabel) keyLabel.textContent = '';
  const status = form.querySelector('[data-media-status]');
  if (status) status.textContent = 'JPG, PNG, WebP or HEIC · max 12 MB';
  showPreview(form.querySelector('[data-media-preview]'), null);
}

export async function initAdminContestants() {
  if (!(await requireAdmin())) return;

  const editor = document.querySelector('[data-editor]');
  const form = document.querySelector('[data-contestant-form]');
  const rows = document.querySelector('[data-contestant-rows]');
  const title = document.querySelector('[data-editor-title]');
  let cache = [];
  if (!(form instanceof HTMLFormElement)) return;
  wireMedia(form);

  const field = (name) => form.querySelector(`[data-field-${name}]`);

  const openEditor = (item = null) => {
    form.reset();
    resetMedia(form);
    if (field('id') instanceof HTMLInputElement) field('id').value = item?.id || '';
    if (field('name') instanceof HTMLInputElement) field('name').value = item?.name || '';
    if (field('slug') instanceof HTMLInputElement) field('slug').value = item?.slug || '';
    if (field('heritage') instanceof HTMLInputElement) field('heritage').value = item?.heritageCountry || '';
    if (field('city') instanceof HTMLInputElement) field('city').value = item?.city || '';
    if (field('year') instanceof HTMLInputElement) field('year').value = String(item?.year || 2027);
    if (field('status') instanceof HTMLSelectElement) field('status').value = item?.status || 'finalist';
    if (field('order') instanceof HTMLInputElement) field('order').value = String(item?.sortOrder ?? 0);
    if (field('video') instanceof HTMLInputElement) field('video').value = item?.videoUrl || '';
    if (field('bio') instanceof HTMLTextAreaElement) field('bio').value = item?.bio || '';
    if (field('quote') instanceof HTMLTextAreaElement) field('quote').value = item?.quote || '';
    if (field('published') instanceof HTMLInputElement) field('published').checked = Boolean(item?.published);
    if (item?.imageUrl) {
      const key = item.imageUrl.replace('/media/', '');
      if (field('image-key') instanceof HTMLInputElement) field('image-key').value = key;
      const keyLabel = form.querySelector('[data-media-key]');
      if (keyLabel) keyLabel.textContent = key;
      showPreview(form.querySelector('[data-media-preview]'), key);
    }
    if (title) title.textContent = item ? 'Edit contestant' : 'New contestant';
    if (editor instanceof HTMLElement) {
      editor.hidden = false;
      editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setFormStatus(form, '');
    window.setTimeout(() => field('name')?.focus(), 150);
  };

  const closeEditor = () => {
    if (editor instanceof HTMLElement) editor.hidden = true;
    form.reset();
    resetMedia(form);
  };

  document.querySelectorAll('[data-new-contestant]').forEach((button) => {
    button.addEventListener('click', () => openEditor(null));
  });
  document.querySelectorAll('[data-editor-close]').forEach((button) => {
    button.addEventListener('click', closeEditor);
  });

  const load = async () => {
    try {
      const { contestants } = await api('/api/admin/contestants');
      cache = contestants;
      if (!rows) return;
      rows.replaceChildren();
      if (!contestants.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 8;
        cell.className = 'admin-empty';
        cell.textContent = 'No contestants yet. Create the first profile.';
        row.append(cell);
        rows.append(row);
        return;
      }
      for (const contestant of contestants) {
        const row = document.createElement('tr');
        const name = document.createElement('td');
        name.textContent = contestant.name;
        const published = document.createElement('td');
        published.textContent = contestant.published ? 'Yes' : 'No';
        const actions = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'admin-table__actions';
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.addEventListener('click', () => openEditor(contestant));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.className = 'is-danger';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Delete ${contestant.name}? This cannot be undone.`)) return;
          try {
            await api(`/api/admin/contestants/${contestant.id}`, { method: 'DELETE' });
            showToast('Contestant deleted.');
            await load();
          } catch (error) {
            showToast(error.message, 'error');
          }
        });
        wrap.append(edit, remove);
        actions.append(wrap);
        row.append(
          name,
          textCell(contestant.heritageCountry),
          textCell(contestant.city),
          textCell(String(contestant.year)),
          badgeCell(contestant.status),
          published,
          textCell(String(contestant.sortOrder)),
          actions,
        );
        rows.append(row);
      }
    } catch (error) {
      showToast(error.message, 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = field('name');
    if (!(name instanceof HTMLInputElement) || name.value.trim().length < 2) {
      setFormStatus(form, 'Please enter a name.', true);
      name?.focus();
      return;
    }
    const id = field('id');
    const payload = {
      name: name.value,
      slug: field('slug')?.value,
      heritageCountry: field('heritage')?.value,
      city: field('city')?.value,
      year: field('year')?.value,
      status: field('status')?.value,
      sortOrder: field('order')?.value,
      videoUrl: field('video')?.value,
      bio: field('bio')?.value,
      quote: field('quote')?.value,
      published: field('published') instanceof HTMLInputElement ? field('published').checked : false,
      imageKey: field('image-key')?.value,
    };
    const button = form.querySelector('[data-save-contestant]');
    if (button instanceof HTMLButtonElement) button.disabled = true;
    setFormStatus(form, 'Saving…');
    try {
      await api(id instanceof HTMLInputElement && id.value ? `/api/admin/contestants/${id.value}` : '/api/admin/contestants', {
        method: id instanceof HTMLInputElement && id.value ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Contestant saved.');
      closeEditor();
      await load();
    } catch (error) {
      setFormStatus(form, error.message, true);
    } finally {
      if (button instanceof HTMLButtonElement) button.disabled = false;
    }
  });

  await load();
}

export async function initAdminNews() {
  if (!(await requireAdmin())) return;

  const editor = document.querySelector('[data-editor]');
  const form = document.querySelector('[data-news-form]');
  const rows = document.querySelector('[data-news-rows]');
  const title = document.querySelector('[data-editor-title]');
  let cache = [];
  if (!(form instanceof HTMLFormElement)) return;
  wireMedia(form);

  const field = (name) => form.querySelector(`[data-field-${name}]`);
  const toLocalInput = (iso) => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
  };

  const openEditor = (item = null) => {
    form.reset();
    resetMedia(form);
    if (field('id') instanceof HTMLInputElement) field('id').value = item?.id || '';
    if (field('title') instanceof HTMLInputElement) field('title').value = item?.title || '';
    if (field('slug') instanceof HTMLInputElement) field('slug').value = item?.slug || '';
    if (field('category') instanceof HTMLInputElement) field('category').value = item?.category || 'Journal';
    if (field('author') instanceof HTMLInputElement) field('author').value = item?.author || 'Miss Afro Austria';
    if (field('status') instanceof HTMLSelectElement) field('status').value = item?.status || 'draft';
    if (field('published') instanceof HTMLInputElement) field('published').value = toLocalInput(item?.publishedAt);
    if (field('excerpt') instanceof HTMLTextAreaElement) field('excerpt').value = item?.excerpt || '';
    if (field('body') instanceof HTMLTextAreaElement) field('body').value = item?.body || '';
    if (item?.imageUrl) {
      const key = item.imageUrl.replace('/media/', '');
      if (field('image-key') instanceof HTMLInputElement) field('image-key').value = key;
      const keyLabel = form.querySelector('[data-media-key]');
      if (keyLabel) keyLabel.textContent = key;
      showPreview(form.querySelector('[data-media-preview]'), key);
    }
    if (title) title.textContent = item ? 'Edit article' : 'New article';
    if (editor instanceof HTMLElement) {
      editor.hidden = false;
      editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setFormStatus(form, '');
    window.setTimeout(() => field('title')?.focus(), 150);
  };

  const closeEditor = () => {
    if (editor instanceof HTMLElement) editor.hidden = true;
    form.reset();
    resetMedia(form);
  };

  document.querySelectorAll('[data-new-post]').forEach((button) => {
    button.addEventListener('click', () => openEditor(null));
  });
  document.querySelectorAll('[data-editor-close]').forEach((button) => {
    button.addEventListener('click', closeEditor);
  });

  const load = async () => {
    try {
      const { posts } = await api('/api/admin/news');
      cache = posts;
      if (!rows) return;
      rows.replaceChildren();
      if (!posts.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.className = 'admin-empty';
        cell.textContent = 'No articles yet. Write the first journal entry.';
        row.append(cell);
        rows.append(row);
        return;
      }
      for (const post of posts) {
        const row = document.createElement('tr');
        const titleCell = document.createElement('td');
        titleCell.textContent = post.title;
        const actions = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'admin-table__actions';
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.addEventListener('click', () => openEditor(post));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.className = 'is-danger';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
          try {
            await api(`/api/admin/news/${post.id}`, { method: 'DELETE' });
            showToast('Article deleted.');
            await load();
          } catch (error) {
            showToast(error.message, 'error');
          }
        });
        wrap.append(edit, remove);
        actions.append(wrap);
        row.append(
          titleCell,
          textCell(post.category),
          badgeCell(post.status),
          textCell(post.publishedAt ? formatDate(post.publishedAt) : '—'),
          textCell(formatDate(post.updatedAt)),
          actions,
        );
        rows.append(row);
      }
    } catch (error) {
      showToast(error.message, 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const titleInput = field('title');
    const body = field('body');
    if (!(titleInput instanceof HTMLInputElement) || titleInput.value.trim().length < 3) {
      setFormStatus(form, 'Please enter a title.', true);
      return;
    }
    if (!(body instanceof HTMLTextAreaElement) || body.value.trim().length < 20) {
      setFormStatus(form, 'Please write at least a short article.', true);
      return;
    }
    const id = field('id');
    const publishedValue = field('published')?.value;
    const payload = {
      title: titleInput.value,
      slug: field('slug')?.value,
      category: field('category')?.value,
      author: field('author')?.value,
      status: field('status')?.value,
      publishedAt: publishedValue ? new Date(publishedValue).toISOString() : null,
      excerpt: field('excerpt')?.value,
      body: body.value,
      imageKey: field('image-key')?.value,
    };
    const button = form.querySelector('[data-save-post]');
    if (button instanceof HTMLButtonElement) button.disabled = true;
    setFormStatus(form, 'Saving…');
    try {
      await api(id instanceof HTMLInputElement && id.value ? `/api/admin/news/${id.value}` : '/api/admin/news', {
        method: id instanceof HTMLInputElement && id.value ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Article saved.');
      closeEditor();
      await load();
    } catch (error) {
      setFormStatus(form, error.message, true);
    } finally {
      if (button instanceof HTMLButtonElement) button.disabled = false;
    }
  });

  await load();
}

export async function initAdminEnquiries() {
  if (!(await requireAdmin())) return;
  const rows = document.querySelector('[data-enquiry-rows]');
  if (!rows) return;

  const load = async () => {
    try {
      const { enquiries } = await api('/api/admin/enquiries');
      rows.replaceChildren();
      if (!enquiries.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 7;
        cell.className = 'admin-empty';
        cell.textContent = 'No press or partnership enquiries yet.';
        row.append(cell);
        rows.append(row);
        return;
      }
      for (const item of enquiries) {
        const row = document.createElement('tr');
        const nameCell = document.createElement('td');
        const strong = document.createElement('strong');
        strong.textContent = item.name;
        const email = document.createElement('div');
        email.className = 'p-small';
        email.textContent = item.email;
        nameCell.append(strong, email);

        const actions = document.createElement('td');
        const select = document.createElement('select');
        select.ariaLabel = `Update status for ${item.name}`;
        for (const value of ['new', 'replied', 'archived']) {
          const opt = document.createElement('option');
          opt.value = value;
          opt.textContent = value.charAt(0).toUpperCase() + value.slice(1);
          if (item.status === value) opt.selected = true;
          select.append(opt);
        }
        select.addEventListener('change', async () => {
          try {
            await api(`/api/admin/enquiries/${item.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: select.value }),
            });
            showToast('Enquiry status updated.');
            await load();
          } catch (error) {
            showToast(error.message, 'error');
          }
        });
        actions.append(select);

        row.append(
          nameCell,
          textCell(item.kind),
          textCell([item.organisation, item.role].filter(Boolean).join(' · ')),
          textCell(item.interest || item.message?.slice(0, 60)),
          badgeCell(item.status === 'new' ? 'submitted' : item.status === 'replied' ? 'published' : 'alumni'),
          textCell(formatDateTime(item.created_at)),
          actions,
        );
        rows.append(row);
      }
    } catch (error) {
      showToast(error.message, 'error');
    }
  };

  await load();
}

export async function initAdminNewsletter() {
  if (!(await requireAdmin())) return;
  const rows = document.querySelector('[data-subscriber-rows]');
  const summary = document.querySelector('[data-subscriber-summary]');
  if (!rows) return;

  try {
    const { subscribers, counts } = await api('/api/admin/newsletter');
    if (summary) {
      summary.textContent = `${counts?.confirmed || 0} confirmed · ${counts?.pending || 0} pending double opt-in · ${counts?.unsubscribed || 0} unsubscribed`;
    }
    rows.replaceChildren();
    if (!subscribers.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.className = 'admin-empty';
      cell.textContent = 'No newsletter subscribers yet.';
      row.append(cell);
      rows.append(row);
      return;
    }
    for (const sub of subscribers) {
      const row = document.createElement('tr');
      let topicsText = '—';
      try {
        const parsed = JSON.parse(sub.topics || '[]');
        if (Array.isArray(parsed) && parsed.length) topicsText = parsed.join(', ');
      } catch {}
      row.append(
        textCell(sub.email),
        textCell(sub.full_name),
        textCell((sub.language || 'en').toUpperCase()),
        badgeCell(sub.status === 'confirmed' ? 'published' : sub.status === 'pending' ? 'under_review' : 'alumni'),
        textCell(`${topicsText} · ${formatDateTime(sub.updated_at)}`),
      );
      rows.append(row);
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}
