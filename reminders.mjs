import { prepareSender, authorizeSender } from './sender.mjs?v=1';
const byId = id => document.getElementById(id);
const bar = byId('reminder-bar');
const all = byId('remind-all');
const dialog = byId('reminder-dialog');
const recipients = byId('reminder-recipients');
const progress = byId('reminder-progress');
const summary = byId('reminder-summary');
const confirm = byId('confirm-reminder');
const cancel = byId('cancel-reminder');

export function resetReminders() {
  dialog.close();
  bar.hidden = true;
  recipients.textContent = progress.textContent = summary.textContent = '';
  all.onclick = confirm.onclick = cancel.onclick = dialog.oncancel = null;
}

export function reminderActions(rows, send, active, sender) {
  const eligible = rows.filter(r=>r.state==='Active' && r.verification==='Unverified');
  const results = new Map();
  const labels = {
    sent:'Verification email sent.',
    recent:'Skipped. A resend was attempted in the last 10 minutes.',
    skipped:'Account changed or already verified. Refresh to check.',
    failed:'Send not confirmed. Wait 10 minutes before retrying.'
  };
  let busy = false;

  function update() {
    const n = eligible.length;
    bar.hidden = false;
    all.disabled = busy || !n;
    byId('reminder-eligible').textContent = n === 1 ? '1 active account is unverified' :
      n + ' active accounts are unverified';
    for (const row of document.querySelectorAll('.reminder-row')) {
      row.querySelector('button').disabled = busy;
      row.querySelector('span').textContent = labels[results.get(row.dataset.uid)] || '';
    }
  }

  function review(selected, bulk) {
    if (busy || !active() || !selected.length) return;
    const n = selected.length;
    byId('reminder-title').textContent = n===1 ? 'Resend verification email?' : 'Resend verification emails?';
    recipients.textContent = bulk ?
      'Send to all ' + n + ' active unverified ' + (n===1?'account':'accounts') +
      ' across every page, including accounts without a saved form. Search and filters do not limit this send.' :
      'Send a fresh verification link to ' + selected[0].email + '?';
    confirm.textContent = n===1 ? 'Send email' : 'Send ' + n + ' emails';
    progress.textContent = sender?.email ? 'Send from ' + sender.email : 'The organiser email account needs to be connected.';
    cancel.disabled = false;
    confirm.disabled = true;
    dialog.showModal();
    prepareSender(sender).then(()=>{
      if (active() && dialog.open) confirm.disabled = false;
    }).catch(()=>{
      if (active() && sender?.clientId) progress.textContent = 'Could not load the email service. Check your connection and try again.';
    });
    confirm.onclick = async () => {
      if (busy || !active() || !dialog.open) return;
      busy = confirm.disabled = cancel.disabled = true;
      update();
      const totals = {sent:0,skipped:0,recent:0,failed:0};
      let processed = 0;
      const report = () => totals.sent + ' sent · ' + totals.recent + ' recent · ' + totals.skipped +
        ' no longer eligible · ' + totals.failed + ' not confirmed';
      let started = false;
      try {
        progress.textContent = 'Authorising the sender…';
        const authorization = await authorizeSender(sender);
        while (processed < n && active()) {
          progress.textContent = 'Sending… ' + processed + ' of ' + n + ' checked. Keep this tab open.';
          const batch = selected.slice(processed,processed+10).map(({uid,email})=>({uid,email}));
          started = true;
          const statuses = await send(batch,authorization);
          if (!active()) return;
          if (!Array.isArray(statuses) || statuses.length !== batch.length ||
              statuses.some(s=>!Object.hasOwn(totals,s))) throw Error('Invalid result');
          statuses.forEach((status,i)=>{
            results.set(batch[i].uid,status);
            totals[status]++;
          });
          processed += batch.length;
          update();
        }
        if (!active()) return;
        summary.textContent = (bulk ? report() : labels[results.get(selected[0].uid)]) +
          (totals.failed && bulk ? '. Check individual results and wait 10 minutes before retrying.' : '');
        dialog.close();
      } catch (error) {
        if (!active()) return;
        if (!started || error.code === 'functions/failed-precondition') {
          progress.textContent = (processed ? report()+'. ' : '') +
            'Sender authorisation was not completed. Check the sending account and try again.';
        } else {
          summary.textContent = report() + '. Interrupted. The status of the remaining ' + (n-processed) +
            ' could not be confirmed. Wait 10 minutes before retrying.';
          dialog.close();
        }
      } finally {
        if (active()) {
          busy = confirm.disabled = cancel.disabled = false;
          update();
        }
      }
    };
  }
  all.onclick = () => review(eligible,true);
  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => {if (busy) event.preventDefault();};
  update();
  return {
    addButton(item,row) {
      if (row.verification!=='Unverified' || row.state!=='Active') return;
      const line = document.createElement('div');
      line.className = 'reminder-row';
      line.dataset.uid = row.uid;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Resend verification email';
      button.disabled = busy;
      button.onclick = () => review([row],false);
      const note = document.createElement('span');
      note.textContent = labels[results.get(row.uid)] || '';
      line.append(button,note);
      item.append(line);
    }
  };
}
