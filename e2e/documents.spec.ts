import { expect, type Page, test } from '@playwright/test';

const SITE_ORIGIN = 'https://yoyakuto.com';
const CONTACT_EMAIL = 'contact@yoyakuto.com';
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

  test('軽い過失のときに当社の責任をすべて免除する書き方をしない', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main).not.toContainText('重大な過失がある場合を除き');
    await expect(main).not.toContainText('一切の責任を負いません');
    await expect(main).toContainText('通常生じる直接の損害に限って責任を負います');
  });

  test('個人情報の扱いはプライバシーポリシーへ案内する', async ({ page }) => {
    await expect(page.getByRole('main').getByRole('link', { name: 'プライバシーポリシー' }).first()).toHaveAttribute('href', '/privacy/');
  });

  test('最小の画面幅でもページが横にはみ出さない', async ({ page }) => {
    await page.setViewportSize(NARROWEST_VIEWPORT);
    expect(await horizontalOverflow(page)).toBe(NO_OVERFLOW);
  });
});

test.describe('プライバシーポリシー', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/privacy/');
  });

  test('ページ名を含むタイトルと見出し、正規 URL を出す', async ({ page }) => {
    await expect(page).toHaveTitle(/^プライバシーポリシー \| Yoyakuto/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('プライバシーポリシー');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_ORIGIN}/privacy/`);
  });

  test('見出しの番号は 1 から順に、抜けも重複もなく並ぶ', async ({ page }) => {
    const labels = await page.locator('main h2 .number').allTextContents();
    const numbers = labels.map((label) => Number(label.trim()));
    expect(numbers.length).toBeGreaterThan(NONE);
    expect(numbers).toEqual(numbers.map((_, index) => index + FIRST_ARTICLE_NUMBER));
  });

  test('Google から受け取った情報の扱いが Google のポリシーに従うことを明記する', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main).toContainText('Limited Use');
    await expect(main.getByRole('link', { name: 'Google API サービスのユーザーデータに関するポリシー' })).toHaveAttribute(
      'href',
      'https://developers.google.com/terms/api-services-user-data-policy',
    );
  });

  test('問い合わせ窓口のメールアドレスを出す', async ({ page }) => {
    await expect(page.getByRole('main').getByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute('href', `mailto:${CONTACT_EMAIL}`);
  });

  test('住所と電話番号は載せず、問い合わせに応じて知らせることを伝える', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main).not.toContainText('〒');
    await expect(main).not.toContainText(/\d{2,4}-\d{2,4}-\d{4}/);
    await expect(main).toContainText('メールでお問い合わせをいただければ、遅滞なくお知らせします');
  });

  test('個人情報を取り扱う外国の事業者は、国の名前を挙げて伝える', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main).toContainText('米国の事業者');
    await expect(main).not.toContainText('をはじめとする外国');
  });

  test('最小の画面幅でもページが横にはみ出さない', async ({ page }) => {
    await page.setViewportSize(NARROWEST_VIEWPORT);
    expect(await horizontalOverflow(page)).toBe(NO_OVERFLOW);
  });
});

test.describe('規約ページへの導線', () => {
  test('フッターの利用規約とプライバシーポリシーは LP 内のページへ遷移する', async ({ page }) => {
    await page.goto('/');
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('link', { name: '利用規約' })).toHaveAttribute('href', '/terms/');
    await expect(footer.getByRole('link', { name: 'プライバシーポリシー' })).toHaveAttribute('href', '/privacy/');
  });

  test('sitemap に利用規約とプライバシーポリシーの URL を載せる', async ({ request }) => {
    const body = await (await request.get('/sitemap.xml')).text();
    expect(body).toContain(`<loc>${SITE_ORIGIN}/terms/</loc>`);
    expect(body).toContain(`<loc>${SITE_ORIGIN}/privacy/</loc>`);
  });
});
