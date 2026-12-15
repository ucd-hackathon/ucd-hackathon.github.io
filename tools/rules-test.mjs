import { createRequire } from 'node:module';
import { choices } from '../choices.mjs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, collection, getDocs, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, setLogLevel } = require('firebase/firestore');
setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId: 'demo-ucd-hackathon', firestore: { host: '127.0.0.1', port: 18080 } });
const uid = 'test-' + Date.now();
const email = uid + '@ucd.ie';
const as = (id, verified, addr = email) => env.authenticatedContext(id, {
  email: addr, email_verified: verified, firebase: { sign_in_provider: 'password' }
}).firestore();
const ref = db => doc(db, 'registrations', uid);
const guest = env.unauthenticatedContext().firestore();
const pending = as(uid, false);
const owner = as(uid, true);
const other = as('other', true, 'other@ucdconnect.ie');
const data = { email, name: 'Test Person', workExperience: 0, createdAt: serverTimestamp(),
  confirmedAt: null, ...Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, v[0]])) };
const confirm = { confirmedAt: serverTimestamp() };
let checks = 0;
async function deny(op) { await assertFails(op); checks++; }
async function allow(op) { await assertSucceeds(op); checks++; }
try {
  await deny(getDocs(collection(guest, 'registrations')));
  await deny(getDocs(collection(owner, 'registrations')));
  await deny(setDoc(ref(guest), data));
  await deny(setDoc(ref(other), { ...data, email: 'other@ucdconnect.ie', ...confirm }));
  for (const addr of ['a@example.org','x@ucd.ie.net','test@sub.ucd.ie','a@b@ucd.ie','x y@ucdconnect.ie']) {
    await deny(setDoc(ref(as(uid, true, addr)), { ...data, email: addr, ...confirm }));
  }
  for (const change of [{name:''},{name:'  '},{name:'x'.repeat(10000)},{workExperience:51},{workExperience:-1},
      {workExperience:1.2},{workExperience:'1'},{email:'other@ucd.ie'},{createdAt:new Date(1)},confirm,
      {admin:true},{uid:'other'},{studentId:123}, ...Object.keys(choices).map(k => ({[k]:'invalid'}))]) {
    await deny(setDoc(ref(pending), { ...data, ...change }));
  }
  for (const key of Object.keys(data)) {
    const copy = { ...data };
    delete copy[key];
    await deny(setDoc(ref(pending), copy));
  }
  await allow(getDoc(ref(owner)));
  await allow(setDoc(ref(pending), data));
  for (const db of [pending, other, guest]) {
    await deny(getDoc(ref(db)));
    await deny(updateDoc(ref(db), confirm));
    await deny(deleteDoc(ref(db)));
  }
  for (const change of [{createdAt:serverTimestamp()},{name:'x'.repeat(5000)},{admin:true},{uid:'other'},{age:9}]) {
    await deny(updateDoc(ref(owner), { ...confirm, ...change }));
  }
  await deny(setDoc(doc(owner, 'registrations', uid, 'extra', 'test'), data));
  await allow(updateDoc(ref(owner), confirm));
  await deny(updateDoc(ref(owner), confirm));
  await deny(deleteDoc(ref(owner)));
  await allow(getDoc(ref(owner)));
  const id = uid + '-recovered', addr = id + '@ucdconnect.ie';
  await allow(setDoc(doc(as(id,true,addr), 'registrations', id), { ...data, email:addr, workExperience:50, ...confirm }));
  for (const [i, highestCompletedEducation] of choices.highestCompletedEducation.entries()) {
    const key = uid + '-education-' + i;
    await allow(setDoc(doc(as(key, false), 'registrations', key), { ...data, highestCompletedEducation }));
  }
  const previous = { ...data, levelOfStudy: 'Undergraduate' };
  delete previous.highestCompletedEducation;
  const oldId = uid + '-previous';
  const oldRef = doc(as(oldId, true), 'registrations', oldId);
  await deny(setDoc(oldRef, { ...previous, ...confirm }));
  await deny(setDoc(oldRef, { ...data, ...previous, ...confirm }));
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), 'registrations', oldId), previous));
  await deny(updateDoc(oldRef, { ...confirm, levelOfStudy: 'MBA' }));
  await allow(updateDoc(oldRef, confirm));
  console.log(checks + ' Firestore checks passed');
} finally { await env.cleanup(); }
