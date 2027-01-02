import { expect, test, type Locator, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { PWA_INSTALL_GUIDE } from '../apps/web/src/design/pwaCopy.ts';
import { installMacDesktopMock, waitReady } from './helpers.ts';

const SHOT_DIR = '.screenshots/m199';
const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const WECHAT_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003137) NetType/WIFI Language/zh_CN';
const MAC_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

/** 手机视口没有桌面输入台：等本地库就绪且启动占位移除即算可用 */
async function waitMobileStore(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => document.documentElement.dataset.noteStore !== undefined && document.getElementById('boot') === null,
    undefined,
    { timeout: 20_000 },
  );
}

async function openGeneral(page: Page): Promise<Locator> {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: COPY.settingsTitle });
  await expect(dialog).toBeVisible();
  const pane = dialog.locator('#settings-pane');
  await expect(pane.getByRole('heading', { name: COPY.settingsSecGeneral, level: 1 })).toBeVisible();
  return pane;
}

test.describe('PWA 安装引导与离线轻提示（M199-01）', () => {
  test.describe('iPhone Safari：添加到主屏手动引导', () => {
    test.use({
      userAgent: IPHONE_SAFARI_UA,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });

    test('设置 › 通用给出三步引导、不出现安装按钮', async ({ page }) => {
      await waitMobileStore(page);
      const pane = await openGeneral(page);
      const group = pane.locator('.settings-group').filter({ hasText: COPY.pwaInstallGroup });
      await expect(group.getByRole('heading', { name: COPY.pwaInstallGroup })).toBeVisible();
      await expect(group.getByText(COPY.pwaInstallDesc)).toBeVisible();
      const steps = group.getByRole('list', { name: PWA_INSTALL_GUIDE.stepsLabel }).getByRole('listitem');
      await expect(steps).toHaveText([...PWA_INSTALL_GUIDE.ios]);
      await expect(group.getByText(COPY.pwaInstallHint)).toBeVisible();
      await expect(pane.getByRole('button', { name: COPY.pwaInstallButton })).toHaveCount(0);
      await group.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOT_DIR}/general-ios-light.png` });
    });
  });

  test.describe('微信内置浏览器：先引导换到系统浏览器', () => {
    test.use({ userAgent: WECHAT_IOS_UA, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('设置 › 通用只给换浏览器说明，不列三步、不出现安装按钮', async ({ page }) => {
      await waitMobileStore(page);
      const pane = await openGeneral(page);
      await expect(pane.getByText(COPY.pwaInstallInAppDesc)).toBeVisible();
      await expect(pane.getByRole('list', { name: PWA_INSTALL_GUIDE.stepsLabel })).toHaveCount(0);
      await expect(pane.getByRole('button', { name: COPY.pwaInstallButton })).toHaveCount(0);
    });
  });

  test.describe('macOS Safari：添加到程序坞引导', () => {
    test.use({ userAgent: MAC_SAFARI_UA });

    test('设置 › 通用给出「添加到程序坞」步骤', async ({ page }) => {
      await waitReady(page);
      const pane = await openGeneral(page);
      const steps = pane.getByRole('list', { name: PWA_INSTALL_GUIDE.stepsLabel }).getByRole('listitem');
      await expect(steps).toHaveText([...PWA_INSTALL_GUIDE.safari]);
      await expect(pane.getByRole('button', { name: COPY.pwaInstallButton })).toHaveCount(0);
    });
  });

  test('已从主屏独立窗口打开（navigator.standalone）不再显示安装分组', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true });
    });
    await waitReady(page);
    const pane = await openGeneral(page);
    await expect(pane.getByRole('heading', { name: COPY.pwaInstallGroup })).toHaveCount(0);
  });

  test('桌面 Chromium 无安装事件不显示安装分组，收到 beforeinstallprompt 后出现并触发安装', async ({ page }) => {
    await waitReady(page);
    const pane = await openGeneral(page);
    await expect(pane.getByRole('heading', { name: COPY.pwaInstallGroup })).toHaveCount(0);
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt') as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
      };
      event.prompt = () => {
        (window as unknown as { __pwaPrompted?: boolean }).__pwaPrompted = true;
        return Promise.resolve();
      };
      event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
      window.dispatchEvent(event);
    });
    await expect(pane.getByRole('heading', { name: COPY.pwaInstallGroup })).toBeVisible();
    await pane.getByRole('button', { name: COPY.pwaInstallButton }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __pwaPrompted?: boolean }).__pwaPrompted ?? false))
      .toBe(true);
    // 安装确认已弹出后，本次安装事件即被消费，按钮与分组收起
    await expect(pane.getByRole('heading', { name: COPY.pwaInstallGroup })).toHaveCount(0);
  });

  test('网页版未登录同步：断网出现轻提示，恢复联网后收起', async ({ page }) => {
    await waitReady(page);
    const notice = page.getByText(COPY.offlineNotice);
    await expect(notice).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(notice).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/offline-web-light.png` });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(notice).toHaveCount(0);
  });

  test('macOS 桌面客户端断网不出现网页版离线轻提示', async ({ page }) => {
    await installMacDesktopMock(page);
    await page.goto('/');
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'desktop', undefined, {
      timeout: 20_000,
    });
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    await expect(page.getByText(COPY.offlineNotice)).toHaveCount(0);
  });
});
