import { showRegistrations } from './registrations.mjs?v=confirm1';
const byId = id => document.getElementById(id);
const inbox = byId('admin-inbox');
const reports = byId('reports');
const info = byId('inbox-info');
const more = byId('more-reports');
const refresh = byId('refresh-inbox');
const preview = byId('image-preview');
const full = preview.querySelector('img');
preview.onclose = () => full.removeAttribute('src');
let generation = 0;

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text != null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function report(snapshot) {
  const data = snapshot.data();
  const card = element('article');
  const head = element('header');
  const author = element('h3', data.name || data.email);
  const time = element('time', data.createdAt.toDate().toLocaleString('en-IE', {dateStyle:'medium',timeStyle:'short'}));
  time.dateTime = data.createdAt.toDate().toISOString();
  head.append(author, time);
  card.append(head);
  if (data.name) card.append(element('div', data.email, 'sender'));
  card.append(element('p', data.message, 'report-text'));
  if (data.screenshots.length) {
    const photos = element('div', null, 'report-photos');
    data.screenshots.forEach((bytes, i) => {
      const raw = bytes.toUint8Array();
      if (raw[0] !== 255 || raw[1] !== 216 || raw[2] !== 255) {
        photos.append(element('span', 'Unsupported image omitted.'));
        return;
      }
      const button = element('button');
      button.type = 'button';
      button.setAttribute('aria-label', 'Enlarge screenshot ' + (i + 1));
      const image = new Image();
      image.alt = 'Screenshot ' + (i + 1);
      image.loading = 'lazy';
      image.src = 'data:image/jpeg;base64,' + bytes.toBase64();
      button.onclick = () => {
        full.src = image.src;
        full.alt = image.alt;
        preview.showModal();
      };
      button.append(image);
      photos.append(button);
    });
    card.append(photos);
  }
  const actions = element('footer');
  const ticket = element('a', 'Find on GitHub ↗');
  ticket.target = '_blank';
  ticket.rel = 'noopener noreferrer';
  ticket.href = 'https://github.com/konstantinosStouras/ucd-hackathon-feedback/issues?q=' + encodeURIComponent('is:issue in:title ' + snapshot.id);
  const reply = element('a', 'Reply by email');
  reply.href = 'mailto:' + encodeURIComponent(data.email).replace('%40','@') + '?subject=UCD%20Hackathon%20feedback';
  actions.append(reply, ticket, element('small', snapshot.id));
  card.append(actions);
  return card;
}

export function showInbox(firebase) {
  const current = ++generation;
  reports.replaceChildren();
  preview.close();
  full.removeAttribute('src');
  const registrations = !!firebase && location.hash === '#admin/registrations';
  byId('admin-nav').hidden = !firebase;
  for (const link of byId('admin-nav').querySelectorAll('a')) {
    if ((link.hash === '#admin/registrations') === registrations) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  showRegistrations(registrations ? firebase : null);
  inbox.hidden = !firebase || registrations;
  byId('panel').classList.toggle('admin-panel', !!firebase);
  info.textContent = '';
  more.hidden = true;
  more.onclick = refresh.onclick = null;
  if (inbox.hidden) return;
  const id = /^#admin\/([a-zA-Z0-9]{20})$/.exec(location.hash)?.[1];
  refresh.textContent = id ? 'All feedback' : 'Refresh';
  refresh.onclick = () => {
    if (id) location.hash = 'admin';
    else showInbox(firebase);
  };
  let cursor;
  async function load() {
    more.disabled = refresh.disabled = true;
    info.textContent = 'Loading feedback…';
    try {
      const items = await firebase.readFeedback(cursor, id);
      if (current !== generation) return;
      reports.append(...items.map(report));
      cursor = items.at(-1);
      more.hidden = items.length < 10;
      const count = reports.childElementCount;
      info.textContent = !count ? (id ? 'Report unavailable.' : 'No feedback yet.') :
        id ? 'Selected report' : count + (count === 1 ? ' report' : ' reports') + ' · Newest first';
    } catch {
      if (current !== generation) return;
      reports.replaceChildren();
      more.hidden = true;
      info.textContent = 'Could not load feedback. Check your connection and admin access, then refresh.';
    } finally {
      if (current === generation) more.disabled = refresh.disabled = false;
    }
  }
  more.onclick = load;
  load();
}

// Do not retain participant content in back/forward snapshots.
window.addEventListener('pagehide', () => showInbox(null));
