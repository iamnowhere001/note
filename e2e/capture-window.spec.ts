import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lV3oWQAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('快捷记录小窗', () => {
  test('输入 # 触发共享标签补全，选择创建项后回填并收起', async ({ page }) => {
    await page.goto('/?window=capture');
    const input = page.getByRole('textbox', { name: COPY.captureInput });
    await expect(input).toBeVisible();
    await input.fill('#读书');

    const listbox = page.getByRole('listbox', { name: COPY.composerTagCompletion });
    await expect(listbox).toBeVisible();
    const option = listbox.getByRole('option').first();
    await expect(option).toContainText(`${COPY.composerCreateTag} #读书`);
    await option.dispatchEvent('mousedown');

    await expect(listbox).toHaveCount(0);
    await expect(input).toHaveValue('#读书 ');
  });

  test('拖入图片展示缩略图与共享移除按钮，点击移除', async ({ page }) => {
    await page.goto('/?window=capture');
    const shell = page.locator('.capture-shell');
    await expect(shell).toBeVisible();
    await shell.evaluate((el, base64) => {
      const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'one.png', { type: 'image/png' }));
      el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, PNG_1PX.toString('base64'));

    await expect(shell.locator('img')).toHaveCount(1);
    const remove = page.getByRole('button', { name: COPY.captureRemoveImage });
    await expect(remove).toHaveClass(/composer-image-remove/);
    await remove.click();
    await expect(shell.locator('img')).toHaveCount(0);
  });
});
