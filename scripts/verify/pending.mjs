#!/usr/bin/env node
/** 尚未落地的守卫占位：明确说明边界，不伪装成通过的真实测试。 */
const [name, reason] = process.argv.slice(2);
console.log(`PENDING ${name ?? 'check'}: ${reason ?? '尚未实现'}（M0 骨架不阻断，落地后替换为真实脚本）`);
