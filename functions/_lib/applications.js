import { nowIso, uid } from './utils.js';

export const AUDITION_CITY = 'Vienna';

export function mapApplication(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    fullName: row.full_name || '',
    dateOfBirth: row.date_of_birth || '',
    phone: row.phone || '',
    city: row.city || '',
    heritage: row.heritage || '',
    residency: row.residency || '',
    occupation: row.occupation || '',
    instagram: row.instagram || '',
    heard: row.heard || '',
    statement: row.statement || '',
    preferredCity: AUDITION_CITY,
    photoLink: row.photo_link || '',
    consents: {
      truthful: Boolean(row.consent_truthful),
      availability: Boolean(row.consent_availability),
      privacy: Boolean(row.consent_privacy),
      newsletter: Boolean(row.newsletter),
    },
    photos: {
      headshot: Boolean(row.headshot_key),
      fullLength: Boolean(row.full_length_key),
    },
    submittedAt: row.submitted_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getOrCreateApplication(env, user) {
  let row = await env.DB.prepare('SELECT * FROM applications WHERE user_id = ? LIMIT 1')
    .bind(user.id)
    .first();

  if (!row) {
    const id = uid();
    const timestamp = nowIso();
    await env.DB.prepare(
      `INSERT INTO applications (id, user_id, status, full_name, preferred_city, created_at, updated_at)
       VALUES (?, ?, 'draft', ?, ?, ?, ?)`,
    )
      .bind(id, user.id, user.full_name || '', AUDITION_CITY, timestamp, timestamp)
      .run();
    row = await env.DB.prepare('SELECT * FROM applications WHERE id = ?').bind(id).first();
  }

  return row;
}

export async function getApplicationById(env, id) {
  return env.DB.prepare('SELECT * FROM applications WHERE id = ? LIMIT 1').bind(id).first();
}

export async function logApplicationEvent(env, applicationId, actorUserId, type, note = null) {
  await env.DB.prepare(
    'INSERT INTO application_events (application_id, actor_user_id, type, note, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(applicationId, actorUserId || null, type, note, nowIso())
    .run();
}
