import { test, expect } from '@playwright/test';
import { medians, write } from './helpers';

const shot = (page: import('@playwright/test').Page, name: string) => page.screenshot({ path: `/shots/${name}.png`, fullPage: false });

for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['tablet', { width: 1024, height: 768 }], ['desktop', { width: 1366, height: 900 }]] as const) {
    test(`explore ${label}`, async ({ page }) => {
        test.setTimeout(120000);
        const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        await page.setViewportSize(viewport);
        await page.goto('./');
        await expect(page.getByRole('button', { name: 'Start today’s practice' })).toBeVisible();
        await shot(page, `${label}-01-today`);
        await page.getByRole('button', { name: 'Start today’s practice' }).click();
        // basic strokes
        let n = 0;
        while (await page.getByText(/Foundation ·/).isVisible() && n < 10) {
            if (n === 0) {
                await page.waitForTimeout(500);
                await shot(page, `${label}-02-stroke`);
                const box = page.locator('.hz').nth(2);
                await write(page, box, (await medians(page, '一')).slice(0, 1));
                await page.waitForTimeout(400);
                await shot(page, `${label}-03-stroke-done`);
            }
            await page.getByRole('button', { name: /Continue|Skip practice/ }).click();
            n++;
        }
        await expect(page.getByRole('button', { name: 'Show the strokes' })).toBeVisible();
        await shot(page, `${label}-04-intro`);
        const char = (await page.locator('.intro-grid h1').textContent())!.trim();
        await page.getByRole('button', { name: 'Show the strokes' }).click();
        await page.waitForTimeout(800);
        await shot(page, `${label}-05-demo`);
        await page.getByRole('button', { name: /Now trace it|Got it/ }).click();
        await page.waitForTimeout(500);
        await shot(page, `${label}-06-guided`);
        const m = await medians(page, char);
        // wrong direction first
        await write(page, page.locator('.hz').first(), m.slice(0, 1), { reverse: true });
        await page.waitForTimeout(300);
        await shot(page, `${label}-07-mistake`);
        console.log('MISTAKE MESSAGE', await page.locator('.hz-message').textContent());
        await write(page, page.locator('.hz').first(), m);
        await page.waitForTimeout(600);
        await shot(page, `${label}-08-guided-done`);
        for (let i = 0; i < 6; i++) {
            const eyebrow = await page.locator('.step-card .eyebrow').first().textContent();
            console.log('STEP', i, eyebrow);
            if (!/Writing/.test(eyebrow || '')) break;
            if (await page.getByRole('button', { name: 'Continue' }).isVisible()) { await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(400); continue; }
            await shot(page, `${label}-09-${i}-write`);
            await write(page, page.locator('.hz').last(), m);
            await page.waitForTimeout(500);
            await shot(page, `${label}-10-${i}-written`);
            await page.getByRole('button', { name: 'Continue' }).click();
            await page.waitForTimeout(400);
        }
        await shot(page, `${label}-11-after`);
        console.log('ERRORS', errors);
    });
}
