import { api } from './api.js';

export function initEnquiryForm() {
  const form = document.querySelector('[data-enquiry-form]');
  if (!(form instanceof HTMLFormElement)) return;

  const statusEl = form.querySelector('[data-enquiry-status]');
  const submitBtn = form.querySelector('[data-enquiry-submit]');
  const deckEl = document.querySelector('[data-partnership-deck]');
  const deckLocked = document.querySelector('[data-deck-locked]');
  const lang = form.dataset.lang === 'de' ? 'de' : 'en';

  const unlockDeck = () => {
    if (deckEl instanceof HTMLElement) deckEl.hidden = false;
    if (deckLocked instanceof HTMLElement) deckLocked.hidden = true;
  };

  if (window.sessionStorage.getItem('maa_deck_unlocked') === '1') {
    unlockDeck();
  }

  document.querySelectorAll('[data-print-deck]').forEach((btn) => {
    btn.addEventListener('click', () => window.print());
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const getValue = (name) => {
      const el = form.querySelector(`[name="${name}"]`);
      return el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
        ? el.value.trim()
        : '';
    };

    const payload = {
      kind: getValue('kind') || 'partnership',
      name: getValue('name'),
      email: getValue('email'),
      organisation: getValue('organisation'),
      role: getValue('role'),
      interest: getValue('interest'),
      message: getValue('message'),
      website: getValue('website'),
      language: lang,
    };

    if (statusEl) {
      statusEl.textContent = lang === 'de' ? 'Wird gesendet…' : 'Sending enquiry…';
      statusEl.classList.remove('is-error');
    }
    if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = true;

    try {
      await api('/api/enquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      window.sessionStorage.setItem('maa_deck_unlocked', '1');
      unlockDeck();
      form.reset();
      if (statusEl) {
        statusEl.textContent =
          lang === 'de'
            ? 'Vielen Dank — Ihre Anfrage ist eingegangen und das Dossier ist freigeschaltet.'
            : 'Thank you — your enquiry has been received and the 2027 brief is unlocked below.';
      }
      if (deckEl instanceof HTMLElement) {
        deckEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (error) {
      if (statusEl) {
        statusEl.textContent = error.message;
        statusEl.classList.add('is-error');
      }
    } finally {
      if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = false;
    }
  });
}

export function initNewsletterForms() {
  document.querySelectorAll('[data-newsletter-form]').forEach((form) => {
    if (!(form instanceof HTMLFormElement)) return;
    const statusEl = form.querySelector('[data-newsletter-status]');
    const submitBtn = form.querySelector('[type="submit"]');
    const lang = form.dataset.lang === 'de' ? 'de' : 'en';

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const emailInput = form.querySelector('[name="email"]');
      const nameInput = form.querySelector('[name="fullName"]');
      const langSelect = form.querySelector('[name="language"]');
      const consentInput = form.querySelector('[name="consent"]');
      const hpInput = form.querySelector('[name="website"]');

      const topicInputs = form.querySelectorAll('[name="topics"]:checked');
      const topics = [...topicInputs]
        .map((el) => (el instanceof HTMLInputElement ? el.value : ''))
        .filter(Boolean);

      const email = emailInput instanceof HTMLInputElement ? emailInput.value.trim() : '';
      const fullName = nameInput instanceof HTMLInputElement ? nameInput.value.trim() : '';
      const language =
        langSelect instanceof HTMLSelectElement ? langSelect.value : lang;
      const consent =
        consentInput instanceof HTMLInputElement ? consentInput.checked : true;
      const website = hpInput instanceof HTMLInputElement ? hpInput.value : '';

      if (statusEl) {
        statusEl.textContent =
          language === 'de' ? 'Anmeldung wird gesendet…' : 'Sending confirmation email…';
        statusEl.classList.remove('is-error');
      }
      if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = true;

      try {
        const result = await api('/api/newsletter/subscribe', {
          method: 'POST',
          body: JSON.stringify({
            email,
            fullName,
            language,
            topics: topics.length ? topics : ['season', 'events'],
            consent,
            website,
          }),
        });
        form.reset();
        if (statusEl) {
          statusEl.textContent =
            result.message ||
            (language === 'de'
              ? 'Fast fertig — bitte bestätigen Sie Ihre E-Mail-Adresse über den Link in Ihrem Postfach.'
              : 'Almost done — please check your inbox to confirm your subscription.');
        }
      } catch (error) {
        if (statusEl) {
          statusEl.textContent = error.message;
          statusEl.classList.add('is-error');
        }
      } finally {
        if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = false;
      }
    });
  });
}

export async function initNewsletterPortal() {
  const root = document.querySelector('[data-newsletter-portal]');
  if (!(root instanceof HTMLElement)) return;

  const params = new URLSearchParams(window.location.search);
  const confirmToken = params.get('confirm');
  const manageToken = params.get('manage');
  const unsubscribeToken = params.get('unsubscribe');

  const signupView = root.querySelector('[data-nl-signup]');
  const stateView = root.querySelector('[data-nl-state]');
  const stateTitle = root.querySelector('[data-nl-state-title]');
  const stateCopy = root.querySelector('[data-nl-state-copy]');
  const prefForm = root.querySelector('[data-nl-preferences]');
  const prefStatus = root.querySelector('[data-nl-pref-status]');

  const showState = (title, copy) => {
    if (signupView instanceof HTMLElement) signupView.hidden = true;
    if (stateView instanceof HTMLElement) stateView.hidden = false;
    if (stateTitle) stateTitle.textContent = title;
    if (stateCopy) stateCopy.textContent = copy;
  };

  if (confirmToken) {
    showState('Confirming your subscription…', 'Please wait a moment.');
    try {
      const data = await api('/api/newsletter/confirm', {
        method: 'POST',
        body: JSON.stringify({ token: confirmToken }),
      });
      const isDe = data.subscriber?.language === 'de';
      showState(
        isDe ? 'Anmeldung bestätigt.' : 'Subscription confirmed.',
        isDe
          ? `Vielen Dank — ${data.subscriber.email} ist nun für Updates zu Miss Afro Austria 2027 eingetragen.`
          : `Thank you — ${data.subscriber.email} is now confirmed for Miss Afro Austria 2027 updates.`,
      );
      if (data.subscriber?.manageToken && prefForm instanceof HTMLFormElement) {
        hydratePreferences(prefForm, data.subscriber, prefStatus);
      }
    } catch (error) {
      showState('Confirmation link invalid or expired.', error.message);
    }
    return;
  }

  const token = manageToken || unsubscribeToken;
  if (token) {
    showState('Loading your preferences…', 'Please wait a moment.');
    try {
      if (unsubscribeToken) {
        const data = await api('/api/newsletter/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ token: unsubscribeToken, action: 'unsubscribe' }),
        });
        showState(
          'You have been unsubscribed.',
          `${data.subscriber?.email || 'Your email address'} will no longer receive Miss Afro Austria updates.`,
        );
        return;
      }
      const data = await api(`/api/newsletter/preferences?token=${encodeURIComponent(token)}`);
      showState(
        data.subscriber.language === 'de' ? 'Newsletter-Einstellungen' : 'Newsletter preferences',
        data.subscriber.email,
      );
      if (prefForm instanceof HTMLFormElement) {
        hydratePreferences(prefForm, data.subscriber, prefStatus);
      }
    } catch (error) {
      showState('Preference link not found.', error.message);
    }
  }
}

function hydratePreferences(form, subscriber, statusEl) {
  form.hidden = false;
  const langSelect = form.querySelector('[name="language"]');
  if (langSelect instanceof HTMLSelectElement) {
    langSelect.value = subscriber.language === 'de' ? 'de' : 'en';
  }
  const topics = new Set(Array.isArray(subscriber.topics) ? subscriber.topics : []);
  form.querySelectorAll('[name="topics"]').forEach((box) => {
    if (box instanceof HTMLInputElement) box.checked = topics.has(box.value);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const selected = [...form.querySelectorAll('[name="topics"]:checked')]
      .map((el) => (el instanceof HTMLInputElement ? el.value : ''))
      .filter(Boolean);
    const language = langSelect instanceof HTMLSelectElement ? langSelect.value : 'en';
    try {
      await api('/api/newsletter/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          token: subscriber.manageToken,
          language,
          topics: selected,
          action: 'update',
        }),
      });
      if (statusEl) statusEl.textContent = language === 'de' ? 'Einstellungen gespeichert.' : 'Preferences saved.';
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message;
    }
  });

  const unsubBtn = form.querySelector('[data-nl-unsubscribe]');
  unsubBtn?.addEventListener('click', async () => {
    try {
      await api('/api/newsletter/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ token: subscriber.manageToken, action: 'unsubscribe' }),
      });
      if (statusEl) statusEl.textContent = 'You have been unsubscribed.';
      form.querySelectorAll('input, select, button').forEach((el) => {
        if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLButtonElement) {
          el.disabled = true;
        }
      });
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message;
    }
  });
}
