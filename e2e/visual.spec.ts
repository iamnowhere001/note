import { expect, test, type Browser, type Page } from '@playwright/test';
import { sendNote, waitReady } from './helpers.ts';

/** 固定「今天」：快照里的日期徽标、12 周记录节律、今日一问与月份刻度不随运行日期漂移（M191-01） */
const FIXED_NOW = new Date(2027, 0, 5, 10, 0, 0);
/** 三条种子笔记各相差 1 分钟：顺序靠创建时间，不靠同毫秒时间戳的并列排序 */
const SEED_NOTE_TIMES = [
  new Date(2027, 0, 5, 9, 57, 0),
  new Date(2027, 0, 5, 9, 58, 0),
  new Date(2027, 0, 5, 9, 59, 0),
];
const SEED_TEXTS = [
  '#读书 今天读完了《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。',
  '#产品 想法：本地优先意味着点发送就落库，不等网络。',
  '#生活 周末去东湖骑车，风很好，顺手记一条。',
];

async function seed(page: Page) {
  await waitReady(page);
  for (let i = 0; i < SEED_TEXTS.length; i += 1) {
    await page.clock.setFixedTime(SEED_NOTE_TIMES[i]);
    await sendNote(page, SEED_TEXTS[i]);
  }
  await page.clock.setFixedTime(FIXED_NOW);
  await page.waitForTimeout(300);
}

async function settle(page: Page) {
  // 固定「当前时间」相关的相对文案抖动：隐藏时间戳由测试快照容忍
  await page.addStyleTag({ content: '*, *::before, *::after { caret-color: transparent !important; }' });
  await page.waitForTimeout(150);
}

async function openProfile(
  browser: Browser,
  profile: { viewport: { width: number; height: number }; colorScheme: 'light' | 'dark' },
) {
  const ctx = await browser.newContext({ viewport: profile.viewport, colorScheme: profile.colorScheme });
  await ctx.addInitScript((theme) => {
    try {
      localStorage.setItem('note.theme', theme);
    } catch {
      /* ignore */
    }
  }, profile.colorScheme);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(SEED_NOTE_TIMES[0]);
  await seed(page);
  return { ctx, page };
}

test.describe('视觉快照（首页 / 设置）', () => {
  test('桌面浅色', async ({ browser }) => {
    const { ctx, page } = await openProfile(browser, { viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    await settle(page);
    await expect(page).toHaveScreenshot('home-desktop-light.png');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await settle(page);
    await expect(page).toHaveScreenshot('settings-desktop-light.png');
    await ctx.close();
  });

  test('桌面深色', async ({ browser }) => {
    const { ctx, page } = await openProfile(browser, { viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
    await settle(page);
    await expect(page).toHaveScreenshot('home-desktop-dark.png');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '同步');
      (btn as HTMLButtonElement | undefined)?.click();
    });
    await settle(page);
    await expect(page).toHaveScreenshot('sync-settings-desktop-dark.png');
    await ctx.close();
  });

  test('移动浅色', async ({ browser }) => {
    const { ctx, page } = await openProfile(browser, { viewport: { width: 390, height: 844 }, colorScheme: 'light' });
    await settle(page);
    await expect(page).toHaveScreenshot('home-mobile-light.png', { maxDiffPixelRatio: 0.03 });
    await ctx.close();
  });
});
