import { expect, type Page, test } from '@playwright/test';
import { DOCUMENT_PROJECT_ID, DOCUMENT_PUBLIC_KEY, DOCUMENT_WIDGET_URL, PRIVACY_DOCUMENT_ID, TERMS_DOCUMENT_ID } from '../src/consts';

const SITE_ORIGIN = 'https://yoyakuto.com';
const CONTACT_EMAIL = 'support@yoyakuto.com';
const STUB_BODY_TEXT = '配信元から届いた本文';
const CONTACT_NOTE = `本文が表示されないときは、${CONTACT_EMAIL} へご連絡いただければ、本文をメールでお送りします。`;
const NO_OVERFLOW = 0;
// 対応する最小の画面幅。第 1 世代の iPhone SE などの 320px を想定する
const NARROWEST_VIEWPORT = { width: 320, height: 568 };

// 本物の widget は配信元の API を呼ぶ。テストを外部の稼働状況に左右させないため、呼び出しの引数を残すだけの代役に差し替える
const WIDGET_STUB = `
  window.embedCalls = [];
  window.Kiyakuto = {
    embed(options) {
      window.embedCalls.push({
        projectId: options.projectId,
        publicKey: options.publicKey,
        agreementId: options.agreementId,
        targetId: options.target.id,
      });
      options.target.append(${JSON.stringify(STUB_BODY_TEXT)});
    },
  };
`;

// 代役の widget は本物と中身が違い、integrity の照合で読み込みを拒まれるので、テストではページから integrity を外す
async function stubWidget(page: Page) {
  await page.route(/\/(terms|privacy)\/$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/ integrity="[^"]*"/, '');
    await route.fulfill({ response, body });
  });
  await page.route(DOCUMENT_WIDGET_URL, (route) => route.fulfill({ contentType: 'text/javascript', body: WIDGET_STUB }));
}

async function blockWidget(page: Page) {
  await page.route(DOCUMENT_WIDGET_URL, (route) => route.abort());
}

function embedCalls(page: Page) {
  return page.evaluate(() => (window as unknown as { embedCalls: unknown[] }).embedCalls);
}

function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const DOCUMENTS = [
  { title: '利用規約', path: '/terms/', documentId: TERMS_DOCUMENT_ID },
  { title: 'プライバシーポリシー', path: '/privacy/', documentId: PRIVACY_DOCUMENT_ID },
];

for (const { title, path, documentId } of DOCUMENTS) {
  test.describe(title, () => {
    test('ページ名を含むタイトルと見出し、正規 URL を出す', async ({ page }) => {
      await stubWidget(page);
      await page.goto(path);
      await expect(page).toHaveTitle(new RegExp(`^${title} \\| Yoyakuto`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_ORIGIN}${path}`);
    });

    test('配信元に登録したこの文書だけを、本文の枠に 1 回埋め込む', async ({ page }) => {
      await stubWidget(page);
      await page.goto(path);
      expect(await embedCalls(page)).toEqual([
        { projectId: DOCUMENT_PROJECT_ID, publicKey: DOCUMENT_PUBLIC_KEY, agreementId: documentId, targetId: 'document-body' },
      ]);
      await expect(page.getByRole('main')).toContainText(STUB_BODY_TEXT);
    });

    test('本文を読み込めたときも、表示されないときにメールで受け取れることを案内する', async ({ page }) => {
      await stubWidget(page);
      await page.goto(path);
      const main = page.getByRole('main');
      await expect(main).toContainText(CONTACT_NOTE);
      await expect(main.getByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute('href', `mailto:${CONTACT_EMAIL}`);
    });

    test('widget を読み込めないときも、メールで受け取れることを案内する', async ({ page }) => {
      await blockWidget(page);
      await page.goto(path);
      await expect(page.getByRole('main')).toContainText(CONTACT_NOTE);
    });

    test('widget は版を固定した URL から、改ざんを照合して読み込む', async ({ page }) => {
      await blockWidget(page);
      await page.goto(path);
      const script = page.locator(`script[src="${DOCUMENT_WIDGET_URL}"]`);
      expect(DOCUMENT_WIDGET_URL).toMatch(/\/v\d+\.\d+\.\d+\/widget\.js$/);
      await expect(script).toHaveAttribute('integrity', /^sha384-/);
      await expect(script).toHaveAttribute('crossorigin', 'anonymous');
    });

    test('widget の読み込みを待たずにフッターを表示し、読み込めたら本文を埋め込む', async ({ page }) => {
      await stubWidget(page);
      let releaseWidget = () => {};
      const widgetReleased = new Promise<void>((resolve) => {
        releaseWidget = resolve;
      });
      // 後から登録した route が先に呼ばれる。配信元が遅い状態を作るため、代役の widget を返すのを止めておく
      await page.route(DOCUMENT_WIDGET_URL, async (route) => {
        await widgetReleased;
        await route.fallback();
      });
      await page.goto(path, { waitUntil: 'commit' });
      await expect(page.getByRole('contentinfo')).toBeVisible();
      releaseWidget();
      await expect(page.getByRole('main')).toContainText(STUB_BODY_TEXT);
    });

    test('最小の画面幅でもページが横にはみ出さない', async ({ page }) => {
      await stubWidget(page);
      await page.setViewportSize(NARROWEST_VIEWPORT);
      await page.goto(path);
      expect(await horizontalOverflow(page)).toBe(NO_OVERFLOW);
    });
  });
}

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
