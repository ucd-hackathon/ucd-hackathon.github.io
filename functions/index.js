const {onCall, HttpsError} = require('firebase-functions/v2/https');
const {initializeApp} = require('firebase-admin/app');
const {getAuth} = require('firebase-admin/auth');
initializeApp();

const forbidden = () => new HttpsError('permission-denied', 'Admin access required.');
const ucd = /^[^@\s]+@ucd(?:connect)?\.ie$/i;

// Firestore evaluates the owner's normal client rules using the caller's ID token.
// Neither runtime identity has database permissions.
async function assertOwner(request) {
  const {uid, token} = request.auth || {};
  if (!uid || token.email_verified !== true || token.firebase?.sign_in_provider !== 'password') {
    throw forbidden();
  }
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const origin = host ? 'http://' + host : 'https://firestore.googleapis.com';
  const project = host ? 'demo-ucd-hackathon' : 'ucd-hackathon';
  const database = 'projects/' + project + '/databases/(default)/documents';
  const acl = await fetch(origin + '/v1/' + database + '/adminAccess/owner', {
    headers: {authorization: request.rawRequest.headers.authorization},
    redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (!acl.ok) throw forbidden();
  const {fields} = await acl.json();
  if (fields?.uid?.stringValue !== uid || fields?.email?.stringValue !== token.email) throw forbidden();
  const owner = await getAuth().getUser(uid);
  if (owner.disabled || !owner.emailVerified || owner.email !== token.email ||
      token.auth_time * 1000 < Date.parse(owner.tokensValidAfterTime)) throw forbidden();
  return {origin, database, authorization:request.rawRequest.headers.authorization,
    sender:fields.senderEmail?.stringValue};
}

exports.registrationAccounts = onCall({
  region: 'europe-west1',
  serviceAccount: 'registration-reader@ucd-hackathon.iam.gserviceaccount.com',
  cors: process.env.FUNCTIONS_EMULATOR ? true : 'https://ucd-hackathon.github.io',
  minInstances: 0, maxInstances: 2, memory: '256MiB', timeoutSeconds: 30
}, async request => {
  request.rawRequest.res.set('Cache-Control', 'private, no-store');
  await assertOwner(request);
  const cursor = request.data?.cursor;
  if (cursor != null && (typeof cursor !== 'string' || cursor.length > 2048)) {
    throw new HttpsError('invalid-argument', 'Invalid page.');
  }
  const {users, pageToken} = await getAuth().listUsers(500, cursor || undefined);
  const accounts = users.filter(user => ucd.test(user.email)).map(user => ({
    uid:user.uid, email:user.email, verified:user.emailVerified, disabled:user.disabled,
    created:user.metadata.creationTime
  }));
  return {accounts, cursor:pageToken || null};
});

const {validTargets, claim, deliver} = require('./reminders');
const {gmailSender} = require('./sender');

exports.resendVerification = onCall({
  region: 'europe-west1',
  serviceAccount: 'verification-sender@ucd-hackathon.iam.gserviceaccount.com',
  cors: process.env.FUNCTIONS_EMULATOR ? true : 'https://ucd-hackathon.github.io',
  minInstances: 0, maxInstances: 2, memory: '256MiB', timeoutSeconds: 100
}, async request => {
  request.rawRequest.res.set('Cache-Control', 'private, no-store');
  const owner = await assertOwner(request);
  const {targets, authorization} = request.data || {};
  if (!validTargets(targets)) throw new HttpsError('invalid-argument','Select up to ten unique UCD accounts.');
  // Only the local Auth emulator may receive test links. Never contact an external
  // mail server during tests, and never return verification codes to the browser.
  const local = process.env.FUNCTIONS_EMULATOR === 'true' && process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const send = local ? async () => {} : await gmailSender(authorization,owner.sender).catch(()=>{
    throw new HttpsError('failed-precondition','Authorise the configured sender.');
  });
  const results = [];
  for (const target of targets) {
    results.push(await deliver(target,{auth:getAuth(),reserve:uid=>claim(owner,uid),send}));
  }
  return results;
});


const {erase} = require('./erase');

exports.deleteParticipant = onCall({
  region: 'europe-west1',
  serviceAccount: 'participant-deleter@ucd-hackathon.iam.gserviceaccount.com',
  cors: process.env.FUNCTIONS_EMULATOR ? true : 'https://ucd-hackathon.github.io',
  minInstances: 0, maxInstances: 2, memory: '256MiB', timeoutSeconds: 100
}, async request => {
  request.rawRequest.res.set('Cache-Control', 'private, no-store');
  const owner = await assertOwner(request);
  await erase(request.data || {}, request.auth.uid, getAuth(), owner, forbidden);
  return {deleted:true};
});
