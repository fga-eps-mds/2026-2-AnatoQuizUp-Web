import { defineConfig, devices } from '@playwright/test';

const emCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './test/tests-e2e',
  fullyParallel: false, // Em ambientes com microsserviços e banco compartilhado, rodar em série evita que um teste limpe o banco do outro
  retries: 0,
  workers: 1, // Mantido em 1 para garantir estabilidade nos estados do banco/seed locais
  // No CI o relatório HTML vira artefato do workflow, e a lista aparece no log do job.
  reporter: emCI ? [['list'], ['html', { open: 'never' }]] : 'html',

  use: {
    // URL base que o Playwright usará para resolver caminhos relativos (ex: page.goto('/'))
    baseURL: 'http://localhost:15173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  // No CI o Playwright sobe o Vite sozinho, para os testes @mock (BFF mockado com
  // page.route). Localmente o Web continua vindo do `npm run dev` ou do Docker E2E.
  webServer: emCI
    ? {
        command: 'npm run dev -- --port 15173 --strictPort',
        url: 'http://localhost:15173',
        reuseExistingServer: false,
        timeout: 120_000,
      }
    : undefined,

  /* Configura os navegadores para testes */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
