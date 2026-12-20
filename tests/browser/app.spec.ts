import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { medians, write } from './helpers';

const LEARN = 'hsk3.learn.v2';
const LEGACY = 'hsk3.study.v1';
const learner = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), LEARN);
function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    return errors;
}
async function noHorizontalScroll(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}

test('a beginner learns an unknown character in the app: taught, demonstrated, traced, copied, then written from memory', async ({ page }) => {
    test.setTimeout(90000);
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await expect(page.getByText('Learn to read and write Chinese characters, one at a time.')).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByRole('button', { name: 'Start today’s practice' }).click();
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0);

    // Basic strokes come first; the horizontal stroke can be practised in place.
    await expect(page.getByText('Foundation · basic stroke')).toBeVisible();
    await write(page, page.getByRole('img', { name: 'Practice the Horizontal stroke' }), await medians(page, '一'));
    await page.getByRole('button', { name: 'Continue' }).click();
    for (let i = 0; i < 12 && !(await page.getByRole('button', { name: 'Show the strokes' }).isVisible()); i++) {
        await page.getByRole('button', { name: /Continue|Skip practice/ }).click();
        await page.waitForTimeout(100);
    }

    // Stage 1: introduction (meaning, pronunciation, components, words) before any test.
    await expect(page.getByText(/New character · HSK 1/)).toBeVisible();
    const label = await page.locator('.intro-grid [role=img]').getAttribute('aria-label');
    const char = label!.replace('The character ', '');
    await expect(page.getByText('In words')).toBeVisible();
    await page.getByRole('button', { name: 'Show the strokes' }).click();
    // Stage 2: animation with step-through.
    await expect(page.getByRole('img', { name: `Stroke order animation for ${char}` })).toBeVisible();
    await page.getByRole('button', { name: 'Now trace it' }).click();

    // Stage 3: guided tracing. A backwards stroke is rejected with a specific correction.
    await expect(page.getByText('Writing · stage 3 of 6')).toBeVisible();
    const strokes = await medians(page, char);
    const box = page.locator('.hz').first();
    await write(page, box, strokes.slice(0, 1), { reverse: true });
    await expect(page.locator('.hz-message')).toContainText('wrong direction');
    await write(page, box, strokes);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    // Stages 4 and 5. Tracing and copying never count as handwriting mastery.
    for (const stage of ['stage 4 of 6', 'stage 5 of 6']) {
        await expect(page.getByText(`Writing · ${stage}`)).toBeVisible();
        await write(page, page.locator('.hz').last(), strokes);
        await page.getByRole('button', { name: 'Continue' }).click();
    }
    expect((await learner(page)).chars[char].skills.write).toBeUndefined();

    // Stage 6: from memory, prompted by pinyin, meaning and a context word.
    await expect(page.getByText('Writing · stage 6 of 6')).toBeVisible();
    await expect(page.getByText('Write it from memory')).toBeVisible();
    await write(page, page.locator('.hz').last(), strokes);
    await expect(page.getByText('Recalled correctly.')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    const state = await learner(page);
    expect(state.chars[char].skills.write.reps).toBe(1);
    expect(state.chars[char].taught).toBeGreaterThan(0);
    expect(state.foundations['stroke:heng']).toBeGreaterThan(0);

    // Leaving keeps progress, and the plan no longer starts with the welcome.
    await page.getByRole('button', { name: 'End session' }).click();
    await page.reload();
    await expect(page.getByText('Learn to read and write Chinese characters, one at a time.')).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('earlier study progress migrates once without touching the old record', async ({ page }) => {
    const errors = watchErrors(page);
    const now = Date.now(), day = 86400000;
    const v1 = { version: 1, plan: { level: 2, start: '2026-12-01', exam: '2027-06-01', minutes: 30, daysPerWeek: 6 }, activities: {}, reviews: {
        'char-recognize-1-65': { due: now + 3 * day, interval: 4, successes: 3, lastDay: '2026-12-14', firstDay: '2026-12-02', grade: 'good' },
        'char-write-1-28': { due: now - day, interval: 1, successes: 1, lastDay: '2026-12-16', firstDay: '2026-12-10', grade: 'hard' },
    } };
    await page.addInitScript(([key, value]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem(key, value); localStorage.setItem('seeded', '1'); } }, [LEGACY, JSON.stringify(v1)]);
    await page.goto('./');
    await expect(page.getByText(/Your earlier study progress \(2 reviewed items\) was carried over/)).toBeVisible();
    const state = await learner(page);
    expect(state.version).toBe(2);
    expect(state.settings.level).toBe(2);
    expect(state.chars['好'].skills.meaning.due).toBe(v1.reviews['char-recognize-1-65'].due);
    expect(state.chars['好'].skills.write.due).toBe(v1.reviews['char-write-1-28'].due);
    expect(await page.evaluate(key => localStorage.getItem(key), LEGACY)).toBe(JSON.stringify(v1));
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await page.reload();
    await expect(page.getByText(/was carried over/)).toHaveCount(0);
    // The due handwriting review is offered as part of today's practice.
    await page.getByRole('button', { name: 'Handwriting', exact: true }).click();
    await expect(page.getByRole('heading', { name: /1 character to write from memory/ })).toBeVisible();
    expect(errors).toEqual([]);
});

test('progress exports, merges a backup and keeps settings across reloads', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('./');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Theme').selectOption('dark');
    await page.getByLabel('Writing grid').selectOption('tian');
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export progress' }).click();
    const file = await (await download).path();
    const fs = await import('node:fs');
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(backup.version).toBe(2);
    expect(backup.settings.grid).toBe('tian');

    const now = Date.now();
    backup.chars['人'] = { seen: now, taught: now, skills: { meaning: { due: now + 86400000, s: 3, d: 5, reps: 2, lapses: 0, state: 2, step: 0, sd: 0, last: now } } };
    backup.chars['<img>'] = { seen: now, skills: {} };
    await page.getByLabel('Progress backup file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await expect(page.getByText(/Ready to merge 1 characters/)).toBeVisible();
    await page.getByRole('button', { name: 'Merge', exact: true }).click();
    const state = await learner(page);
    expect(state.chars['人'].skills.meaning.reps).toBe(2);
    expect(state.chars['<img>']).toBeUndefined();

    await page.getByLabel('Progress backup file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
    await expect(page.getByRole('status')).not.toContainText('Ready to merge');
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');
    expect((await learner(page)).settings.grid).toBe('tian');
    expect(errors).toEqual([]);
});

test('learn, handwriting and character pages work on phone, tablet and desktop', async ({ page }) => {
    test.setTimeout(60000);
    const errors = watchErrors(page);
    for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1366, height: 900 }]) {
        await page.setViewportSize(viewport);
        await page.goto('./');
        await page.getByRole('button', { name: 'Learn', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Your next characters' })).toBeVisible();
        await noHorizontalScroll(page);
        await page.locator('.foundation-group').nth(1).getByRole('button').first().click();
        await expect(page.getByText('Foundation · compound stroke')).toBeVisible();
        await page.getByRole('button', { name: '← All foundations' }).click();

        await page.getByRole('button', { name: 'Handwriting', exact: true }).click();
        await page.getByLabel('Character, pinyin or meaning').fill('hao');
        await page.getByRole('button', { name: /^好, hǎo/ }).click();
        await expect(page.getByRole('heading', { name: '好' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Parts and proportions' })).toBeVisible();
        await page.getByRole('button', { name: 'From memory' }).click();
        await write(page, page.locator('.practice .hz'), await medians(page, '好'));
        await expect(page.getByText(/No mistakes|correction/)).toBeVisible();
        // Free practice is not scored as handwriting.
        expect((await learner(page)).chars['好']?.skills?.write).toBeUndefined();
        await noHorizontalScroll(page);

        await page.getByRole('button', { name: 'Progress', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Syllabus coverage' })).toBeVisible();
        await noHorizontalScroll(page);
    }
    expect(errors).toEqual([]);
});

test('worksheet boxes can be written in, undone and cleared', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('./');
    await page.getByRole('button', { name: 'Handwriting', exact: true }).click();
    await page.getByLabel('Characters', { exact: true }).fill('好');
    await page.getByRole('button', { name: 'Make worksheet' }).click();
    const boxes = page.getByRole('img', { name: 'Writing box for 好' });
    await expect(boxes).toHaveCount(24);
    for (const i of [0, 7]) {
        const b = (await boxes.nth(i).boundingBox())!;
        expect(b.width).toBeGreaterThan(100);
        // Three separate strokes, each kept whole: Safari once swallowed the end of every second one.
        for (const x of [20, 50, 80]) {
            await page.mouse.move(b.x + x, b.y + 20);
            await page.mouse.down();
            await page.mouse.move(b.x + x, b.y + 90, { steps: 6 });
            await page.mouse.up();
        }
        const d = (await boxes.nth(i).locator('.ws-pen').getAttribute('d'))!;
        const lines = d.split('M').slice(1);
        expect(lines).toHaveLength(3);
        for (const line of lines) expect(Number(line.split(' ').at(-1))).toBeGreaterThan(90 / b.height * 1024 - 20);
    }
    const top = () => page.evaluate(() => window.scrollY);
    expect(await top()).toBe(0);
    // Once a stylus has written, a resting palm leaves no mark.
    const tap = (type: string, i: number) => boxes.nth(i).evaluate((el, pointerType) => {
        el.setPointerCapture = () => undefined;
        const r = el.getBoundingClientRect();
        for (const name of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 9, pointerType, clientX: r.left + 30, clientY: r.top + 30 }));
    }, type);
    await tap('touch', 8); await tap('pen', 9); await tap('touch', 10);
    await expect(boxes.nth(8).locator('.ws-pen')).toHaveCount(1);
    await expect(boxes.nth(9).locator('.ws-pen')).toHaveCount(1);
    await expect(boxes.nth(10).locator('.ws-pen')).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.ws-pen')).toHaveCount(3);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.locator('.ws-pen')).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('a memory test explains its empty box, and showing the character counts as not recalled', async ({ page }) => {
    const now = Date.now(), day = 86400000;
    const v1 = { version: 1, plan: { level: 2, start: '2026-12-01', exam: '2027-06-01', minutes: 30, daysPerWeek: 6 }, activities: {}, reviews: {
        'char-write-1-28': { due: now - day, interval: 1, successes: 1, lastDay: '2026-12-16', firstDay: '2026-12-10', grade: 'hard' },
    } };
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [LEGACY, JSON.stringify(v1)]);
    await page.goto('./');
    await page.getByRole('button', { name: 'Handwriting', exact: true }).click();
    await page.getByRole('button', { name: 'Start handwriting practice' }).click();
    await expect(page.getByText('The box starts empty on purpose.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'the character to write' })).toHaveText('?');
    await expect(page.locator('.step-card')).not.toContainText('□');
    await expect(page.locator('.step-card')).not.toContainText('好');
    await expect(page.locator('.hz')).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Show character' }).click();
    await expect(page.getByRole('button', { name: 'Show character' })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(600);
    await page.screenshot({ path: test.info().outputPath('memory.png') });
    await write(page, page.locator('.hz'), await medians(page, '好'));
    await expect(page.getByText('Not yet: you will see it again soon.')).toBeVisible();
});

test('the installed app works offline, including writing practice', async ({ page, context }) => {
    test.setTimeout(60000);
    await page.goto('./');
    await page.evaluate(async () => { await caches.open('another-app-cache'); });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).some(k => k.includes(':assets:'))), { timeout: 20000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20000 }).toBe(true);
    expect(await page.evaluate(() => caches.has('another-app-cache'))).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('Offline · your progress and downloaded characters still work')).toBeVisible();
    await page.getByRole('button', { name: 'Start today’s practice' }).click();
    await expect(page.getByRole('img', { name: 'Practice the Horizontal stroke' }).locator('.hz-target svg')).toBeAttached();
    await context.setOffline(false);
});
