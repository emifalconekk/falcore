import { expect, test } from '@playwright/test';
import { BUNDLE_GLOBAL, BUNDLE_NAME } from '@panel/scriptable';

test('the panel serves the drawings as a module Scriptable can import', async ({ request }) => {
  const code = await (await request.get(`/${BUNDLE_NAME}`)).text();
  expect(code).toContain(BUNDLE_GLOBAL);
  const module: { exports: { run?: unknown } } = { exports: {} };
  new Function('module', code)(module);
  expect(typeof module.exports.run).toBe('function');
});
