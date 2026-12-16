import { expect, test } from '@playwright/test';

test('the viewport does not let the page zoom', async ({ page }) => {
  await page.goto('/');
  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).toContain('maximum-scale=1');
  expect(viewport).toContain('user-scalable=no');
});

test('the page neither bounces at its edges nor zooms with a pinch', async ({ page }) => {
  await page.goto('/');
  const styles = await page.evaluate(() => {
    const html = getComputedStyle(document.documentElement);
    return { htmlOverscroll: html.overscrollBehaviorY, bodyOverscroll: getComputedStyle(document.body).overscrollBehaviorY, touchAction: html.touchAction };
  });
  expect(styles).toEqual({ htmlOverscroll: 'none', bodyOverscroll: 'none', touchAction: 'pan-x pan-y' });
});

// iOS ignores user-scalable=no when accessibility zoom is on, so the code cancels the gestures too.
test('a two-finger move and a Safari pinch gesture are cancelled', async ({ page }) => {
  await page.goto('/');
  const cancelled = await page.evaluate(() => {
    const finger = (id: number) => new Touch({ identifier: id, target: document.body, clientX: 100 + id * 50, clientY: 300 });
    const pinch = new TouchEvent('touchmove', { touches: [finger(0), finger(1)], bubbles: true, cancelable: true });
    const swipe = new TouchEvent('touchmove', { touches: [finger(0)], bubbles: true, cancelable: true });
    const gesture = new Event('gesturestart', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(pinch);
    document.body.dispatchEvent(swipe);
    document.body.dispatchEvent(gesture);
    return { pinch: pinch.defaultPrevented, swipe: swipe.defaultPrevented, gesture: gesture.defaultPrevented };
  });
  expect(cancelled).toEqual({ pinch: true, swipe: false, gesture: true });
});
