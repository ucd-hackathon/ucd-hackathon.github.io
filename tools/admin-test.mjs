import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { testSite } from './test-site.mjs';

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
  await page.click('.profile-menu summary');
  await page.click('#profile-logout');
  await page.waitForSelector('#submit:visible');
  assert.equal(await page.locator('#reports article, #image-preview img[src], .profile-menu').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Admin login, menu, paging, direct report, screenshots, mobile and logout passed');
} finally { await browser.close(); server.close(); }
