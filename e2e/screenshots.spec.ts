import { test } from '@playwright/test';

const SCREENSHOT_DIR = 'test-results/screenshots';
const PAGES = [
  { name: 'top', label: 'トップページ', path: '/' },
  { name: 'terms', label: '利用規約', path: '/terms/' },
  { name: 'privacy', label: 'プライバシーポリシー', path: '/privacy/' },
];

// 見た目の確認用にページ全体を保存する。CI では成果物として残す
for (const { name, label, path: pagePath } of PAGES) {
  test(`${label}全体のスクリーンショットを保存する`, async ({ page }, testInfo) => {
    await page.goto(pagePath);
    await page.evaluate(() => document.fonts.ready);
    const path = `${SCREENSHOT_DIR}/${name}-${testInfo.project.name}.png`;
    await page.screenshot({ path, fullPage: true });
    await testInfo.attach(`${name}-${testInfo.project.name}`, { path, contentType: 'image/png' });
  });
}
