import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  initializeAuth, browserSessionPersistence, browserLocalPersistence, inMemoryPersistence, setPersistence, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  sendEmailVerification, sendPasswordResetEmail, EmailAuthProvider,
  reauthenticateWithCredential, deleteUser
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, doc, collection, Bytes, increment, setDoc, updateDoc, deleteField, runTransaction, serverTimestamp,
  getDoc, getDocs, query, orderBy, startAfter, limit
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore-lite.js';

// Public web client configuration. Access to registrations is governed by firestore.rules.
const app = initializeApp({
  projectId: 'ucd-hackathon',
  appId: '1:824368815041:web:476872fc9812fbfb086d40',
  apiKey: 'AIzaSyAWEAyoFhf-77yrNgto8vF_wJ0U_E1FBLE',
  authDomain: 'ucd-hackathon.firebaseapp.com'
});
const auth = initializeAuth(app, { persistence: [browserLocalPersistence, browserSessionPersistence] });
const db = getFirestore(app);
const link = { url: 'https://ucd-hackathon.github.io/account.html#login' };
const registration = user => doc(db, 'registrations', user.uid);

let flush = () => {};
export async function logout() {
  await Promise.race([flush(), new Promise(resolve => setTimeout(resolve, 1200))]);
  return signOut(auth);
}
export const onUserChange = callback => onAuthStateChanged(auth, callback);
export const reset = email => sendPasswordResetEmail(auth, email, link);

// The private owner record is provisioned through IAM. The username is only a UI alias.
export async function isAdmin(user) {
  if (!user?.emailVerified || user !== auth.currentUser || !user.email.endsWith('@gmail.com')) return false;
  try {
    const owner = await getDoc(doc(db, 'adminAccess', 'owner'));
    return user === auth.currentUser && owner.data()?.uid === user.uid && owner.data()?.email === user.email;
  } catch (error) {
    if (error.code === 'permission-denied') return false;
    throw error;
  }
}

export async function startAdminSession() {
  // Keep the inbox in this tab, including when navigating back to the home page.
  await setPersistence(auth, browserSessionPersistence);
}

export async function readFeedback(cursor, id) {
  const inbox = collection(db, 'feedback');
  if (id) {
    const item = await getDoc(doc(inbox, id));
    return item.exists() ? [item] : [];
  }
  const after = cursor ? [startAfter(cursor)] : [];
  return (await getDocs(query(inbox, orderBy('createdAt', 'desc'), ...after, limit(10)))).docs;
}

// Keep answers in Firestore. Authentication supplies the current verification state.
export async function readRegistrations(isActive) {
  const {getFunctions, httpsCallable} = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js');
  const service = getFunctions(app, 'europe-west1');
  const lookup = httpsCallable(service, 'registrationAccounts');
  const forms = [], accounts = [];
  let last, cursor = null;
  do {
    if (!isActive()) return;
    const after = last ? [startAfter(last)] : [];
    const page = await getDocs(query(collection(db, 'registrations'), ...after, limit(100)));
    for (const item of page.docs) forms.push({...item.data(), uid:item.id});
    last = page.size === 100 ? page.docs.at(-1) : null;
  } while (last);
  do {
    if (!isActive()) return;
    const {data} = await lookup({cursor});
    accounts.push(...data.accounts);
    cursor = data.cursor;
  } while (cursor);
  const remind = httpsCallable(service, 'resendVerification', {timeout: 110000});
  const send = async (targets, authorization) => {
    const result = await remind({targets, authorization});
    return result.data;
  };
  const settings = (await getDoc(doc(db,'adminAccess','owner'))).data();
  const activity = new Map();
  last = null;
  do {
    if (!isActive()) return;
    const after = last ? [startAfter(last)] : [];
    const page = await getDocs(query(collection(db,'activity'), ...after, limit(100)));
    for (const item of page.docs) activity.set(item.id, item.data());
    last = page.size === 100 ? page.docs.at(-1) : null;
  } while (last);
  const erase = httpsCallable(service, 'deleteParticipant', {timeout:110000});
  return {activity, forms, accounts, send, erase, owner:settings.uid, sender:{clientId:settings.senderClientId, email:settings.senderEmail}};
}

export async function sendFeedback(user, { message, name, screenshots }) {
  if (!user?.emailVerified || user !== auth.currentUser) throw new Error('Login required');
  // One write keeps the message and images together, with no public download URLs.
  await setDoc(doc(collection(db, 'feedback')), {
    uid: user.uid, email: user.email, createdAt: serverTimestamp(), message, name,
    screenshots: screenshots.map(bytes => Bytes.fromUint8Array(bytes))
  });
}

// Remove only the authentication identity. Never delete or rewrite submitted data.
export async function deleteAccount(user, password) {
  if (!user || user !== auth.currentUser || !user.emailVerified) {
    throw new Error('No current verified account');
  }
  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
  await deleteUser(user);
}

export async function restore() {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) await user.reload();
  return auth.currentUser;
}

export async function authenticate(email, password, create) {
  // Keep authentication in memory until email and registration are verified.
  await setPersistence(auth, inMemoryPersistence);
  const action = create ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  return (await action(auth, email, password)).user;
}

export async function sendLink(user, status = 'resend') {
  await sendEmailVerification(user, {url: 'https://ucd-hackathon.github.io/account.html#' + status});
}

const cutoff = Date.parse('2027-03-02T00:00:00Z');
async function record(user, seconds, first = false) {
  if (Date.now() >= cutoff || user !== auth.currentUser) return;
  const ref = doc(db, 'activity', user.uid);
  const entry = () => setDoc(ref, {visits:increment(1), seconds:increment(0),
    entered:serverTimestamp(), seen:serverTimestamp()}, {merge:true});
  if (first) return entry();
  try {
    await updateDoc(ref, {seconds:increment(seconds), seen:serverTimestamp()});
  } catch (e) {
    if (!['not-found','permission-denied'].includes(e.code) || user !== auth.currentUser) throw e;
    // A new document or an expired visit needs an atomic entry increment.
    await entry();
  }
}

let stop = () => {};
onUserChange(user => {
  stop();
  if (!user?.emailVerified || !/@ucd(connect)?[.]ie$/i.test(user.email) || Date.now() >= cutoff) return;
  let start = null, timer;
  function tick() {
    const now = performance.now();
    const seconds = start === null ? 0 : Math.floor((now-start)/1000);
    start = now;
    if (Date.now() >= cutoff) return stop();
    return record(user, seconds > 35 ? 0 : seconds).catch(() => {});
  }
  function focus() {
    if (document.hidden || !document.hasFocus()) return pause();
    if (start !== null) return;
    tick();
    timer = setInterval(tick, 30000);
  }
  function pause() {
    clearInterval(timer);
    if (start !== null && performance.now()-start >= 1000 && Date.now() < cutoff) tick();
    start = null;
  }
  const events = [[document,'visibilitychange',focus],[window,'focus',focus],
    [window,'blur',pause],[window,'pagehide',pause],[window,'pageshow',focus]];
  flush = () => start !== null && performance.now()-start >= 1000 ? tick() : undefined;
  stop = () => {
    flush = () => {};
    clearInterval(timer);
    start = null;
    for (const [target,type,fn] of events) target.removeEventListener(type,fn);
  };
  for (const [target,type,fn] of events) target.addEventListener(type,fn);
  focus();
});

export async function save(user, answers) {
  await setDoc(registration(user), {
    ...answers, email: user.email, createdAt: serverTimestamp(),
    confirmedAt: user.emailVerified ? serverTimestamp() : null
  });
  await record(user, 0, true).catch(() => {});
}

export async function updateRegistration(user, answers) {
  // Patch current questions only. Keep the verified identity, dates and legacy answers.
  const changes = { ...answers };
  if (changes.ucdAffiliation !== 'Student') {
    changes.programmeType = deleteField();
    changes.programme = deleteField();
  }
  await updateDoc(registration(user), changes);
}

// Record first verified access for editing and feedback. Verification already confirmed the saved form.
export async function enter(user, rememberLogin) {
  const ref = registration(user);
  const data = await runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) return null;
    if (!snapshot.data().confirmedAt) tx.update(ref, { confirmedAt: serverTimestamp() });
    return snapshot.data();
  });
  // Restored sessions already have their original persistence mode.
  if (data && rememberLogin !== undefined) {
    await setPersistence(auth, rememberLogin ? browserLocalPersistence : browserSessionPersistence);
  }
  return data;
}
