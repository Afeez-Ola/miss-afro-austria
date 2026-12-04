import {
  api,
  portalGerman,
  portalText as t,
  formatDate,
  requireUser,
  showToast,
  statusLabel,
  uploadWithProgress,
  wordCount,
} from './api.js';

const API_KIND = { headshot: 'headshot', fullLength: 'full_length' };
const URL_KIND = { headshot: 'headshot', fullLength: 'full-length' };
const FIELD_STEP = {
  fullName: 1,
  dateOfBirth: 1,
  phone: 1,
  city: 1,
  heritage: 1,
  residency: 1,
  statement: 2,
  preferredCity: 2,
  headshot: 3,
  fullLength: 3,
  photoLink: 3,
  consentTruthful: 4,
  consentAvailability: 4,
  consentPrivacy: 4,
};

export async function initApplication() {
  const form = document.querySelector('[data-application-form]');
  if (!form) return;

  const user = await requireUser();
  if (!user) return;

  const layout = document.querySelector('[data-app-layout]');
  const locked = document.querySelector('[data-locked]');
  const submittedPanel = document.querySelector('[data-submitted-panel]');
  const alert = document.querySelector('[data-form-alert]');
  const saveState = document.querySelector('[data-save-state]');
  const saveRetryButton = document.querySelector('[data-save-retry]');
  const wordEl = document.querySelector('[data-word-count]');
  const emailInput = document.querySelector('[data-user-email]');
  const submitButton = form.querySelector('[data-submit]');

  const state = {
    application: null,
    step: 1,
    saving: false,
    pending: false,
    timer: null,
    retryTimer: null,
    dirty: false,
    editVersion: 0,
    submitting: false,
    photos: { headshot: false, fullLength: false },
    submitted: false,
  };

  if (emailInput instanceof HTMLInputElement) emailInput.value = user.email;

  const dob = form.querySelector('[data-field="dateOfBirth"]');
  if (dob instanceof HTMLInputElement) {
    const today = new Date();
    const latest = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    const earliest = new Date(today.getFullYear() - 25, today.getMonth(), today.getDate());
    const iso = (date) => {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 10);
    };
    dob.max = iso(latest);
    dob.min = iso(earliest);
  }

  const setSaveState = (message, kind = 'idle', showRetry = false) => {
    if (saveState instanceof HTMLElement) {
      saveState.textContent = t(message);
      saveState.dataset.state = kind;
    }
    if (saveRetryButton instanceof HTMLButtonElement) {
      saveRetryButton.hidden = !showRetry;
    }
  };

  const showAlert = (message, tone = 'error') => {
    if (!(alert instanceof HTMLElement)) return;
    alert.textContent = t(message || '');
    alert.hidden = !message;
    alert.classList.toggle('form-alert--gold', tone === 'gold');
  };

  const clearErrors = () => {
    form.querySelectorAll('[data-error-for]').forEach((element) => {
      element.textContent = '';
      element.classList.remove('is-visible');
    });
    form.querySelectorAll('[aria-invalid="true"]').forEach((element) => {
      element.removeAttribute('aria-invalid');
    });
  };

  const showErrors = (errors) => {
    clearErrors();
    let first = null;
    for (const [field, message] of Object.entries(errors || {})) {
      const target = form.querySelector(`[data-error-for="${field}"]`);
      const input = form.querySelector(`[data-field="${field}"]`);
      if (target) {
        const wordError = field === 'statement' && portalGerman() && /^Your statement is (\d+) words\./.exec(message);
        target.textContent = wordError
          ? `Dein Text hat ${wordError[1]} Wörter. Schreibe zwischen 200 und 300 Wörter.`
          : t(message);
        target.classList.add('is-visible');
      }
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        if (!first) first = field;
      }
    }
    return first;
  };

  const fieldValue = (name) => {
    const element = form.querySelector(`[data-field="${name}"]`);
    if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
      return element.value;
    }
    return '';
  };

  const checked = (name) => {
    const element = form.querySelector(`[data-field="${name}"]`);
    return element instanceof HTMLInputElement ? element.checked : false;
  };

  const collect = () => ({
    fullName: fieldValue('fullName'),
    dateOfBirth: fieldValue('dateOfBirth'),
    phone: fieldValue('phone'),
    city: fieldValue('city'),
    heritage: fieldValue('heritage'),
    residency: fieldValue('residency'),
    occupation: fieldValue('occupation'),
    instagram: fieldValue('instagram'),
    heard: fieldValue('heard'),
    statement: fieldValue('statement'),
    preferredCity: fieldValue('preferredCity'),
    photoLink: fieldValue('photoLink'),
    consentTruthful: checked('consentTruthful'),
    consentAvailability: checked('consentAvailability'),
    consentPrivacy: checked('consentPrivacy'),
    newsletter: checked('newsletter'),
  });

  const updateWordCount = () => {
    if (!(wordEl instanceof HTMLElement)) return;
    const count = wordCount(fieldValue('statement'));
    wordEl.textContent = `${count} / 200–300 ${portalGerman() ? 'Wörter' : 'words'}`;
    wordEl.classList.toggle('is-over', count > 300);
  };

  const populate = (application) => {
    const values = {
      fullName: application.fullName,
      dateOfBirth: application.dateOfBirth,
      phone: application.phone,
      city: application.city,
      heritage: application.heritage,
      residency: application.residency,
      occupation: application.occupation,
      instagram: application.instagram,
      heard: application.heard,
      statement: application.statement,
      preferredCity: application.preferredCity,
      photoLink: application.photoLink,
    };

    for (const [name, value] of Object.entries(values)) {
      const element = form.querySelector(`[data-field="${name}"]`);
      if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
        element.value = value || '';
      }
    }

    for (const name of ['consentTruthful', 'consentAvailability', 'consentPrivacy', 'newsletter']) {
      const element = form.querySelector(`[data-field="${name}"]`);
      if (element instanceof HTMLInputElement) element.checked = Boolean(application.consents?.[name === 'consentTruthful' ? 'truthful' : name === 'consentAvailability' ? 'availability' : name === 'consentPrivacy' ? 'privacy' : 'newsletter']);
    }

    state.photos.headshot = Boolean(application.photos?.headshot);
    state.photos.fullLength = Boolean(application.photos?.fullLength);
    for (const kind of ['headshot', 'fullLength']) {
      if (state.photos[kind]) showPhoto(kind, `/api/application/photo/${URL_KIND[kind]}?t=${Date.now()}`);
    }

    updateWordCount();
    if (submitButton) {
      submitButton.textContent = t(application.status === 'submitted' ? 'Update application' : 'Submit application');
    }
    if (application.status === 'submitted') {
      showAlert('Submitted — you can still edit and resubmit until the deadline or the start of review.', 'gold');
    }
  };

  const showPhoto = (kind, src) => {
    const image = form.querySelector(`[data-photo-preview="${kind}"]`);
    const placeholder = form.querySelector(`[data-photo-placeholder="${kind}"]`);
    if (image instanceof HTMLImageElement) {
      image.src = src;
      image.hidden = false;
    }
    if (placeholder instanceof HTMLElement) placeholder.hidden = true;
  };

  const showLocked = (application, closed = false) => {
    if (layout instanceof HTMLElement) layout.hidden = true;
    if (submittedPanel instanceof HTMLElement) submittedPanel.hidden = true;
    if (!(locked instanceof HTMLElement)) return;
    locked.hidden = false;
    const title = locked.querySelector('[data-locked-title]');
    const copy = locked.querySelector('[data-locked-copy]');
    const labels = {
      under_review: 'Your application is in review.',
      shortlisted: 'You have been shortlisted.',
      audition: 'You are in the audition stage.',
      finalist: 'You are a 2027 finalist.',
      declined: 'Thank you for applying.',
      withdrawn: 'Your application is withdrawn.',
    };
    if (title) title.textContent = t(closed ? 'Applications have closed' : labels[application.status] || 'Your application is with the team.');
    if (copy) {
      copy.textContent =
        closed
          ? t('The application deadline has passed. You can still track your status here.')
          : application.status === 'declined'
            ? t('Your application was not taken forward this year. We are grateful for the care you put into it.')
            : portalGerman()
              ? `Dein Status lautet „${statusLabel(application.status)}“. Das Team meldet sich mit den nächsten Schritten.`
              : `Your application status is now “${statusLabel(application.status)}”. The team will be in touch with the next step.`;
    }
  };

  const saveDraft = async ({ retryCount = 0, throwOnError = false } = {}) => {
    if (!state.application || state.submitted || (state.submitting && !throwOnError)) return false;
    window.clearTimeout(state.timer);
    window.clearTimeout(state.retryTimer);
    state.retryTimer = null;
    if (state.saving) {
      state.pending = true;
      return true;
    }
    const version = state.editVersion;
    state.saving = true;
    setSaveState('Saving…', 'saving', false);
    try {
      const { application } = await api('/api/application', {
        method: 'PUT',
        body: JSON.stringify(collect()),
      });
      state.application = application;
      state.dirty = state.editVersion !== version;
      if (!state.dirty) setSaveState('Saved just now', 'saved', false);
      return true;
    } catch (error) {
      if (!throwOnError && retryCount < 2 && error.status !== 409) {
        const delay = 2000 * (retryCount + 1);
        setSaveState(portalGerman() ? `Erneuter Speicherversuch (${retryCount + 1}/2) …` : `Retrying save (${retryCount + 1}/2)…`, 'saving', false);
        state.retryTimer = window.setTimeout(() => {
          state.retryTimer = null;
          saveDraft({ retryCount: retryCount + 1 });
        }, delay);
        return false;
      }
      setSaveState('Could not save — check your connection', 'error', true);
      showToast(t(error.message), 'error');
      if (throwOnError) throw error;
      return false;
    } finally {
      state.saving = false;
      if (state.pending) {
        state.pending = false;
        saveDraft();
      }
    }
  };

  const scheduleSave = () => {
    state.editVersion += 1;
    state.dirty = true;
    setSaveState('Unsaved changes', 'idle', false);
    window.clearTimeout(state.timer);
    window.clearTimeout(state.retryTimer);
    state.retryTimer = null;
    state.timer = window.setTimeout(() => saveDraft(), 900);
  };

  saveRetryButton?.addEventListener('click', () => {
    saveDraft();
  });

  const validateStep = (step) => {
    const values = collect();
    const errors = {};

    if (step === 1) {
      if (!values.fullName || values.fullName.trim().length < 2) errors.fullName = 'Please enter your full name.';
      if (!values.dateOfBirth) {
        errors.dateOfBirth = 'Please enter your date of birth.';
      } else {
        const birth = new Date(`${values.dateOfBirth}T00:00:00`);
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const month = today.getMonth() - birth.getMonth();
        if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
        if (Number.isNaN(age) || age < 18 || age > 25) {
          errors.dateOfBirth = 'Applicants must be 18–25 at the time of application.';
        }
      }
      if (!values.phone || values.phone.replace(/\D/g, '').length < 6) errors.phone = 'Please enter a reachable phone number.';
      if (!values.city || values.city.trim().length < 2) errors.city = 'Please enter your city in Austria.';
      if (!values.heritage || values.heritage.trim().length < 2) errors.heritage = 'Please enter your heritage country.';
      if (!values.residency) errors.residency = 'Please choose your residency status.';
    }

    if (step === 2) {
      const count = wordCount(values.statement);
      if (count < 200) errors.statement = portalGerman() ? `Dein Text hat ${count} Wörter. Schreibe mindestens 200 Wörter.` : `Your statement is ${count} words. Please write at least 200 words.`;
      else if (count > 300) errors.statement = portalGerman() ? `Dein Text hat ${count} Wörter. Kürze ihn auf höchstens 300 Wörter.` : `Your statement is ${count} words. Please keep it to 300 words or fewer.`;
      if (!values.preferredCity) errors.preferredCity = 'Please choose a preferred audition city.';
    }

    if (step === 3) {
      if (!state.photos.headshot) errors.headshot = 'Please upload a headshot.';
      if (!state.photos.fullLength) errors.fullLength = 'Please upload a full-length photograph.';
      if (values.photoLink && !/^https?:\/\//i.test(values.photoLink)) errors.photoLink = 'Please use a full link beginning with http:// or https://.';
    }

    if (step === 4) {
      if (!values.consentTruthful) errors.consentTruthful = 'Please confirm your information is true.';
      if (!values.consentAvailability) errors.consentAvailability = 'Please confirm your availability.';
      if (!values.consentPrivacy) errors.consentPrivacy = 'Please accept the privacy policy.';
    }

    return errors;
  };

  const validateAll = () => {
    const errors = {};
    for (const step of [1, 2, 3, 4]) Object.assign(errors, validateStep(step));
    return errors;
  };

  const validateStepsBefore = (targetStep) => {
    const errors = {};
    for (let step = 1; step < targetStep; step += 1) {
      Object.assign(errors, validateStep(step));
    }
    return errors;
  };

  const goToStep = (step, focusFirst = false, scroll = true) => {
    state.step = Math.min(4, Math.max(1, step));
    form.querySelectorAll('[data-step-panel]').forEach((panel) => {
      panel.classList.toggle('is-active', Number(panel.dataset.stepPanel) === state.step);
    });
    document.querySelectorAll('[data-step-go]').forEach((button) => {
      const value = Number(button.dataset.stepGo);
      button.classList.toggle('is-active', value === state.step);
      button.classList.toggle('is-done', value < state.step);
    });
    if (state.step === 4) renderReview();
    if (scroll) {
      const top = form.getBoundingClientRect().top + window.scrollY - 20;
      window.scrollTo({ top, behavior: 'smooth' });
    }
    if (focusFirst) {
      window.requestAnimationFrame(() => {
        const invalid = form.querySelector('[aria-invalid="true"]');
        if (invalid instanceof HTMLElement) invalid.focus();
      });
    }
  };

  const reviewBlock = (title, rows, step, statement = false, photos = false) => {
    const block = document.createElement('section');
    block.className = 'review-block';
    const head = document.createElement('div');
    head.className = 'review-block__head';
    const heading = document.createElement('h3');
    heading.className = 'review-block__title';
    heading.textContent = t(title);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'review-block__edit';
    edit.textContent = t('Edit');
    edit.addEventListener('click', () => goToStep(step));
    head.append(heading, edit);
    block.append(head);

    const list = document.createElement('dl');
    list.className = 'detail-list detail-list--single';
    for (const [label, value] of rows) {
      if (!value) continue;
      const wrapper = document.createElement('div');
      wrapper.className = 'detail';
      const term = document.createElement('dt');
      term.textContent = t(label);
      const description = document.createElement('dd');
      description.textContent = value;
      wrapper.append(term, description);
      list.append(wrapper);
    }
    block.append(list);

    if (statement) {
      const text = document.createElement('p');
      text.className = 'review-statement';
      text.textContent = fieldValue('statement');
      block.append(text);
    }

    if (photos) {
      const gallery = document.createElement('div');
      gallery.className = 'review-photos';
      for (const kind of ['headshot', 'fullLength']) {
        const preview = form.querySelector(`[data-photo-preview="${kind}"]`);
        if (preview instanceof HTMLImageElement && !preview.hidden) {
          const image = document.createElement('img');
          image.src = preview.src;
          image.alt = t(kind === 'headshot' ? 'Headshot' : 'Full-length photograph');
          gallery.append(image);
        }
      }
      block.append(gallery);
    }

    return block;
  };

  const renderReview = () => {
    const container = form.querySelector('[data-review]');
    if (!container) return;
    container.replaceChildren();
    const values = collect();

    container.append(
      reviewBlock('About you', [
        ['Full name', values.fullName],
        ['Date of birth', values.dateOfBirth ? formatDate(`${values.dateOfBirth}T00:00:00`) : ''],
        ['Email', user.email],
        ['Phone', values.phone],
        ['City', values.city],
        ['Heritage', values.heritage],
        ['Residency', values.residency],
        ['Occupation', values.occupation],
        ['Instagram', values.instagram],
      ], 1),
      reviewBlock('Your story', [['Preferred audition city', values.preferredCity]], 2, true),
      reviewBlock('Photographs', [['Additional photos', values.photoLink]], 3, false, true),
    );
  };

  const uploadPhoto = async (kind, file) => {
    if (!file) return;
    const status = form.querySelector(`[data-upload-status="${kind}"]`);
    const progressWrap = form.querySelector(`[data-upload-progress="${kind}"]`);
    const progressBar = progressWrap?.querySelector('.upload-progress__bar');
    const errorTarget = form.querySelector(`[data-error-for="${kind}"]`);
    const setStatus = (message, dataState) => {
      if (status instanceof HTMLElement) {
        status.textContent = t(message);
        status.dataset.state = dataState || '';
      }
    };
    const setProgress = (percent, visible) => {
      if (progressWrap instanceof HTMLElement) progressWrap.hidden = !visible;
      if (progressBar instanceof HTMLElement) progressBar.style.width = `${percent}%`;
    };

    if (file.size > 5 * 1024 * 1024) {
      setStatus('Too large — 5 MB maximum', 'error');
      setProgress(0, false);
      if (errorTarget) {
        errorTarget.textContent = t('Please choose a photo smaller than 5 MB.');
        errorTarget.classList.add('is-visible');
      }
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    showPhoto(kind, objectUrl);
    setStatus(portalGerman() ? 'Wird hochgeladen … 0%' : 'Uploading… 0%', 'uploading');
    setProgress(0, true);
    if (errorTarget) {
      errorTarget.textContent = '';
      errorTarget.classList.remove('is-visible');
    }

    const body = new FormData();
    body.append('kind', API_KIND[kind]);
    body.append('file', file);

    try {
      await uploadWithProgress('/api/application/photos', body, (percent) => {
        setProgress(percent, true);
        setStatus(percent >= 100 ? 'Processing…' : `${portalGerman() ? 'Wird hochgeladen …' : 'Uploading…'} ${percent}%`, 'uploading');
      });
      state.photos[kind] = true;
      showPhoto(kind, `/api/application/photo/${URL_KIND[kind]}?t=${Date.now()}`);
      setProgress(100, false);
      setStatus('Uploaded ✓', 'done');
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      state.photos[kind] = false;
      setProgress(0, false);
      setStatus(error.message, 'error');
      const image = form.querySelector(`[data-photo-preview="${kind}"]`);
      const placeholder = form.querySelector(`[data-photo-placeholder="${kind}"]`);
      if (image instanceof HTMLImageElement) {
        image.hidden = true;
        image.removeAttribute('src');
      }
      if (placeholder instanceof HTMLElement) placeholder.hidden = false;
      URL.revokeObjectURL(objectUrl);
    }
  };

  form.querySelectorAll('[data-field]').forEach((element) => {
    element.addEventListener('input', () => {
      if (element.getAttribute('data-field') === 'statement') updateWordCount();
      scheduleSave();
    });
    element.addEventListener('change', () => {
      if (element.getAttribute('data-field') === 'statement') updateWordCount();
      scheduleSave();
    });
  });

  form.querySelectorAll('[data-photo-input]').forEach((input) => {
    input.addEventListener('change', () => {
      if (input instanceof HTMLInputElement && input.files?.[0]) {
        uploadPhoto(input.dataset.photoInput, input.files[0]);
      }
    });
  });

  form.querySelectorAll('[data-next-step]').forEach((button) => {
    button.addEventListener('click', () => {
      const errors = validateStep(state.step);
      if (Object.keys(errors).length) {
        showErrors(errors);
        showAlert('Please complete the highlighted fields.', 'error');
        goToStep(state.step, true, false);
        return;
      }
      showAlert('');
      clearErrors();
      saveDraft();
      goToStep(state.step + 1);
    });
  });

  form.querySelectorAll('[data-prev-step]').forEach((button) => {
    button.addEventListener('click', () => goToStep(state.step - 1));
  });

  document.querySelectorAll('[data-step-go]').forEach((button) => {
    button.addEventListener('click', () => {
      const target = Number(button.dataset.stepGo);
      if (target > state.step) {
        const errors = validateStepsBefore(target);
        if (Object.keys(errors).length) {
          const first = showErrors(errors);
          showAlert('Please complete the highlighted fields before moving on.', 'error');
          goToStep(first ? FIELD_STEP[first] || state.step : state.step, true, false);
          return;
        }
        clearErrors();
        showAlert('');
      }
      saveDraft();
      goToStep(target);
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.submitting || state.submitted || !state.application) return;
    const errors = validateAll();
    if (Object.keys(errors).length) {
      const first = showErrors(errors);
      showAlert('Please complete the highlighted fields before submitting.', 'error');
      if (first) goToStep(FIELD_STEP[first] || 1, true);
      return;
    }

    showAlert('');
    clearErrors();
    state.submitting = true;
    form.inert = true;
    if (submitButton instanceof HTMLButtonElement) {
      submitButton.disabled = true;
      submitButton.dataset.label = submitButton.textContent || 'Submit application';
      submitButton.textContent = t('Submitting…');
    }

    try {
      window.clearTimeout(state.timer);
      window.clearTimeout(state.retryTimer);
      state.retryTimer = null;
      while (state.saving) {
        await new Promise((resolve) => window.setTimeout(resolve, 40));
      }
      await saveDraft({ throwOnError: true });
      const { application } = await api('/api/application/submit', { method: 'POST' });
      state.application = application;
      state.submitted = true;
      if (layout instanceof HTMLElement) layout.hidden = true;
      if (submittedPanel instanceof HTMLElement) {
        submittedPanel.hidden = false;
        submittedPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast(t('Application received. You can track its status from your dashboard.'));
    } catch (error) {
      showAlert(error.message, 'error');
      if (error.errors) showErrors(error.errors);
      if (submitButton instanceof HTMLButtonElement) {
        submitButton.disabled = false;
        submitButton.textContent = submitButton.dataset.label || 'Submit application';
      }
    } finally {
      state.submitting = false;
      form.inert = false;
    }
  });

  try {
    const { application, submissionsOpen } = await api('/api/application');
    state.application = application;
    const editable = ['draft', 'submitted'].includes(application.status);
    if (!editable || submissionsOpen === false) {
      showLocked(application, editable && submissionsOpen === false);
      setSaveState('Application locked', 'saved');
      return;
    }
    populate(application);
    if (layout instanceof HTMLElement) layout.hidden = false;
    if (state.application.status === 'draft') setSaveState('Draft saved', 'saved');
    else setSaveState('Submitted — editable until review', 'saved');
    goToStep(1, false, false);
  } catch (error) {
    setSaveState('Could not load your application', 'error');
    showAlert(error.message, 'error');
  }

  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || state.step >= 4) return;
    if (event.target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    const next = form.querySelector('[data-next-step]');
    if (next instanceof HTMLButtonElement) next.click();
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.dirty) {
      event.preventDefault();
    }
  });
}
