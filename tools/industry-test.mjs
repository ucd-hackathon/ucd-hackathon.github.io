import assert from 'node:assert/strict';
import { testSite } from './test-site.mjs';

const { server, browser, url } = await testSite();
try {
  const page = await browser.newPage();
  await page.goto((process.argv[2] || url) + 'account.html#register');
  const field = name => page.locator('[name=' + name + ']');
  const years = field('workExperience');
  const industry = field('industry');
  await field('ucdAffiliation').selectOption('Student');
  assert.equal(await industry.inputValue(), '');
  await years.fill('0');
  assert.equal(await industry.inputValue(), 'Not applicable');
  await years.fill('5');
  assert.equal(await industry.inputValue(), '');
  await industry.selectOption('Not applicable');
  await industry.selectOption('Consulting');
  await years.fill('0');
  assert.equal(await industry.inputValue(), 'Consulting');
  console.log('Industry checks passed');
} finally {
  await browser.close();
  server.close();
}
