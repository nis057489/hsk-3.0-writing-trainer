import { test, expect } from '@playwright/test';

async function ready(page: import('@playwright/test').Page) {
    await page.goto('./');
    await expect(page.getByRole('button', { name: /Start focused practice/ })).toBeVisible();
}
async function gradeOne(page: import('@playwright/test').Page) {
    await page.getByRole('button', { name: /Start focused practice/ }).click();
    await expect(page.getByRole('button', { name: /^Good/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Reveal & check' }).click();
    await page.getByRole('button', { name: /^Good/ }).click();
    await page.getByRole('button', { name: 'Back to plan' }).click();
}

test('study, theme, tone-insensitive search and backup restoration persist', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await ready(page);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Theme').selectOption('dark');
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');
    await gradeOne(page);
    await page.getByRole('searchbox').fill('NI HAO');
    await expect(page.locator('.study-table tbody')).toContainText('你好');
    await page.getByRole('searchbox').fill('');
    const exported = await page.evaluate(() => localStorage.getItem('hsk3.study.v1'));
    expect(exported).toBeTruthy();
    const backup = JSON.parse(exported!);
    backup.plan.level = 4;
    backup.reviews['syllabus-2'] = { due: Date.now() + 86400000, interval: 1, successes: 1, grade: 'good', firstDay: backup.plan.start, lastDay: backup.plan.start };
    await page.getByText('Restore or merge a study backup', { exact: true }).click();
    await page.getByLabel('Study backup file').setInputFiles({ name: 'study.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await expect(page.getByText(/Ready to merge 2 reviewed items/)).toBeVisible();
    await page.getByRole('button', { name: 'Merge progress', exact: true }).click();
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('hsk3.study.v1')!));
    expect(Object.keys(restored.reviews)).toHaveLength(2); expect(restored.plan.level).toBe(3);
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');
    expect(errors).toEqual([]);
});

test('partner links work between isolated browsers without changing personal progress', async ({ page, browser }) => {
    await ready(page); await gradeOne(page);
    await page.locator('.partner-panel > summary').click();
    await page.getByLabel('Nickname (optional)').fill('小明 🌱');
    await page.getByRole('button', { name: 'Create my check-in' }).click();
    const link = await page.getByLabel('Your check-in link').inputValue();
    expect(link).toContain('#checkin=');
    const other = await browser.newContext(); const partner = await other.newPage();
    const requests: string[] = []; partner.on('request', req => requests.push(req.url()));
    await partner.goto(link);
    await expect(partner.getByRole('heading', { name: 'A check-in from 小明 🌱' })).toBeVisible();
    await expect(partner.locator('.partner-incoming')).toContainText('1 / 1,905 introduced');
    const before = await partner.evaluate(() => localStorage.getItem('hsk3.study.v1'));
    await partner.getByRole('button', { name: 'Save partner check-in' }).click();
    expect(await partner.evaluate(() => localStorage.getItem('hsk3.study.v1'))).toBe(before);
    await expect(partner.getByRole('heading', { name: 'You & 小明 🌱' })).toBeVisible();
    expect(requests.every(url => !url.includes('checkin='))).toBeTruthy();
    await partner.reload();
    await partner.locator('.partner-panel > summary').click();
    await expect(partner.getByRole('heading', { name: 'You & 小明 🌱' })).toBeVisible();
    // A fresh link from the same local profile updates the existing partner.
    await gradeOne(page);
    await page.locator('.partner-panel > summary').click();
    await page.getByRole('button', { name: 'Create my check-in' }).click();
    const updated = await page.getByLabel('Your check-in link').inputValue();
    await partner.goto(updated);
    await partner.getByRole('button', { name: 'Save partner check-in' }).click();
    const saved = await partner.evaluate(() => JSON.parse(localStorage.getItem('hsk3.partner.snapshots')!));
    expect(saved).toHaveLength(1); expect(saved[0].introduced).toBe(2);
    await partner.goto(link);
    await expect(partner.getByRole('button', { name: 'Save partner check-in' })).toBeDisabled();
    await other.close();
});

test('invalid partner links fail safely; mobile sharing and layout remain usable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./#checkin=not-valid');
    await expect(page.getByRole('alert')).toContainText('could not be read');
    await page.getByRole('button', { name: 'Dismiss invalid link' }).click();
    await page.getByRole('button', { name: 'Create my check-in' }).click();
    await expect(page.getByLabel('Your check-in link')).toBeVisible();
    expect(await page.locator('.app').evaluate(e => e.scrollWidth > e.clientWidth)).toBe(false);
    await page.screenshot({ path: 'test-results/mobile-partner.png', fullPage: true });
});

test('offline installs include both lazy workspaces and preserve unrelated caches', async ({ page, context }) => {
    await page.goto('./');
    await page.evaluate(async () => { await caches.open('another-app-cache'); });
    await expect(page.getByText('Ready for offline study', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => caches.has('another-app-cache'))).toBe(true);
    await context.setOffline(true); await page.reload();
    await expect(page.getByRole('button', { name: /Start focused practice/ })).toBeVisible();
    await gradeOne(page);
    await page.getByRole('button', { name: 'Free practice', exact: true }).click();
    await expect(page.locator('.practice-container')).toBeVisible();
    await page.getByRole('button', { name: /Practice settings/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Close settings' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('button', { name: /Practice settings/ })).toBeFocused();
});

test('sentence whitespace transitions and multi-pointer handwriting do not crash or corrupt strokes', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await ready(page);
    await page.getByRole('button', { name: 'Free practice', exact: true }).click();
    await page.getByRole('button', { name: 'Sentence', exact: true }).click();
    const field = page.locator('.free-practice input').first();
    await field.fill(' '); await field.fill('你好');
    const canvas = page.getByRole('img', { name: 'Chinese handwriting pad' }).first();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + 12, box.y + 12); await page.mouse.down();
    await canvas.dispatchEvent('pointerdown', { pointerId: 99, pointerType: 'touch', clientX: box.x + 60, clientY: box.y + 60 });
    await canvas.dispatchEvent('pointermove', { pointerId: 99, pointerType: 'touch', clientX: box.x + 70, clientY: box.y + 70 });
    await page.mouse.move(box.x + 35, box.y + 35); await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Undo', exact: true }).first()).toBeEnabled();
    const strayInk = await canvas.evaluate((element, point) => {
        const c = element as HTMLCanvasElement, scale = c.width / c.getBoundingClientRect().width;
        return c.getContext('2d')!.getImageData(point * scale, point * scale, 1, 1).data[3];
    }, 70);
    expect(strayInk).toBe(0);
    await field.fill(' '); await field.fill('中');
    await expect(page.getByRole('img', { name: 'Chinese handwriting pad' })).toHaveCount(1);
    expect(errors).toEqual([]);
});

test('syllabus search shows learner meanings and distinguishes polyphonic words', async ({ page }) => {
    await ready(page);
    const search = page.getByRole('searchbox');
    const table = page.locator('.study-table tbody');
    for (const [word, expected] of [['大学', 'university'], ['鸟', 'bird'], ['家', 'home; family'], ['药', 'medicine']]) {
        await search.fill(word);
        const row = table.getByRole('row').filter({ has: page.getByText(word, { exact: true }) });
        await expect(row).toContainText(expected);
    }
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await page.getByLabel('Target level').selectOption('4');
    await page.getByRole('button', { name: 'Save plan', exact: true }).click();
    await search.fill('干');
    const rows = table.getByRole('row').filter({ has: page.getByText('干', { exact: true }) });
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: 'gān' })).toContainText('dry');
    await expect(rows.filter({ hasText: 'gàn' })).toContainText('to do; to work');
    await search.fill('学生');
    await expect(table).toContainText('student');
});

test('modern collections support contextual recall, persistent reviews and HSK isolation', async ({ page, context }) => {
    await ready(page);
    const before = await page.evaluate(() => ({ study: localStorage.getItem('hsk3.study.v1'), partners: localStorage.getItem('hsk3.partner.snapshots') }));
    await page.getByRole('button', { name: 'Modern Chinese', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Chinese for what/ })).toBeVisible();
    await page.getByRole('button', { name: 'AI 16 words', exact: true }).click();
    await expect(page.locator('.modern-word')).toHaveCount(16);
    await page.getByRole('searchbox').fill('TI SHI CI');
    await expect(page.locator('.modern-word')).toHaveCount(1);
    await expect(page.locator('.modern-word')).toContainText('提示词');
    await page.getByText('Example & usage', { exact: true }).click();
    await expect(page.locator('.modern-word')).toContainText('请把提示词写得更具体一点');
    await page.getByRole('button', { name: /Practice this selection/ }).click();
    const session = page.getByRole('region', { name: 'Modern Chinese session' });
    await expect(session.getByRole('button', { name: /^Good/ })).toHaveCount(0);
    await expect(session).not.toContainText('Please make the prompt');
    await session.getByRole('button', { name: 'Reveal & check' }).click();
    await expect(session).toContainText('Please make the prompt a little more specific.');
    await session.getByRole('button', { name: /^Good/ }).click();
    await expect(session.getByRole('heading', { name: '1 / 1 recalled without help' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hsk3.modern.v1')!));
    expect(saved.reviews['modern-prompt'].grade).toBe('good');
    expect(await page.evaluate(() => ({ study: localStorage.getItem('hsk3.study.v1'), partners: localStorage.getItem('hsk3.partner.snapshots') }))).toEqual(before);
    // The focused session hides app chrome until it is closed.
    await session.getByRole('button', { name: 'Explore the collections' }).click();
    await expect(page.getByText('Ready for offline study', { exact: true })).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Modern Chinese', exact: true }).click();
    await expect(page.getByText(/^1 \/ \d+ introduced/)).toBeVisible();
    await page.getByRole('searchbox').fill('提示词');
    await expect(page.getByRole('button', { name: /Practice this selection/ })).toBeDisabled();
    await expect(page.locator('.modern-word')).toContainText('Learning');
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByRole('searchbox').fill('');
    expect(await page.locator('.app').evaluate(e => e.scrollWidth > e.clientWidth)).toBe(false);
    await page.screenshot({ path: 'test-results/mobile-modern.png', fullPage: true });
});

test('a passed level check places the rest of the level without counting it as retained', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await ready(page);
    await page.getByRole('button', { name: 'Test out of HSK 2 · 24 items' }).click();
    await expect(page.getByText('LEVEL CHECK · HSK 2')).toBeVisible();
    for (let i = 0; i < 24; i++) {
        await page.getByRole('button', { name: 'Reveal & check' }).click();
        await page.getByRole('button', { name: i === 0 ? /^Hard/ : /^Good/ }).click();
    }
    await expect(page.getByText('HSK 2 placed:')).toBeVisible();
    await expect(page.getByText(/The other 301 new items skip introduction/)).toBeVisible();
    await page.getByRole('button', { name: 'Continue today’s plan' }).click();
    await expect(page.getByText('301 placed, awaiting first review')).toBeVisible();
    await expect(page.getByRole('button', { name: /Test out of HSK 2/ })).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hsk3.study.v1')!));
    const reviews = Object.values(saved.reviews) as { placed?: boolean; due: number }[];
    expect(reviews.filter(r => r.placed)).toHaveLength(301);
    expect(reviews.filter(r => r.placed).every(r => r.due > Date.now())).toBe(true);
    await expect(page.locator('.study-level').nth(1)).toContainText('0 / 325 retained');
    expect(errors).toEqual([]);
});

test('a failed level check skips nothing', async ({ page }) => {
    await ready(page);
    await page.getByRole('button', { name: 'Test out of HSK 1 · 24 items' }).click();
    for (let i = 0; i < 24; i++) {
        await page.getByRole('button', { name: 'Reveal & check' }).click();
        await page.getByRole('button', { name: i < 3 ? /^Again/ : /^Good/ }).click();
    }
    await expect(page.getByText('HSK 1 not placed:')).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hsk3.study.v1')!));
    expect(Object.keys(saved.reviews)).toHaveLength(24);
    expect(Object.values(saved.reviews).some(r => (r as { placed?: boolean }).placed)).toBe(false);
});

test('app settings open from every workspace, keep older saved preferences and reach study pads', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('./');
    // A save from before the split, holding both global and Free practice fields.
    await page.evaluate(() => localStorage.setItem('prefs.state', JSON.stringify({ selectedLevels: ['new-2'], mode: 'flashcard', brushType: 'fountain', gridStyle: 'cross', leftHanded: true })));
    await page.reload();
    for (const workspace of ['Study plan', 'Free practice', 'Modern Chinese']) {
        await page.getByRole('button', { name: workspace, exact: true }).click();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await expect(page.getByRole('dialog')).toContainText('Handwriting');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).not.toBeVisible();
    }
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByLabel('Brush Style')).toHaveValue('fountain');
    await expect(page.getByLabel('Practice grid style')).toHaveValue('field');
    await expect(page.getByLabel('Swap writing area')).toBeChecked();
    await page.getByLabel('Practice grid style').selectOption('none');
    await page.getByRole('button', { name: 'Stroke Order Guide' }).click();
    await expect(page.getByRole('dialog')).toContainText('Top to Bottom');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Free practice', exact: true }).click();
    await expect(page.getByRole('button', { name: /Practice settings.*HSK 2/ })).toBeVisible();
    await page.getByRole('button', { name: /Practice settings/ }).click();
    await expect(page.getByRole('dialog')).not.toContainText('Brush Style');
    await page.getByRole('button', { name: 'HSK 3', exact: true }).click();
    await page.keyboard.press('Escape');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('prefs.state')!));
    expect(saved).toMatchObject({ selectedLevels: ['new-2', 'new-3'], brushType: 'fountain', gridStyle: 'none', leftHanded: true });
    expect(errors).toEqual([]);
});

test('focused sessions hide app chrome and grade from the keyboard', async ({ page }) => {
    await ready(page);
    await page.getByRole('button', { name: /Start focused practice/ }).click();
    await expect(page.locator('.workspace-nav')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: /^Good/ })).toBeVisible();
    await page.keyboard.press('3');
    await expect(page.getByRole('button', { name: 'Reveal & check' })).toBeFocused();
    await page.getByLabel('Your recall (optional)').fill('1');
    await expect(page.getByRole('button', { name: /^Good/ })).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hsk3.study.v1')!));
    expect(Object.values(saved.reviews).map(r => (r as { grade: string }).grade)).toEqual(['good']);
    await page.getByRole('button', { name: 'Back to plan' }).click();
    await expect(page.locator('.workspace-nav')).toBeVisible();
});
