import type { Page } from '@playwright/test';

import {
  expect,
  testAlunoComSaldo,
} from '../../../playwright/login.fixtures';
import { restaurarAlunosLojaAvatar } from '../../../playwright/lojaAvatar.e2e';

// Itens de avatar do catalogo atual (prisma/seed-catalogo.ts do Quiz-Service).
const ITENS_POR_FILTRO = {
  Cabelos: [
    'Cacheado Castanho', 'Cacheado Loiro', 'Curto Cacheado Loiro', 'Liso Castanho', 'Liso Ruivo',
    'Topete Loiro', 'Topete Ruivo', 'Curto Cacheado', 'Tranças', 'Curto Grisalho',
  ],
  Acessórios: [
    'Boné', 'Chapéu de Chef', 'Chapéu de Cowboy', 'Chapéu de Festa', 'Chapéu de Palha',
    'Óculos de Sol', 'Capacete', 'Chapéu de Mago', 'Máscara de Carnaval', 'Tiara',
  ],
  Luvas: [
    'Boxe Azul', 'Boxe Dourada', 'Boxe Preta', 'Boxe Roxa', 'Boxe Verde',
    'Lã Azul', 'Lã Rosa', 'Lã Verde', 'Jardinagem', 'Goleiro',
  ],
  Calçados: [
    'Cano Alto Amarelo', 'Cano Alto Azul', 'Cano Alto Preto', 'Cano Alto Verde', 'Esportivo Amarelo',
    'Esportivo Preto', 'Esportivo Verde', 'Esportivo Vermelho', 'Skate', 'Coturno',
  ],
} as const;

async function abrirLoja(page: Page) {
  await page.goto('/aluno/loja');
  await expect(page.getByRole('heading', { name: 'Loja Virtual' })).toBeVisible();
  await expect(page.getByText('Carregando a loja...')).toHaveCount(0);
}

const filtro = (page: Page, nome: string) =>
  page.getByRole('button', { name: new RegExp(`^${nome} \\d+$`) });

const nomesDosCards = (page: Page) => page.locator('article h3');

testAlunoComSaldo.describe('Loja: aluno com saldo', () => {
  testAlunoComSaldo.beforeEach(() => restaurarAlunosLojaAvatar());

  testAlunoComSaldo('Filtros mostram só os itens de avatar do tipo escolhido', async ({ page }) => {
    await abrirLoja(page);

    for (const [nomeFiltro, itens] of Object.entries(ITENS_POR_FILTRO)) {
      await filtro(page, nomeFiltro).click();
      await expect(filtro(page, nomeFiltro)).toHaveAttribute('aria-current', 'page');
      // A grade vem ordenada por preco; compara como conjunto para nao depender do desempate.
      await expect.poll(async () => (await nomesDosCards(page).allInnerTexts()).sort())
        .toEqual([...itens].sort());
    }

    await expect(filtro(page, 'Ícones')).toHaveCount(0);
    await expect(filtro(page, 'Avatares')).toHaveCount(0);
  });
});
