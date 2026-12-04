import { api } from './api.js';

export async function initAudienceVote() {
  const page = document.querySelector('[data-vote]');
  if (!page) return;

  const de = page.lang === 'de';
  const pick = (en, german) => de ? german : en;
  const form = page.querySelector('[data-vote-form]');
  const state = page.querySelector('[data-vote-state]');
  const feedback = page.querySelector('[data-vote-feedback]');
  const emailForm = page.querySelector('[data-vote-email]');
  const dialog = page.querySelector('[data-vote-confirm]');
  const date = new Intl.DateTimeFormat(de ? 'de-AT' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Vienna',
  });
  const errors = {
    invalid: pick('Enter a voting code and select a finalist.', 'Gib einen Abstimmungscode ein und wähle eine Finalistin.'),
    closed: pick('Voting is closed.', 'Die Abstimmung ist geschlossen.'),
    code_unavailable: pick('This code is expired, invalid, or has already been used.', 'Dieser Code ist abgelaufen, ungültig oder wurde bereits verwendet.'),
    email: pick('Enter a valid email address.', 'Gib eine gültige E-Mail-Adresse ein.'),
    viewer_unavailable: pick('Online viewer codes are unavailable.', 'Codes für Online-Zuschauer sind derzeit nicht verfügbar.'),
    delivery: pick('Could not send the code. Try again shortly.', 'Der Code konnte nicht gesendet werden. Versuche es in Kürze erneut.'),
  };
  const errorText = error => errors[error.code] || pick('Something went wrong. Please try again.', 'Etwas ist schiefgelaufen. Versuche es erneut.');

  let round;
  try {
    round = await api('/api/vote');
  } catch (error) {
    state.textContent = errorText(error);
    return;
  }

  state.textContent = {
    draft: pick('Voting details will be announced before the finale.', 'Die Abstimmungsdetails werden vor dem Finale bekannt gegeben.'),
    upcoming: pick('Voting has not opened yet.', 'Die Abstimmung hat noch nicht begonnen.'),
    open: pick('Voting is open. One vote per individual code.', 'Die Abstimmung ist geöffnet. Pro persönlichem Code ist eine Stimme möglich.'),
    closed: pick('Voting is closed. Results will be announced here.', 'Die Abstimmung ist geschlossen. Die Ergebnisse werden hier veröffentlicht.'),
    published: pick('The Audience Choice results are final.', 'Das Ergebnis für den Publikumspreis steht fest.'),
  }[round.state];

  if (round.opensAt && round.closesAt) {
    const windowEl = page.querySelector('[data-vote-window]');
    windowEl.textContent = `${date.format(round.opensAt)} – ${date.format(round.closesAt)} (${pick('Vienna time', 'Wiener Zeit')})`;
    windowEl.hidden = false;
  }

  if (round.state === 'published') {
    const winningVotes = round.results[0]?.votes || 0;
    const winners = round.results.filter(item => winningVotes > 0 && item.votes === winningVotes);
    page.querySelector('[data-vote-winners]').textContent = winners.length
      ? `${pick('Audience Choice', 'Publikumspreis')}: ${winners.map(item => item.name).join(', ')}`
      : pick('No ballots were cast.', 'Es wurden keine Stimmen abgegeben.');
    for (const result of round.results) {
      const row = document.createElement('li');
      row.textContent = `${result.name} · ${result.votes} ${pick(result.votes === 1 ? 'vote' : 'votes', result.votes === 1 ? 'Stimme' : 'Stimmen')}`;
      page.querySelector('[data-vote-tally]').append(row);
    }
    page.querySelector('[data-vote-results]').hidden = false;
    return;
  }

  if (round.state !== 'open') return;
  const options = page.querySelector('[data-vote-options]');
  for (const finalist of round.finalists) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'finalist';
    radio.value = finalist.id;
    radio.required = true;
    label.append(radio);
    if (finalist.imageUrl) {
      const img = document.createElement('img');
      img.src = finalist.imageUrl;
      img.alt = '';
      img.loading = 'lazy';
      label.append(img);
    }
    const name = document.createElement('strong');
    name.textContent = finalist.name;
    label.append(name);
    if (finalist.heritageCountry) label.append(finalist.heritageCountry);
    options.append(label);
  }
  form.hidden = false;
  emailForm.hidden = !round.viewerEmail;

  emailForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = emailForm.querySelector('button');
    const message = page.querySelector('[data-email-feedback]');
    button.disabled = true;
    try {
      await api('/api/vote', { method: 'POST', body: JSON.stringify({ action: 'email', email: new FormData(emailForm).get('email'), lang: page.lang }) });
      message.textContent = pick('If eligible, you will receive a code by email. Check your spam folder too.', 'Wenn du teilnahmeberechtigt bist, bekommst du einen Code per E-Mail. Prüfe auch den Spam-Ordner.');
    } catch (error) {
      message.textContent = errorText(error);
    } finally {
      button.disabled = false;
    }
  });

  let ballot;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    ballot = { code: fields.get('code'), finalistId: fields.get('finalist') };
    const finalist = round.finalists.find(item => item.id === ballot.finalistId);
    if (!finalist) return;
    dialog.returnValue = '';
    page.querySelector('[data-vote-choice]').textContent = finalist.name;
    dialog.showModal();
  });
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'confirm' || !ballot) return;
    const button = form.querySelector('button');
    button.disabled = true;
    feedback.textContent = pick('Recording your vote…', 'Deine Stimme wird erfasst …');
    try {
      const { receipt } = await api('/api/vote', { method: 'POST', body: JSON.stringify(ballot) });
      feedback.textContent = pick(`Vote recorded. Receipt: ${receipt}`, `Stimme erfasst. Bestätigung: ${receipt}`);
      form.reset();
      form.hidden = true;
      emailForm.hidden = true;
    } catch (error) {
      feedback.textContent = errorText(error);
    } finally {
      button.disabled = false;
    }
  });
}
