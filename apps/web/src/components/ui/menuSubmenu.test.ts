import { expect, test } from 'vitest';
import { placeSubmenu, submenuCompact } from './menuSubmenu.ts';

test('子菜单定位：右侧空间足够时贴主菜单右侧，顶部跟随触发项', () => {
  expect(
    placeSubmenu({
      parentLeft: 100,
      anchorRight: 0,
      menuWidth: 236,
      subWidth: 208,
      viewportWidth: 1000,
      triggerTop: 100,
    }),
  ).toEqual({ left: 342, top: 94 });
});

test('子菜单定位：右侧放不下时翻到主菜单左侧，贴边时钳制在视口内', () => {
  expect(
    placeSubmenu({
      parentLeft: 350,
      anchorRight: 0,
      menuWidth: 236,
      subWidth: 208,
      viewportWidth: 600,
      triggerTop: 100,
    }),
  ).toEqual({ left: 136, top: 94 });
  expect(
    placeSubmenu({
      parentLeft: 50,
      anchorRight: 0,
      menuWidth: 236,
      subWidth: 208,
      viewportWidth: 400,
      triggerTop: 100,
    }),
  ).toEqual({ left: 8, top: 94 });
});

test('子菜单定位：触发项贴近顶部时钳制，主菜单坐标缺失时按触发按钮右缘回退', () => {
  expect(
    placeSubmenu({
      parentLeft: 300,
      anchorRight: 0,
      menuWidth: 208,
      subWidth: 168,
      viewportWidth: 1000,
      triggerTop: 5,
    }),
  ).toEqual({ left: 514, top: 8 });
  expect(
    placeSubmenu({
      parentLeft: null,
      anchorRight: 400,
      menuWidth: 208,
      subWidth: 168,
      viewportWidth: 1000,
      triggerTop: 100,
    }),
  ).toEqual({ left: 406, top: 94 });
});

test('子菜单窄屏阈值：宽度小于 560 时内联展开', () => {
  expect(submenuCompact(559)).toBe(true);
  expect(submenuCompact(560)).toBe(false);
  expect(submenuCompact(390)).toBe(true);
});
