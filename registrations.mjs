import { reminderActions, resetReminders } from './reminders.mjs?v=1';
const byId = id => document.getElementById(id);
const panel = byId('registrations');
const list = byId('reg-list');
const filter = byId('reg-filter');
const search = byId('reg-search');
const counts = byId('reg-counts');
const info = byId('reg-info');
const previous = byId('reg-prev');
const next = byId('reg-next');
const refresh = byId('refresh-registrations');
const download = byId('export-registrations');
const size = 20;
let generation = 0;

// One set of labels for on-screen details and the workbook. Preserve legacy answers.
const questions = {
  age:'Age', gender:'Gender', nationality:'Nationality', country:'Country of residence',
  englishFluency:'English fluency', ucdAffiliation:'UCD affiliation',
  highestCompletedEducation:'Highest completed education', programmeType:'Current programme type',
  programme:'Current programme', workExperience:'Work experience (years)',
  occupation:'Occupation', industry:'Industry',
  negotiationExperience:'Experience negotiating prices or commercial agreements',
  businessSimulations:'Previous business simulations or strategic decision-making exercises',
  hackathons:'Previous hackathon participation', programmingExperience:'Programming experience',
  decisionRules:'Experience designing automated decision-making rules',
  generativeAiUse:'Frequency of generative AI use', aiFluency:'AI fluency',
  aiTraining:'Types of AI training undertaken', agentUses:'What have you used AI agents for?',
  agentAutonomy:'Highest level of decision-making authority given to an AI agent',
  agentBuildingExperience:'Times you have built or helped build an AI agent',
  ragBuildingExperience:'Times you have built or helped build a retrieval-augmented generation (RAG) system'
};
const legacy = {name:'Name', academicDiscipline:'Academic discipline', levelOfStudy:'Level of study',studentId:'Student ID'};
const timestamp = value => value?.toDate?.() ?? null;
const date = value => value ? value.toLocaleString('en-IE', {dateStyle:'medium',timeStyle:'short'}) : '—';
const text = value => Array.isArray(value) ? value.join('\n') : value;

export function roster({forms,accounts}) {
  const identities = new Map(accounts.map(a => [a.uid,a]));
  const fields = {...questions};
  for (const key of Object.keys(legacy)) {
    if (forms.some(form => Object.hasOwn(form,key))) fields[key] = legacy[key] + ' (legacy)';
  }
  function entry(form, account) {
    const matches = account && (!form || account.email.toLowerCase() === form.email.toLowerCase());
    const verification = matches ? (account.verified ? 'Verified' : 'Unverified') : 'Unavailable';
    const state = !account ? 'No matching account' : !matches ? 'Email changed' : account.disabled ? 'Disabled' : 'Active';
    const answers = Object.keys(fields).map(key => text(form?.[key]) ?? null);
    const email = form?.email ?? account.email;
    const created = timestamp(form?.createdAt);
    const confirmed = timestamp(form?.confirmedAt);
    const joined = account?.created ? new Date(account.created) : null;
    const registration = !form ? 'No saved form' : verification === 'Verified' && state === 'Active' ? 'Confirmed' : 'Submitted';
    return {login:account?.email ?? email, uid:form?.uid ?? account.uid, email, state, registration, verification, created, confirmed, joined, answers};
  }
  const rows = forms.map(form => {
    const row = entry(form,identities.get(form.uid));
    identities.delete(form.uid);
    return row;
  });
  for (const account of identities.values()) rows.push(entry(null,account));
  rows.sort((a,b) => (b.created || b.joined || 0) - (a.created || a.joined || 0) || a.uid.localeCompare(b.uid));
  return {rows, labels:Object.values(fields)};
}

function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  if (className) el.className = className;
  return el;
}

function details(row, labels, reminders, data, active) {
  const item = node('details');
  const summary = node('summary');
  const title = node('span',row.email,'reg-email');
  title.append(node('small',row.registration + ' · ' + date(row.created || row.joined)));
  summary.append(title,node('span', row.verification, 'reg-badge ' + row.verification.toLowerCase()));
  const answers = node('dl');
  function pair(label,value) {
    answers.append(node('dt',label),node('dd',value ?? '—'));
  }
  pair('Account',row.state);
  pair('Account created',date(row.joined));
  pair('Form submitted',date(row.created));
  pair('First verified login',date(row.confirmed));
  pair('Firebase user ID',row.uid);
  if (row.created) {
    const stats = data.activity?.get(row.uid);
    const seconds = stats?.seconds ?? 0;
    pair('Visits', stats ? String(stats.visits) : 'No recorded visits');
    pair('Time on site', stats ? Math.floor(seconds/3600)+'h '+Math.floor(seconds/60)%60+'m '+seconds%60+'s' : '—');
    pair('Last visit started', date(timestamp(stats?.entered)));
  }
  if (row.registration !== 'No saved form') labels.forEach((label,i)=>pair(label,row.answers[i]));
  item.append(summary);
  reminders.addButton(item,row);
  item.append(answers);
  if (data.erase && row.uid !== data.owner) {
    const remove = node('button','Delete user and data');
    remove.type = 'button';
    remove.style.color = '#a32020';
    if (row.login !== row.email) pair('Current login',row.login);
    remove.onclick = async () => {
      if (!active()) return;
      const confirmation = window.prompt('Permanently delete the login, registration, feedback, screenshots, activity and reminders for ' +
        row.login + '? This cannot be undone.\n\nType DELETE to confirm.');
      if (confirmation === null) return;
      if (confirmation !== 'DELETE') return window.alert('Confirmation did not match. Nothing was deleted.');
      remove.disabled = true;
      remove.textContent = 'Deleting…';
      try {
        await data.erase({uid:row.uid,email:row.login});
        window.location.reload();
      } catch {
        if (!active()) return;
        remove.disabled = false;
        remove.textContent = 'Retry deletion';
        window.alert('Deletion could not be confirmed. Access may be restricted and some records may already be gone. Refresh and retry.');
      }
    };
    item.append(remove);
  }

  return item;
}

export function showRegistrations(firebase) {
  const current = ++generation;
  resetReminders();
  const active = () => current === generation;
  panel.hidden = !firebase;
  list.replaceChildren();
  info.textContent = counts.textContent = search.value = filter.value = '';
  search.oninput = filter.onchange = previous.onclick = next.onclick = download.onclick = refresh.onclick = null;
  previous.hidden = next.hidden = true;
  search.disabled = filter.disabled = refresh.disabled = download.disabled = true;
  download.textContent = 'Export all to Excel';
  if (!firebase) return;
  refresh.onclick = () => showRegistrations(firebase);
  info.textContent = 'Checking registrations and email verification…';
  firebase.readRegistrations(active).then(data => {
    if (!active()) return;
    const {rows,labels} = roster(data);
    const reminders = reminderActions(rows,data.send,active,data.sender);
    let offset = 0;
    const total = data.forms.length;
    const verified = rows.filter(r=>r.registration === 'Confirmed').length;
    counts.textContent = total + (total===1?' submitted form':' submitted forms') + ' · ' + verified +
      ' confirmed · ' + (rows.length-total) + (rows.length-total === 1 ? ' account' : ' accounts') + ' without a form';
    function render() {
      const term = search.value.trim().toLowerCase();
      const matches = rows.filter(r => (!filter.value || filter.value === r.verification) &&
        (!term || [r.email,r.uid,r.state,r.registration,...r.answers].join(' ').toLowerCase().includes(term)));
      list.replaceChildren(...matches.slice(offset,offset+size).map(row=>details(row,labels,reminders,data,active)));
      previous.hidden = next.hidden = matches.length <= size;
      previous.disabled = !offset;
      next.disabled = offset+size >= matches.length;
      info.textContent = !rows.length ? 'No registrations yet.' : !matches.length ? 'No matching records.' :
        'Showing ' + (offset+1) + '–' + Math.min(matches.length,offset+size) + ' of ' + matches.length +
        '. Select an email to view answers.';
    }
    search.oninput = filter.onchange = () => {offset=0; render();};
    previous.onclick = () => {offset-=size; render();};
    next.onclick = () => {offset+=size; render();};
    render();
    download.onclick = async () => {
      refresh.disabled = download.disabled = true;
      download.textContent = 'Preparing Excel…';
      try {
        const {workbook} = await import('./registration-export.mjs?v=confirm1');
        if (!active()) return;
        const file = await workbook(rows,labels);
        if (!active()) return;
        const link = node('a');
        link.href = URL.createObjectURL(file);
        link.download = 'UCD-hackathon-registrations-' + new Date().toISOString().slice(0,10) + '.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href),30000);
        info.textContent = 'Excel export prepared for all ' + rows.length + ' records. Keep this file private.';
      } catch {
        if (active()) info.textContent = 'Could not create the Excel file. Please refresh and try again.';
      } finally {
        if (active()) {
          download.textContent = 'Export all to Excel';
          download.disabled = refresh.disabled = false;
        }
      }
    };
    search.disabled = filter.disabled = download.disabled = !rows.length;
  }).catch(() => {
    if (active()) info.textContent = 'Could not verify the full list. Check your connection and admin access, then refresh.';
  }).finally(() => { if (active()) refresh.disabled = false; });
}
