import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectScreenshotScenarios } from './screenshot-changed-lib.mjs';

const ALL = [
  'home',
  'tag',
  'menu',
  'search',
  'settings',
  'smart',
  'network',
  'transfer',
  'storage',
  'changelog',
  'stats',
  'weekly',
  'review',
  'learn',
  'learn-map',
  'learn-lesson',
  'tool-page',
  'diji',
  'deep-growth',
  'random',
  'walk',
  'walk-summary',
  'walk-drift',
  'map',
  'map-detail',
  'trash',
  'trash-menu',
  'trash-clear',
  'tagsort',
  'related',
];

test('selectScreenshotScenarios：设置页改动 → settings 组场景', () => {
  const r = selectScreenshotScenarios({ changedPaths: ['apps/web/src/views/SettingsView.tsx'], allScenarios: ALL });
  assert.deepEqual(r.scenarios, ['settings', 'smart', 'network', 'transfer', 'storage', 'changelog']);
  assert.equal(r.broad, false);
  assert.deepEqual(r.unmapped, []);
  assert.match(r.reasons.settings.join(), /settings:/);
});

test('selectScreenshotScenarios：tokens / 基础样式 → broad + 代表页', () => {
  const r = selectScreenshotScenarios({ changedPaths: ['apps/web/src/styles/tokens.css'], allScenarios: ALL });
  assert.equal(r.broad, true);
  assert.deepEqual(r.scenarios, ['home', 'tag', 'menu', 'search', 'settings']);
});

test('selectScreenshotScenarios：首页样式只命中首页组，不误带设置页', () => {
  const r = selectScreenshotScenarios({ changedPaths: ['apps/web/src/styles/composer.css'], allScenarios: ALL });
  assert.deepEqual(r.scenarios, ['home', 'menu', 'search']);
  assert.ok(!r.scenarios.includes('settings'));
});

test('selectScreenshotScenarios：未映射 web 路径进 unmapped，文档与脚本路径忽略', () => {
  const r = selectScreenshotScenarios({
    changedPaths: ['apps/web/src/domain/docs/editor.ts', 'docs/README.md', 'scripts/screenshot.mjs', 'CHANGELOG.md'],
    allScenarios: ALL,
  });
  assert.deepEqual(r.scenarios, []);
  assert.deepEqual(r.unmapped, ['apps/web/src/domain/docs/editor.ts']);
});

test('selectScreenshotScenarios：多路径取并集并保持场景表顺序', () => {
  const r = selectScreenshotScenarios({
    changedPaths: ['apps/web/src/views/StatsView.tsx', 'apps/web/src/views/WeeklyView.tsx'],
    allScenarios: ALL,
  });
  assert.deepEqual(r.scenarios, ['stats', 'weekly']);
});
