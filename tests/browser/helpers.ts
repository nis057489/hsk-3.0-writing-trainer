import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/** Median lines of a character's strokes, read from the stroke data the app downloaded. */
export async function medians(page: Page, char: string): Promise<number[][][]> {
    const found = await page.evaluate(async ch => {
        const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => /strokes-\d/.test(n));
        for (const url of urls) {
            const data = await (await fetch(url)).json();
            if (data[ch]) return data[ch].medians as number[][][];
        }
        return null;
    }, char);
    if (!found) throw new Error(`no stroke data loaded for ${char}`);
    return found;
}

/** Draws strokes with the mouse inside a writing box, mapping character coordinates to the screen. */
export async function write(page: Page, box: Locator, strokes: number[][][], { reverse = false } = {}) {
    await expect(box).toHaveAttribute('data-ready', 'true');
    await box.scrollIntoViewIfNeeded();
    const screen = await box.locator('.hz-target svg > g').first().evaluate((g, list) => {
        const m = (g as SVGGElement).getScreenCTM()!;
        return list.map(s => s.map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; }));
    }, strokes);
    for (const line of screen) {
        const pts = reverse ? [...line].reverse() : line;
        await page.mouse.move(pts[0][0], pts[0][1]);
        await page.mouse.down();
        for (let i = 1; i < pts.length; i++) await page.mouse.move(pts[i][0], pts[i][1], { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(150);
    }
}
