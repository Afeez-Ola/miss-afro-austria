import { nowIso, uid } from './utils.js';

export const CONTESTANT_STATUSES = ['announced', 'finalist', 'winner', 'alumni'];
export const NEWS_STATUSES = ['draft', 'published'];

export function mapContestant(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    heritageCountry: row.heritage_country || '',
    city: row.city || '',
    bio: row.bio || '',
    quote: row.quote || '',
    imageUrl: row.image_key ? `/media/${row.image_key}` : null,
    videoUrl: row.video_url || '',
    year: row.year,
    status: row.status,
    published: Boolean(row.published),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNews(row, includeBody = false) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt || '',
    ...(includeBody ? { body: row.body || '' } : {}),
    imageUrl: row.image_key ? `/media/${row.image_key}` : null,
    category: row.category || 'Journal',
    status: row.status,
    author: row.author || 'Miss Afro Austria',
    publishedAt: row.published_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function uniqueSlug(env, table, desired, excludeId = null) {
  const base = desired || 'item';
  let candidate = base;
  for (let index = 2; index < 50; index += 1) {
    const row = await env.DB.prepare(
      `SELECT id FROM ${table} WHERE slug = ? ${excludeId ? 'AND id != ?' : ''} LIMIT 1`,
    )
      .bind(...(excludeId ? [candidate, excludeId] : [candidate]))
      .first();
    if (!row) return candidate;
    candidate = `${base}-${index}`;
  }
  return `${base}-${uid().slice(0, 6)}`;
}

export function validMediaKey(key) {
  return typeof key === 'string' && /^media-[a-z0-9-]+\.(jpg|jpeg|png|webp|heic)$/i.test(key);
}

export function contestantPayload(body) {
  const name = String(body.name || '').trim().slice(0, 120);
  const year = Number.parseInt(body.year, 10);
  const status = CONTESTANT_STATUSES.includes(body.status) ? body.status : 'finalist';
  return {
    name,
    heritage_country: String(body.heritageCountry || '').trim().slice(0, 120),
    city: String(body.city || '').trim().slice(0, 120),
    bio: String(body.bio || '').trim().slice(0, 6000),
    quote: String(body.quote || '').trim().slice(0, 600),
    image_key: validMediaKey(body.imageKey) ? body.imageKey : null,
    video_url: String(body.videoUrl || '').trim().slice(0, 500),
    year: Number.isNaN(year) ? 2027 : Math.min(2100, Math.max(2000, year)),
    status,
    published: body.published ? 1 : 0,
    sort_order: Number.parseInt(body.sortOrder, 10) || 0,
  };
}

export function newsPayload(body) {
  const title = String(body.title || '').trim().slice(0, 200);
  const status = NEWS_STATUSES.includes(body.status) ? body.status : 'draft';
  const publishedAt = status === 'published' ? (body.publishedAt || nowIso()) : null;
  return {
    title,
    excerpt: String(body.excerpt || '').trim().slice(0, 600),
    body: String(body.body || '').trim().slice(0, 60000),
    image_key: validMediaKey(body.imageKey) ? body.imageKey : null,
    category: String(body.category || 'Journal').trim().slice(0, 60) || 'Journal',
    status,
    author: String(body.author || 'Miss Afro Austria').trim().slice(0, 120) || 'Miss Afro Austria',
    published_at: publishedAt,
  };
}
