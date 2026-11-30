import { test, expect } from '@playwright/test';

//Küçük oynatıcı: video sağ alta küçülür, sayfalar gezilirken aynı öğe oynamaya devam eder
test('küçük oynatıcı sayfa değişince sürer, büyüyünce kaldığı yerden devam eder, kapatılabilir', async ({ page }) => {
  await page.goto('/');
  await page.locator('.video-card .thumbnail-container').first().click();
  await expect(page.locator('.watch-player video')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => { window.__video = document.querySelector('.watch-player video'); });

  await page.keyboard.press('i');
  await expect(page).toHaveURL(/\/$/);
  const mini = page.getByRole('region', { name: 'Küçük oynatıcı' });
  await expect(mini.locator('video')).toBeVisible();

  //Başka sayfaya geçince video öğesi aynı: yeniden kurulmadı
  await page.locator('a[href="/trending"]').first().click();
  await expect(page).toHaveURL(/trending/);
  expect(await page.evaluate(() => window.__video === document.querySelector('.mini-player video'))).toBe(true);

  await mini.getByRole('button', { name: /Büyüt/ }).click();
  await expect(page).toHaveURL(/\/watch\//);
  await expect(page.locator('.watch-player video')).toBeVisible();
  expect(await page.evaluate(() => window.__video === document.querySelector('.watch-player video'))).toBe(true);
  await expect(mini).toBeHidden();

  await page.keyboard.press('i');
  await mini.getByRole('button', { name: 'Küçük oynatıcıyı kapat' }).click();
  await expect(mini).toBeHidden();
  await expect(page.locator('video.vp-media')).toHaveCount(0);
});
