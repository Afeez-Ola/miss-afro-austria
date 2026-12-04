import { ageFromDate, isEmail, wordCount } from './utils.js';

export const APPLICATION_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'shortlisted',
  'audition',
  'finalist',
  'declined',
  'withdrawn',
];

export const RESIDENCY_OPTIONS = [
  'Austrian citizen',
  'Austrian permanent resident',
  'Valid residence permit',
  'Visa or other legal right to participate',
  'Other — I will explain by email',
];

export const AUDITION_CITIES = [
  'Vienna',
  'Graz',
  'Linz',
  'Salzburg',
  'I can travel to any city',
];

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function validateRegistration({ fullName, email, password, acceptTerms }) {
  const errors = {};
  if (!fullName || fullName.trim().length < 2) errors.fullName = 'Please enter your full name.';
  if (fullName && fullName.length > 80) errors.fullName = 'Please keep your name under 80 characters.';
  if (!isEmail(email)) errors.email = 'Please enter a valid email address.';
  if (!password || password.length < 8) errors.password = 'Use at least 8 characters.';
  if (password && password.length > 120) errors.password = 'Please use fewer than 120 characters.';
  if (acceptTerms !== true) errors.acceptTerms = 'Please accept the terms and privacy policy.';
  return errors;
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!isEmail(email)) errors.email = 'Please enter a valid email address.';
  if (!password) errors.password = 'Please enter your password.';
  return errors;
}

export function validateApplicationForSubmit(application) {
  const errors = {};

  if (!application.full_name || application.full_name.trim().length < 2) {
    errors.fullName = 'Please enter your full name.';
  }
  if (!application.date_of_birth) {
    errors.dateOfBirth = 'Please enter your date of birth.';
  } else {
    const age = ageFromDate(application.date_of_birth);
    if (age === null) errors.dateOfBirth = 'Please enter a valid date of birth.';
    else if (age < 18 || age > 25) errors.dateOfBirth = 'Applicants must be 18–25 at the time of application.';
  }
  if (!application.phone || application.phone.replace(/\D/g, '').length < 6) {
    errors.phone = 'Please enter a phone number we can reach you on.';
  }
  if (!application.city || application.city.trim().length < 2) {
    errors.city = 'Please enter the city you live in.';
  }
  if (!application.heritage || application.heritage.trim().length < 2) {
    errors.heritage = 'Please tell us your country or countries of heritage.';
  }
  if (!RESIDENCY_OPTIONS.includes(application.residency)) {
    errors.residency = 'Please choose your residency status.';
  }
  const words = wordCount(application.statement);
  if (!application.statement || words < 200) {
    errors.statement = `Your statement is ${words} words. Please write at least 200 words.`;
  } else if (words > 300) {
    errors.statement = `Your statement is ${words} words. Please keep it to 300 words or fewer.`;
  }
  if (!AUDITION_CITIES.includes(application.preferred_city)) {
    errors.preferredCity = 'Please choose a preferred audition city.';
  }
  if (!application.headshot_key) errors.headshot = 'Please upload a headshot.';
  if (!application.full_length_key) errors.fullLength = 'Please upload a full-length photograph.';
  if (application.photo_link && !/^https?:\/\/\S+$/i.test(application.photo_link)) {
    errors.photoLink = 'Please use a full link beginning with http:// or https://.';
  }
  if (!application.consent_truthful) errors.consentTruthful = 'Please confirm your information is true.';
  if (!application.consent_availability) errors.consentAvailability = 'Please confirm your availability.';
  if (!application.consent_privacy) errors.consentPrivacy = 'Please accept the privacy policy.';

  return errors;
}
