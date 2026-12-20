import { chromium } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });

await context.addInitScript(() => {
  localStorage.setItem('CurrentUser', JSON.stringify({
    tenantId: 'test-tenant', email: 'test@test.com', enterprise: 'TEST',
    enterprises: [{ id: 'TEST', name: 'Test Enterprise' }]
  }));
});

const page = await context.newPage();
await page.goto('http://localhost:4200/account-info');
await page.waitForTimeout(3000);

// Populate form via Angular component
await page.evaluate(() => {
  const acctEl = document.querySelector('app-account-info');
  if (!acctEl || !window.ng) return;
  const comp = window.ng.getComponent(acctEl);
  if (comp) {
    comp.onPatientSelected({ accountId: '10179', firstName: 'Paul', lastName: 'Banner' });
    window.ng.applyChanges(acctEl);
  }
});
await page.waitForTimeout(2000);

// Screenshot at top
await page.screenshot({ path: 'public/verify-scroll-1-top.png' });
console.log('Screenshot 1: top of form');

// Scroll to middle
await page.evaluate(() => {
  const s = document.querySelector('.ai-form-scroll');
  if (s) s.scrollTop = 400;
});
await page.waitForTimeout(300);
await page.screenshot({ path: 'public/verify-scroll-2-mid.png' });
console.log('Screenshot 2: middle');

// Scroll to bottom
await page.evaluate(() => {
  const s = document.querySelector('.ai-form-scroll');
  if (s) s.scrollTop = s.scrollHeight;
});
await page.waitForTimeout(300);
await page.screenshot({ path: 'public/verify-scroll-3-bottom.png' });
console.log('Screenshot 3: bottom - full content visible?');

// Check if scroll worked (scrollTop > 0)
const scrollInfo = await page.evaluate(() => {
  const s = document.querySelector('.ai-form-scroll');
  return s ? { scrollTop: s.scrollTop, scrollHeight: s.scrollHeight, clientHeight: s.clientHeight } : null;
});
console.log('Scroll info:', scrollInfo);

await browser.close();
