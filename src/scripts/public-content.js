import { formatDate } from './api.js';

const STATUS_LABELS = {
  announced: 'Announced',
  finalist: '2027 Finalist',
  winner: 'Titleholder',
  alumni: 'Alumna',
};

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'MAA';
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function safeHttpUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function createPlaceholder(className, label) {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = label;
  return el;
}

function populateSelect(select, values, defaultLabel) {
  if (!(select instanceof HTMLSelectElement)) return;
  const previous = select.value;
  select.replaceChildren();
  const first = document.createElement('option');
  first.value = '';
  first.textContent = defaultLabel;
  select.append(first);
  for (const value of values) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.append(option);
  }
  if (values.includes(previous)) select.value = previous;
}

function renderFormattedBody(container, body) {
  container.replaceChildren();
  const blocks = String(body || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  for (const block of blocks) {
    if (block.startsWith('## ')) {
      const heading = document.createElement('h2');
      heading.textContent = block.slice(3).trim();
      container.append(heading);
    } else if (block.startsWith('> ')) {
      const quote = document.createElement('blockquote');
      quote.textContent = block
        .split('\n')
        .map((line) => line.replace(/^>\s?/, ''))
        .join(' ');
      container.append(quote);
    } else {
      const paragraph = document.createElement('p');
      paragraph.textContent = block;
      container.append(paragraph);
    }
  }
}

export async function initContestants() {
  const grid = document.querySelector('[data-cast-grid]');
  if (!grid) return;

  const loading = document.querySelector('[data-cast-loading]');
  const empty = document.querySelector('[data-cast-empty]');
  const filtersHead = document.querySelector('[data-cast-filters]');
  const searchInput = document.querySelector('[data-cast-search]');
  const heritageSelect = document.querySelector('[data-cast-heritage]');
  const citySelect = document.querySelector('[data-cast-city]');

  const dialog = document.querySelector('[data-cast-dialog]');
  const dialogImage = document.querySelector('[data-cast-dialog-image]');
  const dialogMeta = document.querySelector('[data-cast-dialog-meta]');
  const dialogName = document.querySelector('[data-cast-dialog-name]');
  const dialogQuote = document.querySelector('[data-cast-dialog-quote]');
  const dialogBio = document.querySelector('[data-cast-dialog-bio]');
  const dialogVideo = document.querySelector('[data-cast-dialog-video]');
  const dialogClose = document.querySelector('[data-cast-dialog-close]');

  let allContestants = [];

  const openProfile = (contestant) => {
    if (!(dialog instanceof HTMLDialogElement)) return;
    if (dialogImage) {
      dialogImage.replaceChildren();
      if (contestant.imageUrl) {
        const img = document.createElement('img');
        img.src = contestant.imageUrl;
        img.alt = contestant.name;
        dialogImage.append(img);
      } else {
        dialogImage.append(createPlaceholder('cast-dialog__placeholder', initials(contestant.name)));
      }
    }
    const metaParts = [
      contestant.heritageCountry,
      contestant.city,
      contestant.year ? String(contestant.year) : '',
      STATUS_LABELS[contestant.status] || contestant.status,
    ].filter(Boolean);
    if (dialogMeta) dialogMeta.textContent = metaParts.join(' · ');
    if (dialogName) dialogName.textContent = contestant.name;
    if (dialogQuote) {
      dialogQuote.textContent = contestant.quote ? `“${contestant.quote}”` : '';
      dialogQuote.hidden = !contestant.quote;
    }
    if (dialogBio) {
      dialogBio.textContent =
        contestant.bio || 'Profile details for the 2027 season will be updated shortly.';
    }
    if (dialogVideo instanceof HTMLAnchorElement) {
      const safeUrl = safeHttpUrl(contestant.videoUrl);
      dialogVideo.hidden = !safeUrl;
      if (safeUrl) dialogVideo.href = safeUrl;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('contestant', contestant.slug);
    window.history.replaceState({}, '', url);

    if (!dialog.open) dialog.showModal();
  };

  const closeProfile = () => {
    if (dialog instanceof HTMLDialogElement && dialog.open) dialog.close();
  };

  if (dialog instanceof HTMLDialogElement) {
    dialogClose?.addEventListener('click', closeProfile);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeProfile();
    });
    dialog.addEventListener('close', () => {
      const url = new URL(window.location.href);
      if (url.searchParams.has('contestant')) {
        url.searchParams.delete('contestant');
        window.history.replaceState({}, '', url);
      }
    });
  }

  const renderList = () => {
    const query =
      searchInput instanceof HTMLInputElement ? searchInput.value.trim().toLowerCase() : '';
    const heritage =
      heritageSelect instanceof HTMLSelectElement ? heritageSelect.value : '';
    const city = citySelect instanceof HTMLSelectElement ? citySelect.value : '';

    const filtered = allContestants.filter((item) => {
      if (heritage && item.heritageCountry !== heritage) return false;
      if (city && item.city !== city) return false;
      if (query) {
        const haystack = [item.name, item.heritageCountry, item.city, item.bio]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    grid.replaceChildren();
    if (!allContestants.length) {
      if (filtersHead instanceof HTMLElement) filtersHead.hidden = true;
      if (empty instanceof HTMLElement) empty.hidden = false;
      return;
    }

    if (filtersHead instanceof HTMLElement) filtersHead.hidden = false;
    if (empty instanceof HTMLElement) empty.hidden = filtered.length > 0;

    if (!filtered.length) {
      const title = empty?.querySelector('.empty-state__title');
      const copy = empty?.querySelector('.empty-state__copy');
      if (title) title.textContent = 'No contestants match this filter.';
      if (copy) copy.textContent = 'Try clearing the search or choosing another heritage country or city.';
      return;
    }

    for (const item of filtered) {
      const card = document.createElement('article');
      card.className = 'cast-card';

      const mediaBtn = document.createElement('button');
      mediaBtn.type = 'button';
      mediaBtn.className = 'cast-card__media';
      mediaBtn.setAttribute('aria-label', `Open ${item.name} profile`);
      mediaBtn.addEventListener('click', () => openProfile(item));

      if (item.imageUrl) {
        const img = document.createElement('img');
        img.src = item.imageUrl;
        img.alt = item.name;
        img.loading = 'lazy';
        mediaBtn.append(img);
      } else {
        mediaBtn.append(createPlaceholder('cast-card__placeholder', initials(item.name)));
      }

      const badge = document.createElement('span');
      badge.className = `cast-card__status cast-pill cast-pill--${item.status}`;
      badge.textContent = STATUS_LABELS[item.status] || item.status;
      mediaBtn.append(badge);

      const body = document.createElement('div');
      body.className = 'cast-card__body';

      const name = document.createElement('h3');
      name.className = 'cast-card__name';
      name.textContent = item.name;

      const meta = document.createElement('p');
      meta.className = 'cast-card__meta';
      meta.textContent = [item.heritageCountry, item.city].filter(Boolean).join(' · ') || '2027 Season';

      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'cast-card__action';
      action.textContent = 'Read profile →';
      action.addEventListener('click', () => openProfile(item));

      body.append(name, meta, action);
      card.append(mediaBtn, body);
      grid.append(card);
    }
  };

  searchInput?.addEventListener('input', renderList);
  heritageSelect?.addEventListener('change', renderList);
  citySelect?.addEventListener('change', renderList);

  try {
    const response = await fetch('/api/contestants');
    const data = await response.json().catch(() => ({}));
    allContestants = Array.isArray(data.contestants) ? data.contestants : [];

    const heritages = [...new Set(allContestants.map((c) => c.heritageCountry).filter(Boolean))].sort();
    const cities = [...new Set(allContestants.map((c) => c.city).filter(Boolean))].sort();
    populateSelect(heritageSelect, heritages, 'All heritages');
    populateSelect(citySelect, cities, 'All cities');

    if (loading instanceof HTMLElement) loading.hidden = true;
    renderList();

    const initialSlug = new URLSearchParams(window.location.search).get('contestant');
    if (initialSlug) {
      const found = allContestants.find((c) => c.slug === initialSlug);
      if (found) openProfile(found);
    }
  } catch {
    if (loading instanceof HTMLElement) loading.hidden = true;
    if (empty instanceof HTMLElement) empty.hidden = false;
  }
}

export async function initJournal() {
  const listWrap = document.querySelector('[data-news-list]');
  const articleWrap = document.querySelector('[data-news-article]');
  if (!listWrap && !articleWrap) return;

  const params = new URLSearchParams(window.location.search);
  const slug = params.get('article') || params.get('slug');

  if (slug && articleWrap instanceof HTMLElement) {
    if (listWrap instanceof HTMLElement) listWrap.hidden = true;
    articleWrap.hidden = false;

    const metaEl = articleWrap.querySelector('[data-article-meta]');
    const titleEl = articleWrap.querySelector('[data-article-title]');
    const imageEl = articleWrap.querySelector('[data-article-image]');
    const bodyEl = articleWrap.querySelector('[data-article-body]');

    if (titleEl) titleEl.textContent = 'Loading story…';

    try {
      const response = await fetch(`/api/news/${encodeURIComponent(slug)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.post) {
        if (titleEl) titleEl.textContent = 'Story not found.';
        if (bodyEl) {
          bodyEl.replaceChildren();
          const p = document.createElement('p');
          p.textContent = 'This journal entry could not be found or has not been published yet.';
          bodyEl.append(p);
        }
        return;
      }

      const post = data.post;
      document.title = `${post.title} — Miss Afro Austria 2027`;
      const parts = [
        post.category,
        post.publishedAt ? formatDate(post.publishedAt) : '',
        post.author,
      ].filter(Boolean);
      if (metaEl) metaEl.textContent = parts.join(' · ');
      if (titleEl) titleEl.textContent = post.title;
      if (imageEl instanceof HTMLElement) {
        imageEl.replaceChildren();
        if (post.imageUrl) {
          const img = document.createElement('img');
          img.src = post.imageUrl;
          img.alt = post.title;
          imageEl.append(img);
          imageEl.hidden = false;
        } else {
          imageEl.hidden = true;
        }
      }
      if (bodyEl) renderFormattedBody(bodyEl, post.body);
    } catch {
      if (titleEl) titleEl.textContent = 'Unable to load this story.';
    }
    return;
  }

  const grid = document.querySelector('[data-news-grid]');
  const loading = document.querySelector('[data-news-loading]');
  const empty = document.querySelector('[data-news-empty]');
  const categorySelect = document.querySelector('[data-news-category]');
  let allPosts = [];

  const renderPosts = () => {
    if (!grid) return;
    const chosenCategory =
      categorySelect instanceof HTMLSelectElement ? categorySelect.value : '';
    const filtered = chosenCategory
      ? allPosts.filter((post) => post.category === chosenCategory)
      : allPosts;

    grid.replaceChildren();
    if (!filtered.length) {
      if (empty instanceof HTMLElement) empty.hidden = false;
      return;
    }
    if (empty instanceof HTMLElement) empty.hidden = true;

    for (const post of filtered) {
      const card = document.createElement('article');
      card.className = 'journal-card';

      const href = `/news/?article=${encodeURIComponent(post.slug)}`;
      const mediaLink = document.createElement('a');
      mediaLink.className = 'journal-card__media';
      mediaLink.href = href;
      if (post.imageUrl) {
        const img = document.createElement('img');
        img.src = post.imageUrl;
        img.alt = post.title;
        img.loading = 'lazy';
        mediaLink.append(img);
      } else {
        mediaLink.append(createPlaceholder('journal-card__placeholder', post.category || 'Journal'));
      }

      const body = document.createElement('div');
      body.className = 'journal-card__body';

      const meta = document.createElement('p');
      meta.className = 'journal-card__meta';
      meta.textContent = [
        post.category,
        post.publishedAt ? formatDate(post.publishedAt) : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const title = document.createElement('h3');
      title.className = 'journal-card__title';
      title.textContent = post.title;

      const excerpt = document.createElement('p');
      excerpt.className = 'journal-card__excerpt';
      excerpt.textContent = post.excerpt || '';

      const link = document.createElement('a');
      link.className = 'journal-card__link';
      link.href = href;
      link.textContent = 'Read story →';

      body.append(meta, title, excerpt, link);
      card.append(mediaLink, body);
      grid.append(card);
    }
  };

  categorySelect?.addEventListener('change', renderPosts);

  try {
    const response = await fetch('/api/news?limit=50');
    const data = await response.json().catch(() => ({}));
    allPosts = Array.isArray(data.posts) ? data.posts : [];

    const categories = [...new Set(allPosts.map((p) => p.category).filter(Boolean))].sort();
    populateSelect(categorySelect, categories, 'All categories');

    if (loading instanceof HTMLElement) loading.hidden = true;
    renderPosts();
  } catch {
    if (loading instanceof HTMLElement) loading.hidden = true;
    if (empty instanceof HTMLElement) empty.hidden = false;
  }
}

export async function initHallOfFame() {
  const grid = document.querySelector('[data-alumni-grid]');
  const loading = document.querySelector('[data-alumni-loading]');
  const empty = document.querySelector('[data-alumni-empty]');
  if (!grid) return;

  try {
    const response = await fetch('/api/contestants');
    const data = await response.json().catch(() => ({}));
    const list = (Array.isArray(data.contestants) ? data.contestants : []).filter(
      (item) => item.status === 'winner' || item.status === 'alumni',
    );
    if (loading instanceof HTMLElement) loading.hidden = true;

    if (!list.length) {
      if (empty instanceof HTMLElement) empty.hidden = false;
      return;
    }

    grid.replaceChildren();
    for (const item of list) {
      const card = document.createElement('article');
      card.className = 'cast-card';

      const media = document.createElement('div');
      media.className = 'cast-card__media';
      media.style.cursor = 'default';
      if (item.imageUrl) {
        const img = document.createElement('img');
        img.src = item.imageUrl;
        img.alt = item.name;
        img.loading = 'lazy';
        media.append(img);
      } else {
        media.append(createPlaceholder('cast-card__placeholder', String(item.year || '2001')));
      }

      const badge = document.createElement('span');
      badge.className = `cast-card__status cast-pill cast-pill--${item.status}`;
      badge.textContent = `${item.year || ''} · ${STATUS_LABELS[item.status] || item.status}`;
      media.append(badge);

      const body = document.createElement('div');
      body.className = 'cast-card__body';

      const name = document.createElement('h3');
      name.className = 'cast-card__name';
      name.textContent = item.name;

      const meta = document.createElement('p');
      meta.className = 'cast-card__meta';
      meta.textContent = [item.heritageCountry, item.city].filter(Boolean).join(' · ') || 'Miss Afro Legacy';

      body.append(name, meta);
      if (item.quote) {
        const quote = document.createElement('p');
        quote.className = 'journal-card__excerpt';
        quote.textContent = `“${item.quote}”`;
        body.append(quote);
      }
      if (item.bio) {
        const bio = document.createElement('p');
        bio.className = 'journal-card__excerpt';
        bio.textContent = item.bio;
        body.append(bio);
      }

      card.append(media, body);
      grid.append(card);
    }
  } catch {
    if (loading instanceof HTMLElement) loading.hidden = true;
    if (empty instanceof HTMLElement) empty.hidden = false;
  }
}
