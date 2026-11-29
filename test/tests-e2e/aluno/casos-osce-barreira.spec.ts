import { testAluno as test, expect } from '../../../playwright/login.fixtures';

// E2E da US26 (Doc#197/#340): barreira de acesso ao cadastro de casos OSCE
// (recurso do professor) para o papel ALUNO, na tela e na API.

const AUTENTICACAO_ENDPOINT = 'http://localhost:14000/api/v1/autenticacao/login';
const CASOS_OSCE_ENDPOINT = 'http://localhost:14000/api/v1/casos-osce';

test.describe('Casos OSCE — barreira de acesso (aluno)', () => {
  test('aluno não vê "Casos OSCE" no menu', async ({ page }) => {
    await page.goto('/aluno/home');
    await expect(page.getByRole('button', { name: 'Simulação OSCE' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Casos OSCE' })).toHaveCount(0);
  });

  test('aluno é redirecionado ao navegar direto para /professor/osce', async ({ page }) => {
    await page.goto('/professor/osce');
    await page.waitForURL('**/aluno/home');
    await expect(page.getByRole('heading', { name: 'Casos OSCE' })).toHaveCount(0);
  });

  test('API: aluno recebe 403 ao chamar /casos-osce diretamente', async ({ page }) => {
    // Login direto via API (nao reaproveita o token cacheado do fixture):
    // evita depender do momento de refresh do token da sessao de UI.
    const login = await page.request.post(AUTENTICACAO_ENDPOINT, {
      data: { email: 'joao@seed.com', senha: '123456' },
    });
    const { dados } = await login.json();

    const response = await page.request.get(CASOS_OSCE_ENDPOINT, {
      headers: { Authorization: `Bearer ${dados.accessToken}` },
    });

    expect(response.status()).toBe(403);
  });
});
