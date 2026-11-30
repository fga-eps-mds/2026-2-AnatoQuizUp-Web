import { test as baseTest, expect, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

type LoginFixtureOptions = {
  storageName: string;
  email: string;
  pass: string;
  expectedUrl: string;
  expectedText: RegExp | string;
};

export async function login(
  page: Page,
  email: string,
  pass: string,
  expectedUrl: string,
  expectedText: RegExp | string,
) {
  await page.goto('/login');

  await page.getByRole('textbox', { name: 'Email' })
    .fill(email);

  await page.getByRole('textbox', { name: '••••••••••••' })
    .fill(pass);

  await page.getByRole('button', { name: 'Continuar' }).click();

  await page.waitForURL(expectedUrl);

  await expect(page.getByText(expectedText)).toBeVisible();
}

export function createLoginFixture(options: LoginFixtureOptions) {
  return baseTest.extend<object, { workerStorageState: string }>({
    storageState: ({ workerStorageState }, applyFixture) => applyFixture(workerStorageState),

    workerStorageState: [
      async ({ browser }, applyFixture) => {
        const id = baseTest.info().parallelIndex;

        const fileName = path.resolve(
          baseTest.info().project.outputDir,
          `.auth/${options.storageName}-${id}.json`,
        );

        if (fs.existsSync(fileName)) {
          await applyFixture(fileName);
          return;
        }

        const context = await browser.newContext({
          baseURL: 'http://localhost:15173',
          storageState: undefined,
        });

        const page = await context.newPage();

        await login(
            page, 
            options.email, 
            options.pass, 
            options.expectedUrl, 
            options.expectedText
        );

        await context.storageState({ path: fileName });

        await context.close();

        await applyFixture(fileName);
      },
      { scope: 'worker' },
    ],
  });
}

export const testProfessor = createLoginFixture({
  storageName: 'professor',
  email: 'professor@anatoquizup.com',
  pass: 'professor123',
  expectedUrl: '**/professor/home',
  expectedText: /Universidade de Brasília/i,
});

export const testAluno = createLoginFixture({
  storageName: 'aluno',
  email: 'joao@seed.com',
  pass: '123456',
  expectedUrl: '**/aluno/home',
  expectedText: /Universidade de Brasília/i,
});

// Alunos de teste dos E2E de loja e avatar (E2E.04). Criados pelos seeds
// `seed-e2e-loja-avatar.ts` do Usuario-Service e do Quiz-Service, com os mesmos ids.
const alunoLojaAvatar = (storageName: string, email: string) =>
  createLoginFixture({
    storageName,
    email,
    pass: '123456',
    expectedUrl: '**/aluno/home',
    expectedText: /Universidade de Brasília/i,
  });

// 5000 ATP e nenhum item de avatar: compra itens.
export const testAlunoComSaldo = alunoLojaAvatar('aluno-loja-saldo', 'loja.saldo@seed.com');

// 0 ATP: tenta comprar sem saldo.
export const testAlunoSemSaldo = alunoLojaAvatar('aluno-loja-sem-saldo', 'loja.semsaldo@seed.com');

// Possui trancas, chapeu-cowboy, luva-goleiro, bota-coturno e o fundo Azul Noturno
// equipado; o avatar salvo ja usa o cabelo trancas.
export const testAlunoComItens = alunoLojaAvatar('aluno-avatar-itens', 'avatar.itens@seed.com');

// Comprou o item legado "Coruja" (60 ATP), removido da loja com reembolso: saldo 100.
export const testAlunoComItemLegado = alunoLojaAvatar('aluno-loja-legado', 'loja.legado@seed.com');

// Aluno de teste do E2E de integracao das missoes, criado pelo seed E2E do
// Usuario-Service. Restaurado antes de cada execucao por `restaurarAlunoMissoes()`;
// nenhum outro teste usa este aluno.
export const testAlunoMissoes = createLoginFixture({
  storageName: 'aluno-missoes',
  email: 'missoes@seed.com',
  pass: '123456',
  expectedUrl: '**/aluno/home',
  expectedText: /Universidade de Brasília/i,
});

export { expect } from '@playwright/test';