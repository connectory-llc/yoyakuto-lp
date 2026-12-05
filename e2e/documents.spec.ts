import { expect, type Page, test } from '@playwright/test';

const SITE_ORIGIN = 'https://yoyakuto.com';
const FIRST_ARTICLE_NUMBER = 1;
const NO_OVERFLOW = 0;
const NONE = 0;
// 対応する最小の画面幅。iPhone SE（第 1 世代）などの 320px を想定する
const NARROWEST_VIEWPORT = { width: 320, height: 568 };

function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function articleNumbers(page: Page) {
  const labels = await page.locator('main h2 .number').allTextContents();
  return labels.map((label) => Number(/^第 (\d+) 条$/.exec(label.trim())?.[1]));
}

test.describe('利用規約', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/terms/');
  });

  test('ページ名を含むタイトルと見出し、正規 URL を出す', async ({ page }) => {
    await expect(page).toHaveTitle(/^利用規約 \| Yoyakuto/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('利用規約');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_ORIGIN}/terms/`);
  });

  test('条の番号は第 1 条から順に、抜けも重複もなく並ぶ', async ({ page }) => {
    const numbers = await articleNumbers(page);
    expect(numbers.length).toBeGreaterThan(NONE);
    expect(numbers).toEqual(numbers.map((_, index) => index + FIRST_ARTICLE_NUMBER));
  });

  test('当社は予約の当事者にならず、料金は金額を出さない', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main).toContainText('当社は、この契約の当事者になりません');
    await expect(main).not.toContainText('円');
  });

  test('個人情報の扱いはプライバシーポリシーへ案内する', async ({ page }) => {
    await expect(page.getByRole('main').getByRole('link', { name: 'プライバシーポリシー' }).first()).toHaveAttribute('href', '/privacy/');
  });

  test('最小の画面幅でもページが横にはみ出さない', async ({ page }) => {
    await page.setViewportSize(NARROWEST_VIEWPORT);
    expect(await horizontalOverflow(page)).toBe(NO_OVERFLOW);
  });
});
