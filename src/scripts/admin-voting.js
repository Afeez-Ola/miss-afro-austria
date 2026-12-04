import { api, requireAdmin } from './api.js';

function csv(filename, rows) {
  const cell = value => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(new Blob([rows.map(row => row.map(cell).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function initAdminVoting() {
  if (!await requireAdmin()) return;
  const get = selector => document.querySelector(selector);
  const setup = get('[data-round-setup]');
  const codeForm = get('[data-voting-codes]');
  const feedback = get('[data-voting-feedback]');
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Vienna' });
  let round, issued = [];

  async function load() {
    round = await api('/api/admin/voting');
    const { state, eligible, senderReady, tally, turnout, codes } = round;
    get('[data-voting-state]').textContent = round.opensAt
      ? `${state.toUpperCase()} · ${date.format(round.opensAt)} – ${date.format(round.closesAt)} (Vienna)`
      : 'Draft · configure the voting window and finalists.';
    setup.hidden = state !== 'draft';
    setup.querySelector('[name="viewerEmail"]').disabled = !senderReady;
    get('[data-no-vote-sender]').hidden = senderReady;
    get('[data-admin-finalists]').replaceChildren(...eligible.map(finalist => {
      const label = document.createElement('label');
      label.className = 'consent';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.name = 'finalist';
      box.value = finalist.id;
      label.append(box, finalist.name);
      return label;
    }));
    setup.querySelector('button').disabled = eligible.length < 2;
    get('[data-round-close]').hidden = !['open', 'upcoming'].includes(state);
    get('[data-round-publish]').hidden = state !== 'closed';
    get('[data-tally-export]').hidden = !tally;
    codeForm.hidden = ['closed', 'published'].includes(state);
    get('[data-voting-turnout]').textContent = `${turnout.reduce((sum, item) => sum + item.votes, 0)} ballots recorded`
      + (turnout.length ? ' · ' + turnout.map(item => `${item.channel === 'email' ? 'Viewer' : 'Venue'}: ${item.votes}`).join(' · ') : '');
    get('[data-admin-tally]').replaceChildren(...(tally || []).map(item => {
      const li = document.createElement('li');
      li.textContent = `${item.name} · ${item.votes}`;
      return li;
    }));
    get('[data-code-list]').replaceChildren(...codes.map(code => {
      const row = document.createElement('tr');
      for (const value of [code.id, date.format(code.issued_at), code.used ? 'Used' : code.revoked ? 'Revoked' : 'Unused']) {
        const cell = row.insertCell();
        cell.textContent = value;
      }
      const cell = row.insertCell();
      if (!code.used && !code.revoked && !['closed', 'published'].includes(state)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'portal-btn portal-btn--outline portal-btn--small';
        button.textContent = 'Revoke';
        button.addEventListener('click', () => mutate({ action: 'revoke', id: code.id }, button));
        cell.append(button);
      }
      return row;
    }));
  }

  async function mutate(payload, button) {
    button.disabled = true;
    feedback.textContent = 'Saving…';
    try {
      const result = await api('/api/admin/voting', { method:'POST', body:JSON.stringify(payload) });
      if (result.codes) {
        issued = result.codes;
        get('[data-code-reveal]').replaceChildren(...issued.map(row => {
          const li = document.createElement('li');
          li.textContent = `${row.id} · ${row.code}`;
          return li;
        }));
        get('[data-issued-codes]').hidden = false;
      }
      feedback.textContent = 'Saved.';
      await load();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = button === setup.querySelector('button') && (round?.eligible.length || 0) < 2;
    }
  }

  setup.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(setup);
    if (!window.confirm('Lock the selected finalists and schedule this round?')) return;
    mutate({ action:'schedule', opensAt:data.get('opensAt'), closesAt:data.get('closesAt'),
      finalistIds:data.getAll('finalist'), viewerEmail:data.has('viewerEmail') }, setup.querySelector('button'));
  });
  codeForm.addEventListener('submit', event => {
    event.preventDefault();
    mutate({ action:'issue', count:Number(new FormData(codeForm).get('count')) }, codeForm.querySelector('button'));
  });
  for (const [action, message] of [['close','Close voting now? This round cannot reopen.'], ['publish','Publish the tally on the public voting page?']]) {
    const button = get(`[data-round-${action}]`);
    button.addEventListener('click', () => {
      if (window.confirm(message)) mutate({action}, button);
    });
  }
  get('[data-code-export]').addEventListener('click', () => csv('audience-choice-codes.csv',
    [['Reference', 'Voting code'], ...issued.map(row => [row.id, row.code])]));
  get('[data-tally-export]').addEventListener('click', () => csv('audience-choice-tally.csv',
    [['Finalist', 'Votes'], ...(round.tally || []).map(row => [row.name, row.votes])]));

  get('[data-admin-content]').hidden = false;
  try {
    await load();
  } catch (error) {
    feedback.textContent = error.message;
  }
}
