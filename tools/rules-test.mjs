import { createRequire } from 'node:module';
import { choices, programmes, agentUses, exclusiveUses, aiTraining } from '../choices.mjs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, collection, getDocs, getDoc, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, setLogLevel } = require('firebase/firestore');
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
const data = { email, aiTraining, workExperience: 0, createdAt: serverTimestamp(),
  confirmedAt: null, ...Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, v[0]])),
  ucdAffiliation: 'Faculty', agentUses };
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
  for (const change of [{name:'Test Person'},{academicDiscipline:'Business'},{workExperience:51},{workExperience:-1},
      {workExperience:1.2},{workExperience:'1'},{email:'other@ucd.ie'},{createdAt:new Date(1)},confirm,
      {admin:true},{uid:'other'},{studentId:123}, ...Object.keys(choices).map(k => ({[k]:'invalid'}))]) {
    await deny(setDoc(ref(pending), { ...data, ...change }));
  }
  for (const key of Object.keys(data)) {
    const copy = { ...data };
    delete copy[key];
    await deny(setDoc(ref(pending), copy));
  }
  for (const bad of [[], 'None', ['unknown'], ['None',aiTraining[0]], [aiTraining[0],aiTraining[0]]]) {
    await deny(setDoc(ref(pending), { ...data, aiTraining:bad }));
  }
  for (const field of ["negotiationExperience","businessSimulations","hackathons","decisionRules","aiFluency","agentAutonomy"]) {
    for (const [i, answer] of choices[field].entries()) {
      const key = uid + '-' + field + i;
      await allow(setDoc(doc(as(key, false), 'registrations', key),
        { ...data, [field]:answer, aiTraining:['None'] }));
    }
  }
  const student = { ucdAffiliation:'Student' };
  const programme = programmes.MSc[0];
  for (const change of [student, {...student, programme}, {...student, programmeType:'MSc'},
      {...student, programmeType:'MBA', programme}, {...student, programmeType:'Unknown', programme},
      {...student, programmeType:'MSc', programme:'Unknown'}, {programme}, {programmeType:'MSc'},
      {programme, programmeType:'MSc'}]) {
    await deny(setDoc(ref(pending), { ...data, ...change }));
  }
  for (const bad of [[], 'Other', ['unknown'], [agentUses[0],agentUses[0]], exclusiveUses,
      ...exclusiveUses.map(x => [x,agentUses[0]])]) {
    await deny(setDoc(ref(pending), { ...data, agentUses:bad }));
  }
  let serial = 0;
  for (const [programmeType, names] of Object.entries(programmes)) {
    for (const programme of names) {
      const key = uid + '-student-' + serial++;
      const d = doc(as(key, false), 'registrations', key);
      await allow(setDoc(d, { ...data, ...student, programmeType, programme,
        agentUses:[exclusiveUses[serial % 2]] }));
    }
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
  const edit = {workExperience: 5};
  await allow(updateDoc(ref(owner), edit));
  for (const db of [pending, other, guest, as(uid,true,'different@ucd.ie')]) {
    await deny(updateDoc(ref(db), {workExperience: 6}));
  }
  for (const change of [{admin:true},{name:'New'},{email:'different@ucd.ie'}, {confirmedAt:null},
    {createdAt:serverTimestamp()}, {workExperience:51}, {age:deleteField()}, {agentUses:[]},
    {aiTraining:['None',aiTraining[0]]}, student, {programme:'Unknown'}]) {
    await deny(updateDoc(ref(owner), change));
  }
  await allow(updateDoc(ref(owner), {...student, programmeType:'MSc', programme}));
  await deny(updateDoc(ref(owner), {ucdAffiliation:'Faculty'}));
  await allow(updateDoc(ref(owner), {ucdAffiliation:'Faculty', programme:deleteField(), programmeType:deleteField()}));
  await deny(updateDoc(ref(owner), confirm));
  await deny(deleteDoc(ref(owner)));
  await allow(getDoc(ref(owner)));
  const id = uid + '-recovered', addr = id + '@ucdconnect.ie';
  await allow(setDoc(doc(as(id,true,addr), 'registrations', id), { ...data, email:addr, workExperience:50, ...confirm }));
  for (const [i, highestCompletedEducation] of choices.highestCompletedEducation.entries()) {
    const key = uid + '-education-' + i;
    await allow(setDoc(doc(as(key, false), 'registrations', key), { ...data, highestCompletedEducation }));
  }
  const older = { ...data, name:'Test Person', academicDiscipline:'Business' };
  for (const k of ["negotiationExperience","businessSimulations","hackathons","decisionRules","aiFluency","agentAutonomy","aiTraining"]) delete older[k];
  const olderId = uid + '-older';
  const olderRef = doc(as(olderId,true), 'registrations', olderId);
  await deny(setDoc(olderRef, { ...older, ...confirm }));
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), 'registrations', olderId), older));
  await deny(updateDoc(olderRef, { ...confirm, name:'Changed' }));
  await deny(updateDoc(doc(as(olderId,true,'other@ucd.ie'), 'registrations', olderId), confirm));
  await allow(updateDoc(olderRef, confirm));
  const {email: ignoredEmail, createdAt, confirmedAt, ...currentAnswers} = data;
  await allow(updateDoc(olderRef, currentAnswers));
  await deny(updateDoc(olderRef, {name:deleteField()}));
  await deny(updateDoc(olderRef, {academicDiscipline:'Changed'}));
  const earlier = { ...older };
  for (const k of ['agentUses','ucdAffiliation','academicDiscipline','programmingExperience',
      'generativeAiUse','agentBuildingExperience','ragBuildingExperience']) delete earlier[k];
  const earlierId = uid + '-earlier';
  const earlierRef = doc(as(earlierId, true), 'registrations', earlierId);
  await deny(setDoc(earlierRef, { ...earlier, ...confirm }));
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), 'registrations', earlierId), earlier));
  await deny(updateDoc(earlierRef, { ...confirm, ucdAffiliation:'Student' }));
  await allow(updateDoc(earlierRef, confirm));
  const previous = { ...earlier, levelOfStudy: 'Undergraduate' };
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
