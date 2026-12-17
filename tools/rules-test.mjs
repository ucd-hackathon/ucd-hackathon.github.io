import { createRequire } from 'node:module';
import { choices, programmes, agentUses, exclusiveUses, aiTraining } from '../choices.mjs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, collection, getDocs, getDoc, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, setLogLevel, Bytes, increment, query, limit } = require('firebase/firestore');
setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId: 'demo-ucd-hackathon', firestore: { host: '127.0.0.1', port: 18080 } });
const uid = 'test-' + Date.now();
const email = uid + '@ucd.ie';
const as = (id, verified, addr = email, provider = 'password') => env.authenticatedContext(id, {
  email: addr, email_verified: verified, firebase: { sign_in_provider: provider }
}).firestore();
const ref = db => doc(db, 'registrations', uid);
const guest = env.unauthenticatedContext().firestore();
const pending = as(uid, false);
const owner = as(uid, true);
const other = as('other', true, 'other@ucdconnect.ie');
const sameEmail = as(uid + '-replacement', true);
const otherProvider = as(uid, true, email, 'google.com');
const mismatchedEmail = as(uid, true, 'different@ucd.ie');
const invalidVerification = as(uid, 'true');
const restricted = [guest, pending, other, sameEmail, otherProvider, mismatchedEmail, invalidVerification];
const automatic = [
  {agentUses: [exclusiveUses[0]], agentAutonomy: 'I have never used an AI agent'},
  {agentUses: [exclusiveUses[1]], agentAutonomy: 'I am unsure'}
];
const overrides = automatic.flatMap(pair => choices.agentAutonomy
  .filter(answer => answer !== pair.agentAutonomy)
  .map(answer => ({ ...pair, agentAutonomy: answer })));
const data = { email, aiTraining, workExperience: 0, createdAt: serverTimestamp(),
  confirmedAt: null, ...Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, v[0]])),
  ucdAffiliation: 'Faculty', aiFluency:choices.aiFluency[1], agentUses, agentAutonomy: 'Gathering information only' };
const noTools = { ...automatic[0], aiFluency:choices.aiFluency[0] };
overrides.push(
  {...automatic[0], agentBuildingExperience:'Once'},
  {agentAutonomy:automatic[0].agentAutonomy},
  {...noTools, generativeAiUse:'Monthly'},
  {aiFluency:choices.aiFluency[0]}
);
const confirm = { confirmedAt: serverTimestamp() };
let checks = 0;
async function deny(op) { await assertFails(op); checks++; }
async function allow(op) { await assertSucceeds(op); checks++; }
try {
  await deny(getDocs(collection(guest, 'registrations')));
  await deny(getDocs(collection(owner, 'registrations')));
  await deny(setDoc(ref(guest), data));
  await deny(setDoc(ref(other), { ...data, email: 'other@ucdconnect.ie', ...confirm }));
  for (const db of [sameEmail, otherProvider]) {
    await deny(setDoc(ref(db), { ...data, ...confirm }));
  }
  for (const addr of ['a@example.org','x@ucd.ie.net','test@sub.ucd.ie','a@b@ucd.ie','x y@ucdconnect.ie',
      'x'.repeat(249) + '@ucd.ie']) {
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
  for (const bad of [[], 'None', ['unknown'], ['None',aiTraining[0]], [aiTraining[0],aiTraining[0]],
      [{value:aiTraining[0]}], [...aiTraining,'Other']]) {
    await deny(setDoc(ref(pending), { ...data, aiTraining:bad }));
  }
  for (const field of ["negotiationExperience","businessSimulations","hackathons","decisionRules","aiFluency","agentAutonomy"]) {
    for (const [i, answer] of choices[field].entries()) {
      const key = uid + '-' + field + i;
      await allow(setDoc(doc(as(key, false), 'registrations', key),
        { ...data, ...(field === 'aiFluency' && i === 0 ? noTools : {}),
          ...(field === 'agentAutonomy' && i === 0 ? automatic[0] : {}),
          [field]:answer, aiTraining:['None'] }));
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
  for (const bad of [[], 'Other', ['unknown'], [agentUses[0],agentUses[0]], exclusiveUses, [true], [...agentUses,'Other'],
      ...exclusiveUses.map(x => [x,agentUses[0]])]) {
    await deny(setDoc(ref(pending), { ...data, agentUses:bad }));
  }
  let serial = 0;
  for (const [programmeType, names] of Object.entries(programmes)) {
    for (const programme of names) {
      const key = uid + '-student-' + serial++;
      const d = doc(as(key, false), 'registrations', key);
      await allow(setDoc(d, { ...data, ...student, programmeType, programme,
        ...automatic[serial % 2] }));
    }
  }
  await allow(getDoc(ref(owner)));
  const feedbackRef = db => doc(collection(db, 'feedback'));
  const feedback = {uid, email, name:'', message:'More time for questions.', screenshots:[], createdAt:serverTimestamp()};
  await deny(setDoc(feedbackRef(owner), feedback));
  for (const [i, change] of overrides.entries()) {
    for (const verified of [false, true]) {
      const key = uid + '-override-' + i + '-' + verified;
      await allow(setDoc(doc(as(key, verified), 'registrations', key),
        { ...data, ...change, ...(verified ? confirm : {}) }));
    }
  }
  await deny(setDoc(ref(invalidVerification), data));
  await deny(setDoc(ref(owner), data));
  await allow(setDoc(ref(pending), data));
  await deny(setDoc(feedbackRef(owner), feedback));
  await deny(updateDoc(ref(owner), {workExperience: 3}));
  await deny(updateDoc(ref(owner), {confirmedAt: new Date(1)}));
  for (const db of restricted) {
    await deny(getDoc(ref(db)));
    await deny(updateDoc(ref(db), confirm));
    await deny(deleteDoc(ref(db)));
  }
  for (const change of [{createdAt:serverTimestamp()},{name:'x'.repeat(5000)},{admin:true},{uid:'other'},{age:9}]) {
    await deny(updateDoc(ref(owner), { ...confirm, ...change }));
  }
  await deny(setDoc(doc(owner, 'registrations', uid, 'extra', 'test'), data));
  await allow(updateDoc(ref(owner), confirm));
  const receipt = feedbackRef(owner);
  const bytes = size => Bytes.fromUint8Array(new Uint8Array(size));
  const five = Array(5).fill(bytes(10));
  await allow(setDoc(receipt, feedback));
  const inboxOwner = {uid:'owner-fixture', email:'fixture@gmail.com'};
  const acl = db => doc(db, 'adminAccess', 'owner');
  const admin = as(inboxOwner.uid, true, inboxOwner.email);
  const list = (db, size=10) => getDocs(query(collection(db, 'feedback'), limit(size)));
  await env.withSecurityRulesDisabled(ctx => setDoc(acl(ctx.firestore()), inboxOwner));
  await allow(getDoc(acl(admin)));
  const activity = db => doc(db,'activity',uid);
  const entry = {seen:serverTimestamp(),entered:serverTimestamp(),visits:increment(1),seconds:increment(0)};
  await allow(setDoc(activity(pending),entry,{merge:true}));
  await deny(getDoc(activity(owner)));
  await deny(getDocs(query(collection(owner,'activity'),limit(100))));
  await deny(setDoc(activity(as('someone',true)),entry,{merge:true}));
  await deny(setDoc(activity(owner),entry,{merge:true}));
  await allow(updateDoc(activity(owner),{seen:serverTimestamp(),seconds:increment(1)}));
  await deny(updateDoc(activity(owner),{seen:serverTimestamp(),seconds:increment(3600)}));
  await allow(getDoc(activity(admin)));
  await allow(getDocs(query(collection(admin,'activity'),limit(100))));
  await env.withSecurityRulesDisabled(ctx => updateDoc(activity(ctx.firestore()),{seen:new Date(Date.now()-1900000)}));
  await deny(updateDoc(activity(owner),{seen:serverTimestamp(),seconds:increment(0)}));
  await allow(setDoc(activity(owner),entry,{merge:true}));
  const stats = (await getDoc(activity(admin))).data();
  if (stats.visits !== 2 || stats.seconds !== 1) throw Error('Incorrect totals');
  const reminder = db => doc(db, 'verificationReminders', uid);
  const stamp = {attemptedAt: serverTimestamp()};
  await deny(setDoc(reminder(admin), {...stamp, email}));
  await deny(setDoc(reminder(admin), {attemptedAt:new Date(1)}));
  await allow(setDoc(reminder(admin), stamp));
  await allow(getDoc(reminder(admin)));
  await deny(setDoc(reminder(admin), stamp));
  await deny(deleteDoc(reminder(admin)));
  await deny(getDocs(collection(admin,'verificationReminders')));
  await env.withSecurityRulesDisabled(ctx => setDoc(reminder(ctx.firestore()), {attemptedAt:new Date(1)}));
  const registrations = (db, n=100) => getDocs(query(collection(db,'registrations'), limit(n)));
  await allow(registrations(admin));
  await deny(registrations(admin, 101));
  await deny(getDocs(collection(admin,'registrations')));
  await deny(updateDoc(ref(admin), {workExperience:2}));
  await deny(deleteDoc(ref(admin)));
  await allow(getDoc(doc(admin, 'feedback', receipt.id)));
  await allow(list(admin));
  await deny(list(admin, 11));
  await deny(getDocs(collection(admin, 'feedback')));
  await allow(getDoc(ref(admin)));
  await deny(updateDoc(doc(admin, 'feedback', receipt.id), {message:'edit'}));
  await deny(deleteDoc(doc(admin, 'feedback', receipt.id)));
  for (const db of [owner, admin, guest, as('replacement',true,inboxOwner.email),
      as(inboxOwner.uid,false,inboxOwner.email), as(inboxOwner.uid,true,'new@gmail.com'),
      as(inboxOwner.uid,true,inboxOwner.email,'google.com'), as('alias',true,'admin@admin.com')]) {
    await deny(setDoc(acl(db), inboxOwner));
    await deny(deleteDoc(acl(db)));
    await deny(getDocs(collection(db, 'adminAccess')));
    if (db === admin) continue;
    await deny(setDoc(reminder(db), stamp));
    await deny(getDoc(reminder(db)));
    await deny(registrations(db));
    await deny(getDoc(acl(db)));
    await deny(list(db));
    await deny(getDoc(doc(db, 'feedback', receipt.id)));
  }
  await allow(setDoc(reminder(admin), stamp));
  await env.withSecurityRulesDisabled(ctx => deleteDoc(acl(ctx.firestore())));
  await deny(getDoc(reminder(admin)));
  await deny(registrations(admin));
  await deny(list(admin));
  await allow(setDoc(feedbackRef(owner), {...feedback, name:'Participant', screenshots:five, message:'a'.repeat(6000)}));
  await allow(setDoc(feedbackRef(owner), {...feedback, screenshots:[bytes(900000)]}));
  for (const db of restricted) await deny(setDoc(feedbackRef(db), feedback));
  for (const db of [...restricted, owner]) {
    const stored = doc(db, 'feedback', receipt.id);
    await deny(getDoc(stored));
    await deny(getDocs(collection(db, 'feedback')));
    await deny(updateDoc(stored, {message:'Changed'}));
    await deny(deleteDoc(stored));
  }
  await deny(setDoc(doc(owner, 'feedback', 'unexpected'), feedback));
  await deny(setDoc(doc(receipt, 'other', 'upload'), {bytes:bytes(5)}));
  for (const key of Object.keys(feedback)) {
    const missing = {...feedback};
    delete missing[key];
    await deny(setDoc(feedbackRef(owner), missing));
  }
  for (const change of [{uid:'someone-else'}, {email:'different@ucd.ie'}, {name:'a'.repeat(101)},
      {name:42}, {message:''}, {message:' \n\t '}, {message:'a'.repeat(6001)}, {message:{}},
      {createdAt:new Date(1)}, {public:true}, {screenshots:'url'}, {screenshots:[bytes(0)]},
      {screenshots:[bytes(900001)]}, {screenshots:[...five,bytes(1)]},
      {screenshots:[...five.slice(0,4), 'bad']}, {screenshots:[...five.slice(0,4),bytes(180001)]}]) {
    await deny(setDoc(feedbackRef(owner), {...feedback, ...change}));
  }
  const edit = {workExperience: 5};
  await allow(updateDoc(ref(owner), edit));
  for (const db of restricted) {
    await deny(getDoc(ref(db)));
    await deny(updateDoc(ref(db), {workExperience: 6}));
    await deny(deleteDoc(ref(db)));
  }
  await deny(getDocs(collection(owner, 'registrations')));
  await deny(getDoc(doc(owner, 'registrations', uid, 'extra', 'test')));
  await deny(getDoc(doc(owner, 'other', uid)));
  await deny(setDoc(doc(owner, 'other', uid), data));
  for (const key of Object.keys(data)) await deny(updateDoc(ref(owner), {[key]:deleteField()}));
  for (const change of overrides) await allow(updateDoc(ref(owner), change));
  await allow(updateDoc(ref(owner), {...automatic[1], agentBuildingExperience:'Once'}));
  await allow(updateDoc(ref(owner), {...noTools, agentBuildingExperience:'Never'}));
  await allow(updateDoc(ref(owner), {aiFluency:data.aiFluency}));
  for (const pair of automatic) await allow(updateDoc(ref(owner), pair));
  await allow(updateDoc(ref(owner), {agentAutonomy:'Recommending decisions'}));
  await allow(updateDoc(ref(owner), {agentUses, agentAutonomy:data.agentAutonomy}));
  for (const change of [{admin:true},{name:'New'},{email:'different@ucd.ie'}, {confirmedAt:null},
    {createdAt:serverTimestamp()}, {workExperience:51}, {workExperience:0.5}, {agentUses:[]},
    {uid}, {age:['18-24']}, {gender:{value:'Male'}}, {aiTraining: ['Other','Other']},
    {aiTraining:['None',aiTraining[0]]}, student, {programme:'Unknown'}]) {
    await deny(updateDoc(ref(owner), change));
  }
  await allow(updateDoc(ref(owner), {...student, programmeType:'MSc', programme}));
  await deny(updateDoc(ref(owner), {programmeType:'MBA'}));
  await deny(updateDoc(ref(owner), {programme:deleteField()}));
  await deny(updateDoc(ref(owner), {ucdAffiliation:'Faculty'}));
  await allow(updateDoc(ref(owner), {ucdAffiliation:'Faculty', programme:deleteField(), programmeType:deleteField()}));
  await deny(updateDoc(ref(owner), confirm));
  await deny(deleteDoc(ref(owner)));
  await allow(getDoc(ref(owner)));
  const id = uid + '-recovered', addr = id + '@ucdconnect.ie';
  await allow(setDoc(doc(as(id,true,addr), 'registrations', id), { ...data, email:addr, workExperience:50, ...confirm }));
  // Exercise the longest validation path on both verified creation and editing.
  const fullId = uid + '-full';
  const full = doc(as(fullId, true), 'registrations', fullId);
  const fullStudent = {...student, programmeType:'MSc', programme:programmes.MSc.at(-1),
    nationality:choices.nationality.at(-1), country:choices.country.at(-1)};
  await allow(setDoc(full, {...data, ...fullStudent, ...automatic[1], ...confirm}));
  await allow(updateDoc(full, {...fullStudent, agentUses, agentAutonomy:data.agentAutonomy}));
  // A pre-existing pending registration can be confirmed unchanged. A subsequent
  // edit requires the current form's values and cannot alter the timestamps.
  const legacyId = uid + '-legacy-authority';
  const legacy = doc(as(legacyId, true), 'registrations', legacyId);
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), 'registrations', legacyId), {...data, ...overrides[0]}));
  await allow(updateDoc(legacy, confirm));
  await allow(updateDoc(legacy, edit));
  await allow(updateDoc(legacy, {...edit, ...automatic[0]}));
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
