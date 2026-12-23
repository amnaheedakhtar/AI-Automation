import { defineConfig } from '@playwright/test';

/**
 * Used only by `playwright merge-reports` after the sequential CI batches.
 * Produces the same report files as a normal run, so tools/rca works unchanged.
 */
export default defineConfig({
  // Same testDir as playwright.config.ts, so report file paths match a normal run.
  testDir: './tests',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'reports/playwright-results.json' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
  ],
});
