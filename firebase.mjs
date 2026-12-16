import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  initializeAuth, browserSessionPersistence, browserLocalPersistence, inMemoryPersistence, setPersistence, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  sendEmailVerification, sendPasswordResetEmail, EmailAuthProvider,
  reauthenticateWithCredential, deleteUser
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, doc, setDoc, runTransaction, serverTimestamp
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

export const logout = () => signOut(auth);
export const onUserChange = callback => onAuthStateChanged(auth, callback);
export const reset = email => sendPasswordResetEmail(auth, email, link);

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

export async function sendLink(user) {
  await sendEmailVerification(user, link);
}

export async function save(user, answers) {
  await setDoc(registration(user), {
    ...answers, email: user.email, createdAt: serverTimestamp(),
    confirmedAt: user.emailVerified ? serverTimestamp() : null
  });
}

// A verified first login promotes the existing form once, including across devices.
export async function enter(user, rememberLogin) {
  const ref = registration(user);
  const complete = await runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) return false;
    if (!snapshot.data().confirmedAt) tx.update(ref, { confirmedAt: serverTimestamp() });
    return true;
  });
  // Restored sessions already have their original persistence mode.
  if (complete && rememberLogin !== undefined) {
    await setPersistence(auth, rememberLogin ? browserLocalPersistence : browserSessionPersistence);
  }
  return complete;
}
