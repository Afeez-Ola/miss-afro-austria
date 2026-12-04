import {
  api,
  countdownText,
  formatDate,
  requireUser,
  statusBadge,
  statusLabel,
} from './api.js';

const STATUS_CONTENT = {
  draft: {
    title: 'Your application is a draft.',
    copy: 'You have started something. Pick up where you left off, upload your photographs and submit when you are ready.',
    actions: [{ label: 'Continue application', href: '/portal/apply/' }],
  },
  submitted: {
    title: 'Your application is submitted.',
    copy: 'You can still make changes until the selection team begins its review. We will contact you if you are shortlisted for a regional audition.',
    actions: [{ label: 'Review or edit', href: '/portal/apply/' }],
  },
  under_review: {
    title: 'Your application is in review.',
    copy: 'The selection team is reading your application. There is nothing you need to do right now — we will be in touch with the next step.',
    actions: [{ label: 'Email the team', href: 'mailto:irokoawards@gmail.com' }],
  },
  shortlisted: {
    title: 'You have been shortlisted.',
    copy: 'Your application stood out. Watch your inbox for audition details — and keep an eye on your phone for our messages.',
    actions: [{ label: 'Email the team', href: 'mailto:irokoawards@gmail.com' }],
  },
  audition: {
    title: 'You are in the audition stage.',
    copy: 'Your audition invitation is on its way. Prepare your story, your four looks and your questions — we cannot wait to meet you.',
    actions: [{ label: 'Email the team', href: 'mailto:irokoawards@gmail.com' }],
  },
  finalist: {
    title: 'You are a 2027 finalist.',
    copy: 'Welcome to the final. The team will be in touch with bootcamp, rehearsal and finale details. This is your season.',
    actions: [{ label: 'Email the team', href: 'mailto:irokoawards@gmail.com' }],
  },
  declined: {
    title: 'Thank you for applying.',
    copy: 'Your application was not taken forward this year. We are grateful for the care you put into it, and we hope you stay connected with the Miss Afro Austria community.',
    actions: [{ label: 'Read the story', href: '/about/' }],
  },
  withdrawn: {
    title: 'Your application is withdrawn.',
    copy: 'You have withdrawn your application. If that was not your intention, contact the team and we will help.',
    actions: [{ label: 'Contact the team', href: 'mailto:irokoawards@gmail.com' }],
  },
};

export async function initDashboard() {
  const user = await requireUser();
  if (!user) return;

  const firstName = (user.fullName || '').trim().split(/\s+/)[0] || 'applicant';
  document.querySelectorAll('[data-first-name]').forEach((element) => {
    element.textContent = firstName;
  });

  const countdown = document.querySelector('[data-countdown]');
  if (countdown) countdown.textContent = countdownText('2027-02-28T23:59:59+01:00');

  let application;
  try {
    ({ application } = await api('/api/application'));
  } catch (error) {
    const title = document.querySelector('[data-status-title]');
    if (title) title.textContent = 'We could not load your application.';
    const copy = document.querySelector('[data-status-copy]');
    if (copy) copy.textContent = 'Please refresh the page. If the problem continues, email irokoawards@gmail.com.';
    return;
  }

  const content = STATUS_CONTENT[application.status] || STATUS_CONTENT.draft;
  const title = document.querySelector('[data-status-title]');
  const copy = document.querySelector('[data-status-copy]');
  const badge = document.querySelector('[data-status-badge]');
  const actions = document.querySelector('[data-status-actions]');

  if (title) title.textContent = content.title;
  if (copy) copy.textContent = content.copy;
  if (badge) badge.innerHTML = statusBadge(application.status);

  if (actions) {
    actions.replaceChildren();
    for (const action of content.actions) {
      const link = document.createElement('a');
      link.className = 'portal-btn portal-btn--gold';
      link.href = action.href;
      link.textContent = action.label;
      actions.append(link);
    }
  }

  const editLink = document.querySelector('[data-edit-link]');
  if (editLink) {
    editLink.hidden = !['draft', 'submitted'].includes(application.status);
  }

  const details = document.querySelector('[data-app-details]');
  const empty = document.querySelector('[data-app-empty]');
  const rows = [
    ['Status', statusLabel(application.status)],
    ['Email', user.email],
    ['City', application.city || 'Not added yet'],
    ['Heritage', application.heritage || 'Not added yet'],
    ['Preferred audition city', application.preferredCity || 'Not added yet'],
    ['Submitted', application.submittedAt ? formatDate(application.submittedAt) : 'Not yet'],
  ];

  if (details) {
    details.replaceChildren();
    for (const [label, value] of rows) {
      const wrapper = document.createElement('div');
      wrapper.className = 'detail';
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = value;
      wrapper.append(term, description);
      details.append(wrapper);
    }
  }
  if (empty) empty.hidden = Boolean(application.phone || application.statement || application.city);

  const words = (application.statement || '').trim()
    ? application.statement.trim().split(/\s+/).length
    : 0;
  const completed = {
    account: true,
    started: Boolean(application.phone || application.city || application.heritage),
    statement: words >= 200 && words <= 300,
    photos: application.photos.headshot && application.photos.fullLength,
    submitted: application.status !== 'draft',
  };

  document.querySelectorAll('[data-step]').forEach((element) => {
    const key = element.dataset.step;
    const done = Boolean(completed[key]);
    element.classList.toggle('is-complete', done);
    const dot = element.querySelector('.progress-step__dot');
    if (dot) dot.textContent = done ? '✓' : '';
  });
}
