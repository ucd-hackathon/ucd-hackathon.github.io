import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { testSite } from './test-site.mjs';
import { createRequire } from 'node:module';
const ExcelJS = createRequire(import.meta.url)('exceljs');

const project = 'demo-ucd-hackathon';
const base = 'http://127.0.0.1:18080/v1/projects/' + project + '/databases/(default)/documents/';
const email = 'inbox-' + randomUUID() + '@gmail.com';
const password = randomUUID();
const headers = {'Content-Type':'application/json', Authorization:'Bearer owner'};
const api = 'http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/projects/' + project;
const account = await fetch(api + '/accounts', {method:'POST', headers,
  body:JSON.stringify({email,password,emailVerified:true})});
assert.equal(account.status,200,await account.clone().text());
const uid = (await account.json()).localId;
const str = stringValue => ({stringValue});
async function put(path, fields) {
  const result = await fetch(base + path, {headers, method:'PATCH', body:JSON.stringify({fields})});
  assert.equal(result.status, 200);
}
await put('adminAccess/owner', {email:str(email),uid:str(uid)});
const fixture = async (email, emailVerified) => {
  const response = await fetch(api + '/accounts', {method:'POST', headers,
    body:JSON.stringify({email,password,emailVerified})});
  assert.equal(response.status, 200);
  return (await response.json()).localId;
};
const submitted = 'student@ucdconnect.ie';
const verified = await fixture(submitted, true);
const unverified = await fixture('faculty@ucd.ie',false);
await fixture('incomplete@ucd.ie',true);
const createdAt = {timestampValue:new Date().toISOString()};
await put('registrations/'+verified, {email:str(submitted),createdAt,confirmedAt:{nullValue:null},
  name:str('=1+2'),workExperience:{integerValue:0}, programme:str('MSc Example'),
  aiTraining:{arrayValue:{values:[str('Workshop'),str('Online course')]}}});
await put('registrations/'+unverified, {email:str('faculty@ucd.ie'),createdAt,confirmedAt:{nullValue:null}});
await Promise.all(Array.from({length:101},(_,i)=>put('registrations/archived-'+i,{
  email:str('archived'+i+'@ucd.ie'),confirmedAt:createdAt,createdAt})));
// A verified participant cannot list email verification records.
const signedIn = await fetch('http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',
  {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:submitted,password,returnSecureToken:true})});
const {idToken} = await signedIn.json();
assert(idToken);
for (const token of [null,idToken]) {
  const authHeader = token ? {Authorization:'Bearer '+token} : {};
  const response = await fetch('http://127.0.0.1:15001/'+project+'/europe-west1/registrationAccounts',
    {method:'POST',headers:{'Content-Type':'application/json',...authHeader},body:'{"data":{}}'});
  assert.equal(response.status,403);
  const denied = await fetch('http://127.0.0.1:15001/'+project+'/europe-west1/resendVerification',
    {method:'POST',headers:{'Content-Type':'application/json',...authHeader},body:'{"data":{"targets":[]}}'});
  assert.equal(denied.status,403);
}
const {server,browser,url} = await testSite(true);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(11000);
  await page.route(/https:\/\/(identitytoolkit|firestore|securetoken)\.googleapis\.com/, r => r.abort());
  await page.goto(url + 'account.html#admin');
  const bytesValue = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#003c71';ctx.fillRect(0,0,300,150);
    ctx.fillStyle = 'white';ctx.font = '22px sans-serif';ctx.fillText('Example screenshot',40,86);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const first = 'A'.repeat(20);
  for (let n=0;n<11;n++) {
    await put('feedback/' + (n ? String(n).padStart(20,'0') : first), {
      name:str('Test Participant'),email:str('participant@ucd.ie'),uid:str('test'),
      message:str(n ? 'Please add the venue to the schedule.' : 'The mobile menu showed <b>HTML</b> instead of text.'),
      createdAt:{timestampValue:new Date(Date.now()+60000-n*1000).toISOString()},
      screenshots:{arrayValue:{values:n ? [] : [{bytesValue}]}}
    });
  }
  await page.locator('#submit:enabled:visible').waitFor();
  assert(await page.locator('#admin-inbox').isHidden());
  const reveal = page.getByRole('checkbox', {name:'Show password'});
  const secret = page.locator('#password');
  assert(!await reveal.isChecked());
  assert.equal(await secret.getAttribute('type'),'password');
  await secret.fill('Example only');
  await reveal.check();
  assert.equal(await secret.getAttribute('type'),'text');
  assert.equal(await secret.inputValue(),'Example only');
  await reveal.uncheck();
  assert.equal(await secret.getAttribute('type'),'password');
  assert.equal(await secret.inputValue(),'Example only');
  await reveal.check();
  await page.click('#switch');
  await page.getByRole('heading',{name:'Register for the hackathon'}).waitFor();
  assert(!await reveal.isChecked());
  assert.equal(await secret.getAttribute('type'),'password');
  assert.equal(await secret.inputValue(),'');
  await page.click('#switch');
  await page.getByRole('heading',{name:'Login'}).waitFor();
  await page.fill('[name=email]', 'admin@admin.com');
  await page.fill('#owner-email', email);
  await page.fill('[name=password]',password);
  assert(await page.locator('#remember').isHidden());
  await page.click('#submit');
  await page.locator('#reports article').first().waitFor();
  assert.equal(await page.locator('#reports article').count(),10);
  assert.equal(await page.locator('#reports b').count(),0);
  assert.equal(await page.locator('#reports .report-photos button').count(),1);
  await page.locator('.report-photos button').first().click();
  await page.waitForFunction(()=>document.querySelector('#image-preview[open] img')?.naturalWidth>0);
  await page.click('#image-preview button');
  await page.click('#more-reports');
  await page.locator('#reports article').nth(10).waitFor();
  await page.goto(url+'account.html#admin/'+first);
  await page.waitForSelector('#reports article');
  assert.equal(await page.locator('#reports article').count(),1);
  await page.click('#refresh-inbox');
  await page.locator('#reports article').nth(9).waitFor();
  for (const width of [1280,320]) {
    await page.setViewportSize({width,height:820});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:'tools/shot-admin-'+width+'.png'});
  }
  await page.setViewportSize({width:1280,height:820});
  await page.goto(url);
  await page.click('.profile-menu summary');
  await page.getByRole('link',{name:'Admin',exact:true}).click();
  await page.waitForSelector('#reports article');
  await page.getByRole('link',{name:'Registrations',exact:true}).click();
  await page.waitForSelector('#reg-list details');
  assert.equal(await page.locator('#reg-list details').count(),20);
  assert.match(await page.innerText('#reg-info'),/104/);
  await page.click('#reg-next');
  assert.match(await page.innerText('#reg-info'),/21–40/);
  await page.selectOption('#reg-filter','Unverified');
  assert.equal(await page.locator('#reg-list details').count(),1);
  assert.match(await page.innerText('#reg-list'),/faculty@ucd.ie/);
  const codes = async () => (await (await fetch('http://127.0.0.1:19099/emulator/v1/projects/'+project+'/oobCodes')).json()).oobCodes;
  await page.click('#reg-list summary');
  await page.click('.reminder-row button');
  assert.match(await page.innerText('#reminder-recipients'),/faculty@ucd.ie/);
  await page.click('#cancel-reminder');
  assert.equal((await codes()).length,0);
  await page.click('.reminder-row button');
  await page.click('#confirm-reminder');
  await page.waitForSelector('#reminder-summary:not(:empty)');
  assert.match(await page.innerText('#reminder-summary'),/Verification email sent/);
  const messages = await codes();
  assert.equal(messages.length,1);
  assert.equal(messages[0].email,'faculty@ucd.ie');
  assert.equal(messages[0].requestType,'VERIFY_EMAIL');
  await page.click('#remind-all');
  await page.click('#confirm-reminder');
  await page.waitForSelector('#reminder-dialog',{state:'hidden'});
  assert.match(await page.innerText('#reminder-summary'),/1 recent/);
  assert.equal((await codes()).length,1);
  await page.selectOption('#reg-filter','Verified');
  assert.equal(await page.locator('.reminder-row button').count(),0);
  await page.fill('#reg-search','MSc Example');
  await page.click('#reg-list summary');
  assert.match(await page.innerText('#reg-list'),/Workshop/);
  assert.match(await page.innerText('#reg-list'),/Confirmed/);
  for (const width of [1280,320]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:'tools/shot-registrations-'+width+'.png'});
  }
  const [file] = await Promise.all([page.waitForEvent('download'),page.click('#export-registrations')]);
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(await file.path());
  const sheet = book.getWorksheet('Registrations');
  assert.equal(sheet.rowCount,105);
  const headersRow = sheet.getRow(1).values;
  const cell = (row, key) => row.getCell(headersRow.indexOf(key)).value;
  const records = sheet.getRows(2,104);
  const student = records.find(r=>cell(r,'Email')===submitted);
  assert.equal(cell(student,'Email verification'),'Verified');
  assert.equal(cell(student,'Name (legacy)'),'=1+2');
  assert.equal(cell(student,'Work experience (years)'),0);
  assert.equal(cell(student,'Types of AI training undertaken'),'Workshop\nOnline course');
  assert.equal(cell(student,'First verified login (UTC)'),null);
  assert.equal(cell(student,'Registration'),'Confirmed');
  assert(cell(student,'Form submitted (UTC)') instanceof Date);
  assert.equal(records.filter(r=>cell(r,'Email verification')==='Unavailable').length,101);
  assert.equal(records.filter(r=>cell(r,'Registration')==='No saved form').length,1);
  assert.equal(records.filter(r=>cell(r,'Email verification')==='Unverified').length,1);
  assert(sheet.autoFilter && sheet.views[0].state==='frozen');
  // Use more than a page of unverified accounts, then change two accounts after loading.
  const pending = [];
  for (let i=0;i<22;i++) pending.push(await fixture('pending'+i+'@ucdconnect.ie',false));
  await page.click('#refresh-registrations');
  await page.getByText('23 active accounts are unverified').waitFor();
  for (const [localId,change] of [[pending[0],{emailVerified:true}],[pending[1],{disableUser:true}]]) {
    const updated = await fetch(api+'/accounts:update',{method:'POST',headers,body:JSON.stringify({localId,...change})});
    assert.equal(updated.status,200);
  }
  await page.fill('#reg-search','pending2@');
  assert.equal(await page.locator('#reg-list details').count(),1);
  await page.click('#reg-list summary');
  await page.click('#remind-all');
  assert.match(await page.innerText('#reminder-recipients'),/all 23/);
  assert(await page.evaluate(()=>document.querySelector('#reminder-dialog').scrollWidth<=innerWidth));
  await page.screenshot({path:'tools/shot-reminders-320.png'});
  await page.click('#confirm-reminder');
  await page.waitForSelector('#reminder-dialog',{state:'hidden',timeout:60000});
  assert.match(await page.innerText('#reminder-summary'),/20 sent · 1 recent · 2 no longer eligible · 0 not confirmed/);
  const received = await codes();
  assert.equal(received.length,21);
  assert.equal(new Set(received.map(m=>m.email)).size,21);
  assert(received.every(m=>m.requestType==='VERIFY_EMAIL'));
  assert(!received.some(m=>/^pending[01]@/.test(m.email)));
  console.log('Resends passed cancellation, cooldown, stale status and bulk delivery across filters and pages');
  await page.setViewportSize({width:1280,height:820});
  console.log('Registration owner access, verification, search, mobile and complete Excel export passed');
  await page.click('.profile-menu summary');
  await page.click('#profile-logout');
  await page.waitForSelector('#submit:visible');
  assert.equal(await page.locator('#reports article, #image-preview img[src], .profile-menu, #reg-list details').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Admin login, menu, paging, direct report, screenshots, mobile and logout passed');
} finally { await browser.close(); server.close(); }
