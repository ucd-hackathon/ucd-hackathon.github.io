import { choices, programmes, agentUses, exclusiveUses, aiTraining } from './choices.mjs?v=industry';
import { showProfile } from './profile-menu.mjs?v=confirm1';
import { showInbox } from './admin.mjs?v=confirm1';
import { showFeedback, onFeedback, collectFeedback } from './feedback.mjs?v=1';

const byId = id => document.getElementById(id);
const form = byId('account');
const { email, password, stayLoggedIn } = form.elements;
const domain = /^[^\s@]+@ucd(?:connect)?\.ie$/i;
const domainHelp = 'Enter your full UCD email address ending in @ucdconnect.ie or @ucd.ie.';
const message = byId('message');
let firebase, mode, busy = false, verifiedUser;
let rememberLogin;
let admin = false;
const ownerEmail = byId('owner-email');
const alias = 'admin@admin.com';
const ownerLogin = () => ['login','reset','resend'].includes(mode) && email.value.trim().toLowerCase() === alias;

function syncLogin() {
  const owner = ownerLogin();
  byId('owner-field').hidden = ownerEmail.disabled = !owner;
  byId('remember').hidden = stayLoggedIn.disabled = owner || mode !== 'login';
  byId('address-label').textContent = owner ? 'Username' : 'Full UCD email address';
  byId('email-hint').hidden = owner;
  if (!owner) ownerEmail.value = '';
  if (['login','resend','reset'].includes(mode)) {
    byId('description').textContent = !owner ? screens[mode][1] :
      mode === 'login' ? 'Use your Firebase account email and password to open Admin.' :
      mode === 'reset' ? 'Request a password reset for your Firebase account.' : 'Request a new verification link for your Firebase account.';
  }
}
email.addEventListener('input', syncLogin);

function setOptions(select, values) {
  select.replaceChildren(new Option('Choose…', '', true, true));
  select.options[0].disabled = true;
  for (const value of values) select.add(new Option(value, value));
}
for (const [name, values] of Object.entries(choices)) setOptions(form.elements[name], values);

const { ucdAffiliation, programmeType, programme } = form.elements;
setOptions(programmeType, Object.keys(programmes));
function showFullProgramme() {
  // Long selections can be truncated by the native picker on narrow phones.
  byId('full-programme').textContent = programme.value.length > 23 ? programme.value : '';
}
programme.addEventListener('change', showFullProgramme);
function syncProgramme() {
  const student = ucdAffiliation.value === 'Student';
  byId('student').hidden = !student;
  if (!student) programmeType.value = '';
  programmeType.disabled = !student || byId('profile').hidden;
  const type = programmeType.value;
  if (programme.dataset.type !== type) {
    setOptions(programme, programmes[type] || []);
    programme.dataset.type = type;
  }
  programme.closest('label').hidden = !type;
  programme.disabled = !type || programmeType.disabled;
  showFullProgramme();
  byId('programme-label').textContent = ['PhD', 'MPhil'].includes(type)
    ? 'Research area' : 'Current programme';
}
ucdAffiliation.addEventListener('change', syncProgramme);
programmeType.addEventListener('change', syncProgramme);

// A required checkbox group needs at least one selection, not every box.
function checklist(id, name, options, exclusive) {
  const group = byId(id);
  const boxes = [...options, ...exclusive].map(value => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.name = name;
    box.value = value;
    label.append(box, value);
    group.querySelector(exclusive.includes(value) ? '.exclusive' : '.options').append(label);
    return box;
  });
  const selected = () => boxes.filter(box => box.checked).map(box => box.value);
  function validate() {
    boxes[0].setCustomValidity(selected().length ? '' : 'Tick at least one answer to this question.');
  }
  group.addEventListener('input', ({ target }) => {
    if (target.checked) {
      for (const box of boxes) {
        if (box !== target && (exclusive.includes(target.value) || exclusive.includes(box.value))) {
          box.checked = false;
        }
      }
    }
    validate();
  });
  function restore(values = []) {
    for (const box of boxes) box.checked = values.includes(box.value);
  }
  return { selected, validate, restore };
}
const uses = checklist('uses', 'agentUses', agentUses, exclusiveUses);
const training = checklist('training', 'aiTraining', aiTraining, ['None']);

const { occupation, aiFluency, generativeAiUse, agentAutonomy, agentBuildingExperience, ragBuildingExperience } = form.elements;
const [noAgentUse, unsureAgentUse] = exclusiveUses;
const [neverUsedAgent] = choices.agentAutonomy;
const unsureAuthority = 'I am unsure';
const automatic = new Set();

// Only fill blanks or replace a suggestion the participant hasn't edited.
function suggest(select, value) {
  if (select.value && !automatic.has(select)) return;
  if (value) automatic.add(select);
  else automatic.delete(select);
  select.value = value;
}

const { industry, workExperience } = form.elements;
function syncIndustry() {
  const noExperience = occupation.value === 'Student' && workExperience.valueAsNumber === 0;
  suggest(industry, noExperience ? 'Not applicable' : '');
}
workExperience.addEventListener('input', syncIndustry);
industry.addEventListener('change', () => automatic.delete(industry));

function syncExperience(source) {
  suggest(occupation, ucdAffiliation.value === 'Student' ? 'Student' : '');
  syncIndustry();
  // Only an explicit “Never” can suggest fluency, so the two defaults cannot sustain each other.
  const neverGenerative = generativeAiUse.value === 'Never' && !automatic.has(generativeAiUse);
  suggest(aiFluency, neverGenerative ? choices.aiFluency[0] : '');
  const noTools = aiFluency.value === choices.aiFluency[0];
  suggest(generativeAiUse, noTools ? 'Never' : '');
  suggest(ragBuildingExperience, noTools ? 'Never' : '');

  // Only an explicit authority answer can suggest usage in return.
  // Uncertainty about authority takes precedence over a general AI fluency default.
  const group = byId('uses');
  const authority = automatic.has(agentAutonomy) ? '' : agentAutonomy.value;
  const suggestedUse = authority === unsureAuthority ? unsureAgentUse
    : authority === neverUsedAgent || noTools ? noAgentUse : '';
  const canFill = automatic.has(group) ||
    (!uses.selected().length && [aiFluency, generativeAiUse, agentAutonomy].includes(source));
  if (suggestedUse && canFill) {
    uses.restore([suggestedUse]);
    automatic.add(group);
  } else if (!suggestedUse && automatic.delete(group)) {
    uses.restore([]);
  }
  uses.validate();

  const [use] = uses.selected();
  const none = use === noAgentUse;
  suggest(agentAutonomy, none ? neverUsedAgent : use === unsureAgentUse ? unsureAuthority : '');
  suggest(agentBuildingExperience, none ? 'Never' : '');
  notes.forEach(refresh => refresh());
}

for (const field of [ucdAffiliation, occupation, aiFluency, generativeAiUse, byId('uses'),
                     agentAutonomy, agentBuildingExperience, ragBuildingExperience]) {
  field.addEventListener('change', () => {
    automatic.delete(field);
    syncExperience(field);
  });
}
form.addEventListener('reset', () => automatic.clear());

// Show the full selection when a native dropdown is too narrow for the answer.
const longAnswers = ['negotiationExperience', 'decisionRules', 'aiFluency', 'agentAutonomy'];
const notes = longAnswers.map(name => {
  const select = form.elements[name];
  const note = document.createElement('small');
  note.className = 'selection-note';
  note.setAttribute('aria-hidden', 'true');
  select.after(note);
  function refresh() {
    note.hidden = true;
    if (!select.value || !select.clientWidth) return;
    note.textContent = select.value;
    note.style.font = getComputedStyle(select).font;
    note.style.width = 'max-content';
    note.style.position = 'absolute';
    note.hidden = false;
    note.hidden = note.scrollWidth <= select.clientWidth - 40;
    note.removeAttribute('style');
  }
  select.addEventListener('change', refresh);
  return refresh;
});
window.addEventListener('resize', () => notes.forEach(refresh => refresh()));

const screens = {
  admin: ['Admin', 'Manage hackathon registrations and participant feedback.'],
  register: ['Register for the hackathon', 'All fields are required and would help us offer a better hackathon experience next year. One click in your UCD email confirms your registration.', 'Register'],
  login: ['Login', 'Use your UCD email and hackathon password.', 'Login'],
  reset: ['Reset password', 'Enter your UCD email to request a password reset link.', 'Send reset link'],
  resend: ['Resend verification', 'Enter your UCD email and hackathon password to request a fresh link.', 'Send verification email'],
  verify: ['Check your inbox', 'Click the link in your UCD email to confirm your submitted registration. No login is needed. Check your spam folder if the message hasn’t arrived.'],
  complete: ['Finish registration', 'Your email is verified. Complete all fields to save your registration.', 'Save registration'],
  edit: ['Edit registration', 'Update your answers below. Your verified UCD email stays the same.', 'Save changes'],
  feedback: ['Send feedback', 'Tell the organisers what worked well or what could be better. If something went wrong, describe what you tried and what happened.'],
  sent: ['Feedback sent', 'Thank you for helping improve the hackathon. The organisers can reply to your UCD email.'],
  ready: ['You’re registered', 'We’ll post more details here in January 2027.']
};

function notify(text = '', error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
}

function show(next) {
  mode = next;
  const [title, description, submit] = screens[mode];
  const profile = ['register', 'complete', 'edit'].includes(mode);
  const needsPassword = ['login', 'register', 'resend'].includes(mode);
  notify();
  document.title = title + ' · UCD Hackathon';
  byId('heading').textContent = title;
  byId('description').textContent = description;
  byId('panel').classList.toggle('wide', profile);
  form.hidden = !submit;
  byId('submit').textContent = submit || '';
  const toggle = byId('switch');
  toggle.hidden = !submit || !!verifiedUser;
  toggle.href = mode === 'login' ? '#register' : '#login';
  toggle.textContent = mode === 'login' ? 'Register' : 'Login';
  showProfile(verifiedUser, logOut, mode !== 'complete', admin);
  showInbox(admin && mode === 'admin' ? firebase : null);
  showFeedback(mode === 'feedback' ? verifiedUser : null);
  byId('panel').classList.toggle('feedback-panel', mode === 'feedback');
  byId('feedback-done').hidden = mode !== 'sent';
  byId('cancel-edit').hidden = mode !== 'edit';
  for (const link of document.querySelectorAll('#nav .account-actions a')) {
    if (link.hash === '#' + mode) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('remember').hidden = stayLoggedIn.disabled = mode !== 'login';
  stayLoggedIn.checked = false;
  byId('profile').hidden = !profile;
  for (const control of byId('profile').querySelectorAll('input, select')) control.disabled = !profile;
  syncProgramme();
  syncExperience();
  training.validate();
  byId('password-label').hidden = password.disabled = !needsPassword;
  password.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
  password.minLength = mode === 'register' ? 8 : 1;
  password.value = '';
  byId('hint').hidden = mode !== 'register';
  byId('forgot').hidden = !['login', 'resend'].includes(mode);
  byId('next').hidden = mode !== 'verify';
  byId('account-controls').hidden = !verifiedUser || !['ready','complete'].includes(mode);
  email.readOnly = !!verifiedUser;
  if (verifiedUser) email.value = verifiedUser.email;
  syncLogin();
  email.setCustomValidity('');
  showPassword.checked = false;
  password.type = 'password';
  byId('heading').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function route() {
  const hash = location.hash.slice(1);
  show(['register', 'reset', 'resend'].includes(hash) ? hash : 'login');
}

function pending() {
  form.reset();
  history.replaceState(null, '', '#verify');
  show('verify');
}

function explain(error) {
  switch (error.code) {
    case 'auth/invalid-email': return domainHelp;
    case 'auth/email-already-in-use': return 'This address already has an account. Log in or reset your password.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements': return 'Choose a password with at least 8 characters.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password': return 'Check your UCD email and hackathon password, or reset your password.';
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/user-disabled': return 'This account has been disabled. Contact the organisers.';
    default: return 'We couldn’t complete that step. Check your connection and try again.';
  }
}

async function perform(action) {
  if (busy) return;
  busy = true;
  byId('fields').disabled = byId('submit').disabled = byId('logout').disabled = true;
  byId('delete-account').disabled = true;
  notify('Please wait…');
  try {
    await action();
  } catch (error) {
    if (!verifiedUser) await firebase.logout().catch(() => {});
    notify(explain(error), true);
  } finally {
    byId('fields').disabled = byId('submit').disabled = byId('logout').disabled = false;
    byId('delete-account').disabled = false;
    busy = false;
  }
}

function populate(data) {
  // Leave newer questions blank if they weren't on the original form.
  for (const key of Object.keys(choices)) form.elements[key].value = data[key] ?? '';
  form.elements.workExperience.value = data.workExperience ?? '';
  programmeType.value = data.programmeType ?? '';
  syncProgramme();
  programme.value = data.programme ?? '';
  uses.restore(data.agentUses);
  training.restore(data.aiTraining);
  automatic.clear();
}

async function access(user) {
  if (await firebase.isAdmin(user)) {
    await firebase.startAdminSession();
    rememberLogin = undefined;
    admin = true;
    verifiedUser = user;
    form.reset();
    if (!/^#admin(?:\/(?:registrations|[a-zA-Z0-9]{20}))?$/.test(location.hash)) history.replaceState(null, '', '#admin');
    show('admin');
    return;
  }
  if (user.emailVerified && !domain.test(user.email)) {
    await firebase.logout();
    notify('This account does not have admin access.', true);
    return;
  }
  if (!user.emailVerified || !domain.test(user.email)) {
    await firebase.logout();
    pending();
    return;
  }
  const data = await firebase.enter(user, rememberLogin);
  rememberLogin = undefined;
  verifiedUser = user;
  form.reset();
  if (data && location.hash === '#edit') {
    populate(data);
    show('edit');
    return;
  }
  if (data && location.hash === '#feedback-form') {
    show('feedback');
    return;
  }
  history.replaceState(null, '', '#login');
  show(data ? 'ready' : 'complete');
}

function answers() {
  const data = { workExperience: form.elements.workExperience.valueAsNumber };
  for (const key of Object.keys(choices)) data[key] = form.elements[key].value;
  data.agentUses = uses.selected();
  data.aiTraining = training.selected();
  if (data.ucdAffiliation === 'Student') {
    data.programmeType = programmeType.value;
    data.programme = programme.value;
  }
  return data;
}

async function submit() {
  const address = (ownerLogin() ? ownerEmail : email).value.trim().toLowerCase();
  if (ownerLogin() && !address.endsWith('@gmail.com')) {
    notify('Use your registered Firebase recovery address.', true);
    return;
  }
  if (mode === 'edit') {
    await firebase.updateRegistration(verifiedUser, answers());
    form.reset();
    history.replaceState(null, '', '#login');
    show('ready');
    notify('Your registration changes have been saved.');
    return;
  }
  if (mode === 'reset') {
    const owner = ownerLogin();
    await firebase.reset(address);
    history.replaceState(null, '', '#login');
    show('login');
    notify(owner ? 'Check your Firebase account inbox for a password reset link.' : 'If an account exists, check your UCD inbox for a password reset link.');
    return;
  }
  if (mode === 'complete') {
    await firebase.save(verifiedUser, answers());
    await access(verifiedUser);
    return;
  }
  // Keep the choice through "Finish registration" without saving it in the profile.
  rememberLogin = mode === 'login' && stayLoggedIn.checked;
  const user = await firebase.authenticate(address, password.value, mode === 'register');
  password.value = '';
  if (user.emailVerified) return access(user);
  if (ownerLogin()) {
    try { await firebase.sendLink(user); } finally { await firebase.logout(); }
    notify('Check your Firebase account inbox for the verification link, then log in again.');
    return;
  }
  if (mode === 'login') {
    await firebase.logout();
    pending();
    return;
  }
  let warning;
  try {
    if (mode === 'register') {
      try {
        await firebase.save(user, answers());
      } catch {
        warning = 'Your account was created, but your answers weren’t saved. After verification, log in to finish registration.';
      }
    }
    await firebase.sendLink(user, mode === 'register' ? (warning ? 'incomplete' : 'submitted') : 'resend');
  } catch (error) {
    warning = 'Your account exists, but we couldn’t send the email. Use “Resend verification email” to try again. ' + explain(error);
  } finally {
    await firebase.logout();
  }
  pending();
  if (warning) notify(warning, true);
}

const showPassword = byId('show-password');
showPassword.addEventListener('change', () => {
  password.type = showPassword.checked ? 'text' : 'password';
});

function validateEmail() {
  email.setCustomValidity(email.value && !ownerLogin() && !domain.test(email.value.trim()) ? domainHelp : '');
}
email.addEventListener('invalid', validateEmail);
form.addEventListener('input', event => {
  if (event.target.type !== 'checkbox') event.target.setCustomValidity('');
});
form.addEventListener('submit', event => {
  event.preventDefault();
  validateEmail();
  if (form.reportValidity()) perform(submit);
});

function signedOut() {
  admin = false;
  verifiedUser = null;
  form.reset();
  history.replaceState(null, '', '#login');
  show('login');
}
onFeedback(() => perform(async () => {
  if (mode !== 'feedback' || !verifiedUser) return;
  const sender = verifiedUser;
  const fields = byId('feedback-fields');
  fields.disabled = true;
  try {
    const data = await collectFeedback();
    await firebase.sendFeedback(sender, data);
    if (verifiedUser !== sender) return;
    history.replaceState(null, '', '#sent');
    show('sent');
  } finally {
    fields.disabled = false;
  }
}));
function logOut() {
  return perform(async () => {
    await firebase.logout();
    signedOut();
  });
}
byId('logout').onclick = logOut;

const dialog = byId('delete-dialog');
const deletion = byId('delete-form');
const currentPassword = byId('delete-password');
const deletionError = byId('delete-error');
const confirmDelete = byId('confirm-delete');
byId('delete-account').onclick = () => {
  if (busy || !verifiedUser) return;
  byId('delete-email').textContent = verifiedUser.email;
  dialog.showModal();
};
byId('cancel-delete').onclick = () => dialog.close();
dialog.oncancel = event => {
  if (busy) event.preventDefault();
};
dialog.onclose = () => {
  deletion.reset();
  deletionError.textContent = byId('delete-email').textContent = '';
};
deletion.onsubmit = async event => {
  event.preventDefault();
  if (busy || !dialog.open || !verifiedUser) return;
  busy = true;
  confirmDelete.disabled = byId('cancel-delete').disabled = currentPassword.disabled = true;
  confirmDelete.textContent = 'Deleting…';
  deletionError.textContent = '';
  try {
    await firebase.deleteAccount(verifiedUser, currentPassword.value);
    dialog.close();
    signedOut();
    notify('Your hackathon account was deleted. The organisers have kept your submitted data.');
  } catch (error) {
    deletionError.textContent = ['auth/invalid-credential', 'auth/wrong-password'].includes(error.code)
      ? 'Incorrect hackathon password. Your account is unchanged.'
      : explain(error);
  } finally {
    currentPassword.value = '';
    confirmDelete.disabled = byId('cancel-delete').disabled = currentPassword.disabled = false;
    confirmDelete.textContent = 'Delete my account';
    busy = false;
    if (dialog.open) currentPassword.focus();
  }
};
// The URL fragment selects the account screen. Scrolling must leave it intact.
byId('back-to-top').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('.brand').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
window.addEventListener('hashchange', () => {
  if (busy || !firebase) return;
  if (!verifiedUser) return route();
  if (admin) {
    if (!/^#admin(?:\/(?:registrations|[a-zA-Z0-9]{20}))?$/.test(location.hash)) history.replaceState(null, '', '#admin');
    return show('admin');
  }
  if (location.hash === '#feedback-form' && mode !== 'complete') {
    form.reset();
    show('feedback');
  } else if (location.hash === '#edit') {
    if (mode !== 'complete') perform(() => access(verifiedUser));
  } else if (['edit','feedback','sent'].includes(mode)) {
    form.reset();
    show('ready');
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

try {
  firebase = await import('./firebase.mjs?v=confirm1');
  await perform(async () => {
    route();
    const user = await firebase.restore();
    if (user) await access(user);
  });
  // A remembered login can start or end in another tab.
  firebase.onUserChange(user => {
    if ((busy && mode !== 'feedback') || user?.uid === verifiedUser?.uid) return;
    dialog.close();
    if (verifiedUser) signedOut();
    if (user) perform(() => access(user));
  });
} catch {
  byId('description').textContent = 'Couldn’t load the login service. Check your connection and reload this page.';
}
