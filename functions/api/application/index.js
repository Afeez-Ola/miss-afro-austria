import { applicationsAreOpen } from '../../../src/data/application-season.js';
import { requireUser } from '../../_lib/auth.js';
import { AUDITION_CITY, getOrCreateApplication, mapApplication } from '../../_lib/applications.js';
import {
  cleanText,
  csrfValid,
  fail,
  nowIso,
  ok,
  readJson,
} from '../../_lib/utils.js';

const EDITABLE = new Set(['draft', 'submitted']);
const TEXT_FIELDS = {
  fullName: ['full_name', 120],
  phone: ['phone', 60],
  city: ['city', 120],
  heritage: ['heritage', 160],
  residency: ['residency', 120],
  occupation: ['occupation', 160],
  instagram: ['instagram', 80],
  heard: ['heard', 120],
  photoLink: ['photo_link', 500],
};
const CONSENT_FIELDS = {
  consentTruthful: 'consent_truthful',
  consentAvailability: 'consent_availability',
  consentPrivacy: 'consent_privacy',
  newsletter: 'newsletter',
};

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;

  const row = await getOrCreateApplication(env, user);
  return ok({ application: mapApplication(row), submissionsOpen: applicationsAreOpen() });
}

export async function onRequestPut({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireUser(request, env);
  if (error) return error;

  if (!applicationsAreOpen()) return fail('Applications are closed. You can still track your status in the portal.', 409, 'applications_closed');

  if (!applicationsAreOpen()) {
    return fail('Applications are closed. You can still track your status in the portal.', 409, 'applications_closed');
  }

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const row = await getOrCreateApplication(env, user);
  if (!EDITABLE.has(row.status)) {
    return fail('This application has already moved to review and can no longer be edited.', 409, 'not_editable');
  }

  const sets = [];
  const values = [];

  for (const [key, [column, max]] of Object.entries(TEXT_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      sets.push(`${column} = ?`);
      values.push(cleanText(body[key], max));
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'statement')) {
    sets.push('statement = ?');
    values.push(cleanText(body.statement, 12000));
  }

  if (Object.prototype.hasOwnProperty.call(body, 'dateOfBirth')) {
    const date = cleanText(body.dateOfBirth, 10);
    sets.push('date_of_birth = ?');
    values.push(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '');
  }

  for (const [key, column] of Object.entries(CONSENT_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      sets.push(`${column} = ?`);
      values.push(body[key] ? 1 : 0);
    }
  }

  if (!sets.length) return ok({ application: mapApplication(row) });

  const timestamp = nowIso();
  sets.push('preferred_city = ?', 'updated_at = ?');
  values.push(AUDITION_CITY, timestamp, row.id);

  const updated = await env.DB.prepare(
    `UPDATE applications SET ${sets.join(', ')} WHERE id = ? AND status IN ('draft', 'submitted') RETURNING *`,
  ).bind(...values).first();
  if (!updated) return fail('This application has already moved to review and can no longer be edited.', 409, 'not_editable');
  return ok({ application: mapApplication(updated) });
}
