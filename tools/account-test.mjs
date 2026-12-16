import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { choices, programmes, agentUses, exclusiveUses, aiTraining } from '../choices.mjs';
import { testSite } from './test-site.mjs';

const project = 'demo-ucd-hackathon';
const auth = 'http://127.0.0.1:19099';
const mail = async email => {
  const { oobCodes } = await (await fetch(auth + '/emulator/v1/projects/' + project + '/oobCodes')).json();
  return oobCodes.filter(x => x.email === email);
};
const apply = async code => {
  assert.equal(new URL(code.oobLink).hostname, '127.0.0.1');
  const response = await fetch(auth + '/identitytoolkit.googleapis.com/v1/accounts:update?key=fake', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: code.oobCode })
  });
  assert.equal(response.status, 200);
};
const records = async email => {
  const endpoint = 'http://127.0.0.1:18080/v1/projects/' + project + '/databases/(default)/documents/registrations?pageSize=500';
  const { documents = [] } = await (await fetch(endpoint, { headers: { Authorization: 'Bearer owner' } })).json();
  return documents.filter(x => x.fields.email.stringValue === email).map(x => x.fields);
};
const { server, browser, url } = await testSite(true);
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(11000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', req => console.log('Request failed', req.url().split('?')[0], req.failure().errorText));
await context.route(/https:\/\/(identitytoolkit|firestore|securetoken)\.googleapis\.com/, r => r.abort());
const remember = page.getByRole('checkbox', { name: 'Stay logged in until you logout' });
async function checkNewTab(expected, whileOpen) {
  const tab = await context.newPage();
  try {
    await tab.goto(url + 'account.html#login');
    await tab.locator('#submit:enabled:visible, #logout:enabled:visible').waitFor();
    assert.equal(await tab.locator('h1').innerText(), expected);
    if (whileOpen) await whileOpen(tab);
  } finally { await tab.close(); }
}
const title = text => page.getByRole('heading', { name: text, exact: true }).waitFor();
const fill = (name, value) => page.locator('[name="' + name + '"]').fill(value);
const click = id => page.locator('#' + id).click();
const alert = text => page.locator('#message').filter({ hasText: text }).waitFor();
const pw = randomUUID();
const login = async (email, password = pw) => {
  await fill('email', email);
  await fill('password', password);
  await click('submit');
};
async function profile() {
  await page.locator('#no-training input').check();
  await page.locator('#exclusive input').first().uncheck();
  for (const [k,v] of Object.entries(choices)) {
    const field = page.locator('[name="' + k + '"]');
    assert.deepEqual(await field.locator('option').evaluateAll(all => all.slice(1).map(o => o.value)), v);
    await field.selectOption(v.at(-1));
  }
  await fill('workExperience', '0');
  await page.locator('#exclusive input').first().check();
}
try {
  await page.goto(url + 'account.html#register');
  await title('Register for the hackathon');
  assert(await page.locator('#remember').isHidden());
  await fill('workExperience', '5');
  await click('back-to-top');
  await page.waitForFunction(() => scrollY === 0);
  assert.equal(new URL(page.url()).hash, '#register');
  assert.equal(await page.locator('[name=workExperience]').inputValue(), '5');
  assert(await page.locator('#footer-links a[href^="mailto:"]').isVisible());
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator('.nav-toggle').click();
  assert.deepEqual(await page.locator('#nav > a').evaluateAll(links => links.map(a => a.getAttribute('href'))),
    ['./#about', './#partners', './#program', './#team', './#faqs']);
  await page.locator('#nav a[href="#login"]').click();
  await title('Login');
  assert(await page.locator('#nav').isHidden());
  assert(await remember.isVisible() && !await remember.isChecked());
  await click('switch');
  await title('Register for the hackathon');
  assert.equal(await page.locator('[name=studentId]').count(), 0);
  assert.equal(await page.locator('[name=levelOfStudy]').count(), 0);
  assert.equal(await page.locator('#email-hint').innerText(), 'Add your full working UCD email address');
  assert.equal(await page.locator('[name=name], [name=academicDiscipline]').count(), 0);
  assert.deepEqual((await page.locator('#profile h2').allTextContents()).slice(-3),
    ['Strategic and competitive experience', 'Programming and AI experience', 'AI agent experience']);
  assert.deepEqual(await page.locator('#profile select, #profile input[type=checkbox]').evaluateAll(nodes =>
    [...new Set(nodes.map(el => el.name))].slice(-12)), [
    'negotiationExperience', 'businessSimulations', 'hackathons', 'programmingExperience',
    'decisionRules', 'generativeAiUse', 'aiFluency', 'aiTraining', 'agentUses', 'agentAutonomy',
    'agentBuildingExperience', 'ragBuildingExperience']);
  assert(await page.locator('#profile select').evaluateAll(nodes =>
    nodes.every(el => el.required && (el.disabled || el.validity.valueMissing))));
  const training = page.locator('#training-options input');
  const none = page.locator('#no-training input');
  assert(await training.first().evaluate(el => !el.checkValidity()));
  await training.first().check();
  await training.nth(1).check();
  assert.equal(await page.locator('#training :checked').count(), 2);
  await none.check();
  assert.equal(await page.locator('#training :checked').count(), 1);
  await training.first().check();
  assert(!await none.isChecked());
  await training.first().uncheck();
  assert(await training.first().evaluate(el => !el.checkValidity()));
  const education = page.getByRole('combobox', { name: 'Highest completed education', exact: true });
  assert(await education.evaluate(el => el.required && el.validity.valueMissing));
  const affiliation = page.locator('[name=ucdAffiliation]');
  const type = page.locator('[name=programmeType]');
  const course = page.locator('[name=programme]');
  assert(await type.isHidden() && await type.isDisabled());
  await affiliation.selectOption('Student');
  assert(await type.evaluate(el => el.validity.valueMissing));
  assert(await course.isHidden() && await course.isDisabled());
  for (const [key, values] of Object.entries(programmes)) {
    await type.selectOption(key);
    assert(await course.evaluate(el => el.validity.valueMissing));
    assert.deepEqual(await course.evaluate(el => [...el.options].slice(1).map(o => o.value)), values);
    await course.selectOption(values[0]);
  }
  const uses = page.locator('#activities input');
  const exclusive = page.locator('#exclusive input');
  const autonomy = page.locator('[name=agentAutonomy]');
  const builds = page.locator('[name=agentBuildingExperience]');
  const rag = page.locator('[name=ragBuildingExperience]');
  const fluency = page.locator('[name=aiFluency]');
  const frequency = page.locator('[name=generativeAiUse]');
  const occupation = page.locator('[name=occupation]');
  assert.equal(await occupation.inputValue(), 'Student');
  await occupation.selectOption('Employed part-time');
  const neverUsed = 'I have never used an AI agent';
  const noUse = page.getByRole('checkbox', { name: 'I haven’t used AI agents', exact: true });
  const unsure = page.getByRole('checkbox', { name: 'I’m not sure whether I’ve used one', exact: true });
  await builds.selectOption('Once');
  await rag.selectOption('2–5 times');
  await unsure.check();
  assert.equal(await builds.inputValue(), 'Once');
  assert(await builds.isEnabled());
  assert.equal(await autonomy.inputValue(), 'I am unsure');
  assert(await autonomy.isDisabled());
  await unsure.uncheck();
  assert(await autonomy.evaluate(el => !el.disabled && el.validity.valueMissing));
  await unsure.check();
  await noUse.check();
  assert.equal(await autonomy.inputValue(), neverUsed);
  assert(await autonomy.isDisabled());
  assert.equal(await builds.inputValue(), 'Never');
  assert(await builds.isDisabled());
  assert.equal(await rag.inputValue(), '2–5 times');
  await noUse.uncheck();
  assert(await builds.evaluate(el => !el.disabled && el.validity.valueMissing));
  await fluency.selectOption(choices.aiFluency[0]);
  assert(await noUse.isChecked() && await noUse.isDisabled());
  assert.equal(await frequency.inputValue(), 'Never');
  assert(await frequency.isDisabled());
  assert.equal(await builds.inputValue(), 'Never');
  await fluency.selectOption(choices.aiFluency[1]);
  assert(await frequency.evaluate(el => !el.disabled && el.validity.valueMissing));
  assert(!await noUse.isChecked());
  await autonomy.selectOption(neverUsed);
  assert(await noUse.isChecked());
  await noUse.uncheck();
  assert(await autonomy.isEnabled());
  assert(await autonomy.evaluate(el => el.validity.valueMissing));
  await autonomy.selectOption('Recommending decisions');
  assert(await uses.first().evaluate(el => !el.checkValidity()));
  await uses.first().check();
  await uses.nth(1).check();
  assert.equal(await autonomy.inputValue(), 'Recommending decisions');
  assert.equal(await page.locator('#uses :checked').count(), 2);
  assert(await autonomy.evaluate(el => el.options[1].disabled));
  await exclusive.first().check();
  assert.equal(await autonomy.inputValue(), neverUsed);
  await unsure.check();
  assert.equal(await autonomy.inputValue(), 'I am unsure');
  assert(await autonomy.isDisabled());
  assert(await builds.evaluate(el => !el.disabled && el.validity.valueMissing));
  assert.equal(await page.locator('#uses :checked').count(), 1);
  await uses.first().check();
  assert(await autonomy.evaluate(el => !el.disabled && el.validity.valueMissing));
  assert.equal(await page.locator('#exclusive :checked').count(), 0);
  await uses.first().uncheck();
  assert(await uses.first().evaluate(el => !el.checkValidity()));
  for (const width of [320,375,640,899,920,1280]) {
    await page.setViewportSize({ width, height: 800 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await affiliation.selectOption('Professional staff');
  assert.equal(await occupation.inputValue(), 'Employed part-time');
  assert(await type.isHidden() && await course.isHidden());
  assert.equal(await type.inputValue(), '');
  assert.equal(await course.inputValue(), '');
  for (const suffix of ['ucdconnect.ie', 'ucd.ie']) {
    const email = randomUUID() + '@' + suffix;
    await title('Register for the hackathon');
    await profile();
    const isStudent = suffix === 'ucdconnect.ie';
    if (isStudent) {
      await affiliation.selectOption('Student');
      await type.selectOption('MSc');
      await course.selectOption(programmes.MSc[0]);
      await uses.first().check();
      assert.equal(await autonomy.inputValue(), '');
      await autonomy.selectOption('Gathering information only');
      await builds.selectOption('Once');
      await uses.nth(1).check();
      await training.first().check();
      await training.nth(1).check();
    }
    const qualification = suffix === 'ucdconnect.ie' ? 'Secondary school' : 'Master’s degree (including MBA)';
    await education.selectOption(qualification);
    for (const invalid of ['x@example.com','a@ucd.ie.org','a@sub.ucd.ie']) {
      await login(invalid);
      assert(await page.locator('[name=email]:invalid').count());
    }
    await fill('workExperience', '0.5');
    await login(email);
    assert(await page.locator('[name=workExperience]:invalid').count());
    await fill('workExperience', '50');
    await login(email, 'short');
    assert(await page.locator('[name=password]:invalid').count());
    await login(email.toUpperCase());
    await title('Check your inbox');
    assert.equal((await mail(email)).length, 1);
    const [saved] = await records(email);
    assert(saved && saved.confirmedAt.nullValue === null);
    assert.equal(saved.workExperience.integerValue, '50');
    assert.equal(saved.highestCompletedEducation.stringValue, qualification);
    assert(!('levelOfStudy' in saved));
    assert.equal(Object.keys(saved).length, isStudent ? 27 : 25);
    assert(!('name' in saved) && !('academicDiscipline' in saved));
    assert.deepEqual(saved.aiTraining.arrayValue.values.map(x => x.stringValue),
      isStudent ? aiTraining.slice(0,2) : ['None']);
    assert.equal(saved.agentBuildingExperience.stringValue, isStudent ? 'Once' : 'Never');
    assert.equal(saved.agentAutonomy.stringValue, isStudent ? 'Gathering information only' : neverUsed);
    for (const field of ["negotiationExperience","businessSimulations","hackathons","decisionRules","aiFluency"]) {
      assert.equal(saved[field].stringValue, choices[field].at(-1));
    }
    assert.equal(saved.ucdAffiliation.stringValue, isStudent ? 'Student' : 'Other');
    assert.equal(saved.programmeType?.stringValue, isStudent ? 'MSc' : undefined);
    assert.equal(saved.programme?.stringValue, isStudent ? programmes.MSc[0] : undefined);
    assert.equal(saved.ragBuildingExperience.stringValue, choices.ragBuildingExperience.at(-1));
    assert.deepEqual(saved.agentUses.arrayValue.values.map(x => x.stringValue),
      isStudent ? agentUses.slice(0,2) : [exclusiveUses[0]]);
    await page.locator('#next .btn').click();
    await remember.check();
    await login(email, 'wrong-pass');
    await alert('Check your UCD email');
    await login(email);
    await title('Check your inbox');
    await checkNewTab('Login');
    await page.getByText('Resend verification email', { exact:true }).click();
    await title('Resend verification');
    await login(email);
    await title('Check your inbox');
    const codes = await mail(email);
    assert.equal(codes.length, 2);
    await apply(codes.at(-1));
    await page.reload();
    await title('Login');
    assert(!await remember.isChecked());
    if (isStudent) await remember.check();
    await login(email);
    await title('You’re registered');
    assert(await page.getByText(/January 2027/).isVisible());
    assert.equal(await page.locator('form:visible').count(), 0);
    const [confirmed] = await records(email);
    assert(confirmed.confirmedAt.timestampValue);
    const profileMenu = page.locator('.profile-menu summary');
    const profileEdit = page.locator('.profile-menu a[href$="#edit"]');
    assert(await page.locator('#nav .account-actions').isHidden());
    await profileMenu.click();
    assert.equal(await profileMenu.innerText(), 'My Profile');
    assert.equal(await page.locator('.profile-identity strong').innerText(), email);
    const feedback = page.getByRole('link', {name:'Feedback to Hackathon organizers'});
    assert.equal(await feedback.getAttribute('href'), await page.evaluate(() =>
      'mailto:' + window.HACKATHON.contactEmail + '?subject=' + encodeURIComponent(window.HACKATHON.name + ' feedback')));
    await page.keyboard.press('Escape');
    assert(await profileEdit.isHidden());
    await profileMenu.click();
    await profileEdit.click();
    await title('Edit registration');
    assert(await page.locator('[name=email]').evaluate(e => e.readOnly));
    assert(await page.locator('#password-label').isHidden());
    assert.equal(await page.locator('[name=workExperience]').inputValue(), '50');
    assert.equal(await education.inputValue(), qualification);
    assert.equal(await autonomy.inputValue(), confirmed.agentAutonomy.stringValue);
    assert.equal(await autonomy.isDisabled(), !isStudent);
    assert.equal(await builds.isDisabled(), !isStudent);
    assert.equal(await builds.inputValue(), confirmed.agentBuildingExperience.stringValue);
    assert.equal(await page.locator('#training :checked').count(), isStudent ? 2 : 1);
    assert.equal(await page.locator('#uses :checked').count(), isStudent ? 2 : 1);
    if (isStudent) assert.equal(await course.inputValue(), programmes.MSc[0]);
    await fill('workExperience', '0');
    if (isStudent) await affiliation.selectOption('Faculty');
    await click('submit');
    await title('You’re registered');
    await alert('changes have been saved');
    const [edited] = await records(email);
    const expected = {...confirmed, workExperience:{integerValue:'0'}};
    if (isStudent) {
      expected.ucdAffiliation = {stringValue:'Faculty'};
      delete expected.programme;
      delete expected.programmeType;
    }
    assert.deepEqual(edited, expected);
    await page.goto(url);
    await profileMenu.waitFor();
    assert(await page.locator('#nav .account-actions').isHidden());
    assert.equal(await page.locator('main .registration-link:visible').count(),2);
    await page.setViewportSize({width:320,height:650});
    await page.locator('.nav-toggle').click();
    await profileMenu.click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await profileEdit.click();
    await title('Edit registration');
    assert.equal(await page.locator('[name=workExperience]').inputValue(), '0');
    assert(await course.isHidden());
    await fill('workExperience','9');
    await click('cancel-edit');
    await title('You’re registered');
    assert.deepEqual(await records(email), [edited]);
    await page.setViewportSize({width:1280,height:800});
    await page.reload();
    await title('You’re registered');
    await checkNewTab(isStudent ? 'You’re registered' : 'Login', async tab => {
      if (isStudent) await page.goto(url);
      await profileMenu.click();
      await click('profile-logout');
      await page.locator('#nav .account-actions').waitFor();
      if (isStudent) await page.locator('#nav a[href="account.html#login"]').click();
      await tab.getByRole('heading', { name: 'Login', exact: true }).waitFor({ timeout: 5000 });
    });
    await title('Login');
    assert(!await remember.isChecked());
    await checkNewTab('Login');
    await page.reload();
    await title('Login');
    await click('forgot');
    await title('Reset password');
    await fill('email', email);
    await click('submit');
    await alert('password reset link');
    assert.equal((await mail(email)).at(-1).requestType, 'PASSWORD_RESET');
    await click('switch');
    await profile();
    await login(email);
    await alert('already has an account');
    assert.deepEqual(await records(email), [edited]);
    console.log(suffix + ' passed signup, blocked login, resend, verification, login, persistence, logout, reset and duplicate checks');
  }
  const interrupted = randomUUID() + '@ucd.ie';
  const dbEndpoint = 'http://127.0.0.1:18080/**';
  await page.route(dbEndpoint, r => r.fulfill({ status: 403, contentType: 'application/json',
    body: JSON.stringify({error: {code:403,message:'Test interruption',status:'PERMISSION_DENIED'}}) }));
  await login(interrupted);
  await title('Check your inbox');
  await alert('answers weren’t saved');
  await page.unroute(dbEndpoint);
  const [verification] = await mail(interrupted);
  const handler = await browser.newPage();
  assert.equal(new URL(verification.oobLink).hostname, '127.0.0.1');
  const returnUrl = 'https://ucd-hackathon.github.io/account.html#login';
  await handler.route('https://ucd-hackathon.github.io/account.html*', r => r.fulfill({ body: 'Test return page' }));
  await handler.goto(verification.oobLink);
  await handler.waitForURL(returnUrl);
  await handler.close();
  await page.locator('#next .btn').click();
  await login(interrupted);
  await title('Finish registration');
  await profile();
  await unsure.check();
  await builds.selectOption('Never');
  await click('submit');
  await title('You’re registered');
  const [recovered] = await records(interrupted);
  assert(recovered.confirmedAt.timestampValue);
  assert.equal(recovered.agentAutonomy.stringValue, 'I am unsure');
  assert.deepEqual(recovered.agentUses.arrayValue.values.map(x => x.stringValue), [exclusiveUses[1]]);
  console.log('Verified email link in a different browser session and recovered an interrupted registration');
  // Only test destructive actions against the demo Auth emulator.
  const users = async () => {
    const url = auth + '/identitytoolkit.googleapis.com/v1/projects/' + project + '/accounts:batchGet';
    const response = await fetch(url, { headers: { Authorization: 'Bearer owner' } });
    assert.equal(response.status, 200);
    return (await response.json()).users || [];
  };
  const original = await records(interrupted);
  const account = (await users()).find(u => u.email === interrupted);
  assert(account?.emailVerified);
  await page.setViewportSize({ width: 320, height: 568 });
  await click('delete-account');
  const dialog = page.locator('#delete-dialog');
  const consent = dialog.getByRole('checkbox');
  const currentPassword = page.locator('#delete-password');
  assert(await dialog.isVisible());
  assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(await page.locator('#delete-email').innerText(), interrupted);
  await currentPassword.fill(pw);
  await click('confirm-delete');
  assert(await consent.evaluate(e => e.validity.valueMissing));
  await consent.check();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await click('delete-account');
  assert.equal(await currentPassword.inputValue(), '');
  assert.equal(await consent.isChecked(), false);
  await click('cancel-delete');
  await dialog.waitFor({state:'hidden'});
  await click('delete-account');
  await currentPassword.fill('incorrect-password');
  await consent.check();
  await click('confirm-delete');
  await page.getByText('Incorrect hackathon password.', {exact:false}).waitFor();
  assert((await users()).some(u => u.localId === account.localId));
  assert.deepEqual(await records(interrupted), original);
  await currentPassword.fill(pw);
  await click('confirm-delete');
  await title('Login');
  await alert('account was deleted');
  assert(await page.locator('#delete-account').isHidden());
  assert(!(await users()).some(u => u.localId === account.localId));
  assert.deepEqual(await records(interrupted), original);
  await page.reload();
  await title('Login');
  await login(interrupted);
  await alert('Check your UCD email');
  await click('switch');
  await profile();
  await login(interrupted);
  await title('Check your inbox');
  const replacement = (await users()).find(u => u.email === interrupted);
  assert(replacement && replacement.localId !== account.localId);
  const both = await records(interrupted);
  assert.equal(both.length, 2);
  assert.deepEqual(both.find(r => r.confirmedAt.timestampValue), original[0]);
  console.log('Account deletion passed cancellation, password, retention, session and re-registration checks');
  assert.deepEqual(errors, []);
} catch (error) {
  console.error('Screen:', await page.locator('h1').innerText(), await page.locator('#description').innerText(), await page.locator('#message').innerText(), errors);
  throw error;
} finally { await browser.close(); server.close(); }
