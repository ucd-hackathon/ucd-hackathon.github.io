'use strict';
const {createHash} = require('node:crypto');

const cooldown = 10 * 60 * 1000;
const allowed = /^[a-z0-9._%+'-]+@ucd(?:connect)?\.ie$/i;
function confirmationLink(raw) {
  const source = new URL(raw);
  const code = source.searchParams.get('oobCode');
  if (source.searchParams.get('mode') !== 'verifyEmail' || !code) throw Error('Missing verification action');
  const target = new URL('https://ucd-hackathon.github.io/confirm.html');
  target.searchParams.set('mode','verifyEmail');
  target.searchParams.set('oobCode',code);
  return target.href;
}

function validTargets(targets) {
  return Array.isArray(targets) && targets.length > 0 && targets.length <= 10 &&
    targets.every(t=>t && typeof t.uid === 'string' && t.uid.length > 0 && t.uid.length <= 128 &&
      typeof t.email === 'string' && t.email.length <= 254 && allowed.test(t.email)) &&
    new Set(targets.map(t=>t.uid)).size === targets.length;
}

async function claim({origin,database,authorization}, uid) {
  const key = createHash('sha256').update(uid).digest('hex');
  const doc = database + '/verificationReminders/' + key;
  // A conditional write with a server timestamp lets Firestore enforce the
  // cooldown atomically, even for simultaneous sends in two browser tabs.
  const response = await fetch(origin + '/v1/' + database + ':commit', {
    method:'POST', headers:{authorization,'content-type':'application/json'},
    body:JSON.stringify({writes:[{update:{name:doc,fields:{}},
      updateTransforms:[{fieldPath:'attemptedAt',setToServerValue:'REQUEST_TIME'}]}]}),
    signal:AbortSignal.timeout(10000), redirect:'error'
  });
  if (response.ok) return true;
  if (response.status === 403) {
    const check = await fetch(origin + '/v1/' + doc, {headers:{authorization},
      signal:AbortSignal.timeout(10000),redirect:'error'});
    if (check.ok) {
      const now = (await check.json()).fields?.attemptedAt?.timestampValue;
      if (Date.parse(now) + cooldown > Date.now() - 5000) return false;
    }
  }
  throw Error('Could not confirm cooldown');
}

async function deliver(target, {auth, reserve, send}) {
  const {uid,email} = target;
  try {
    const eligible = user => !user.disabled && !user.emailVerified && allowed.test(user.email) &&
      user.email.toLowerCase() === email.toLowerCase() && user.providerData.some(p=>p.providerId==='password');
    const user = await auth.getUser(uid);
    if (!eligible(user)) return 'skipped';
    if (!await reserve(uid)) return 'recent';
    const link = await auth.generateEmailVerificationLink(user.email);
    // If the account was removed or changed during link generation, discard the link.
    if (!eligible(await auth.getUser(uid))) return 'skipped';
    await send(user.email,confirmationLink(link));
    return 'sent';
  } catch (error) {
    if (error.code === 'auth/user-not-found') return 'skipped';
    return 'failed';
  }
}
module.exports = {validTargets, claim, deliver, confirmationLink};
