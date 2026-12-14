import { defineConfig } from '@playwright/test';
export default defineConfig({
    testDir: './tests/browser',
    timeout: 30000,
    fullyParallel: false,
    workers: 1,
    use: { baseURL: 'http://127.0.0.1:4173/hsk-3.0-writing-trainer/', headless: true, trace: 'retain-on-failure' },
    webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173/hsk-3.0-writing-trainer/', reuseExistingServer: !process.env.CI },
});
