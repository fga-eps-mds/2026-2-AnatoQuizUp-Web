import type { Page } from '@playwright/test';

import {
  expect,
  testAlunoComItemLegado,
  testAlunoComSaldo,
  testAlunoSemSaldo,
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

type Filtro = keyof typeof ITENS_POR_FILTRO;

// Itens legados removidos na US39 (icones de perfil e avatares ilustrados do seed E2E).
const ITENS_LEGADOS = [
  'Coruja', 'Coração', 'AnatoQuiz Dourado', 'Explorador da Anatomia',
  'Modo Tédio', 'Mundo da Lua', 'Nerd de Plantão', 'O Estudioso',
];

// Um item de cada tipo de avatar, com o preco do catalogo.
const COMPRAS = [
  { filtro: 'Cabelos', nome: 'Liso Castanho', preco: 120 },
  { filtro: 'Acessórios', nome: 'Boné', preco: 150 },
  { filtro: 'Luvas', nome: 'Boxe Azul', preco: 120 },
  { filtro: 'Calçados', nome: 'Esportivo Vermelho', preco: 120 },
] as const satisfies readonly { filtro: Filtro; nome: string; preco: number }[];

const SALDO_INICIAL = 5000;

async function abrirLoja(page: Page) {
  await page.goto('/aluno/loja');
  await expect(page.getByRole('heading', { name: 'Loja Virtual' })).toBeVisible();
  await expect(page.getByText('Carregando a loja...')).toHaveCount(0);
}

const saldoDaLoja = (page: Page) =>
  page.getByText('Seu saldo', { exact: true }).locator('xpath=following-sibling::p[1]');

const filtro = (page: Page, nome: string) =>
  page.getByRole('button', { name: new RegExp(`^${nome} \\d+$`) });

const nomesDosCards = (page: Page) => page.locator('article h3');

const card = (page: Page, nome: string) =>
  page.locator('article').filter({ has: page.getByRole('heading', { name: nome, exact: true }) });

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

  testAlunoComSaldo('Comprar um item de cada tipo desconta o saldo e registra no inventário e no histórico', async ({ page }) => {
    await abrirLoja(page);
    await expect(saldoDaLoja(page)).toHaveText(`${SALDO_INICIAL} ATP`);

    let saldoEsperado = SALDO_INICIAL;

    for (const compra of COMPRAS) {
      await filtro(page, compra.filtro).click();
      await card(page, compra.nome).getByRole('button', { name: 'Comprar' }).click();

      const confirmacao = page.getByRole('dialog', { name: 'Você está comprando:' });
      await expect(confirmacao.getByText(`${saldoEsperado - compra.preco} ATP`)).toBeVisible();
      await confirmacao.getByRole('button', { name: 'Comprar' }).click();

      saldoEsperado -= compra.preco;
      const resultado = page.getByRole('alertdialog', { name: 'Compra concluída' });
      await expect(resultado).toContainText(`${compra.nome} foi adicionado ao seu inventário.`);
      await resultado.getByRole('button', { name: 'Continuar comprando' }).click();

      await expect(saldoDaLoja(page)).toHaveText(`${saldoEsperado} ATP`);
      await expect(card(page, compra.nome).getByText('Adquirido')).toBeVisible();
    }

    // Depois de recarregar, o saldo vem do servidor: cada compra foi cobrada uma unica vez.
    await page.reload();
    await abrirLoja(page);
    await expect(saldoDaLoja(page)).toHaveText(`${SALDO_INICIAL - 510} ATP`);

    await filtro(page, 'Meu Inventário').click();
    expect((await nomesDosCards(page).allInnerTexts()).sort()).toEqual(COMPRAS.map((c) => c.nome).sort());

    await filtro(page, 'Histórico').click();
    const historico = page.getByRole('list', { name: 'Histórico da loja' }).getByRole('listitem');
    await expect(historico).toHaveCount(COMPRAS.length);
    for (const compra of COMPRAS) {
      const evento = historico.filter({ hasText: compra.nome });
      await expect(evento).toContainText('Compra de 1 unidade');
      await expect(evento).toContainText(`-${compra.preco} ATP`);
    }
  });

  testAlunoComSaldo('Pré-visualizar um item no avatar e sair sem comprar não altera nada', async ({ page }) => {
    await abrirLoja(page);
    await filtro(page, 'Acessórios').click();
    await card(page, 'Chapéu de Cowboy').getByRole('button', { name: 'Pré-visualizar Chapéu de Cowboy' }).click();

    const modal = page.getByRole('dialog', { name: 'Você está comprando:' });
    const previa = modal.locator('figure');
    const chapeuNoAvatar = previa.locator('img[src*="acessorio-chapeu-cowboy"]');

    // Com o item: o avatar do aluno aparece com o chapeu.
    await expect(previa.getByText('Como fica no seu avatar')).toBeVisible();
    await expect(previa.getByRole('img', { name: 'Avatar de você' })).toBeVisible();
    await expect(chapeuNoAvatar).toHaveCount(1);

    // Como esta agora: o avatar salvo, sem o chapeu.
    await previa.getByRole('button', { name: 'Como está agora' }).click();
    await expect(previa.getByText('Seu avatar como está agora')).toBeVisible();
    await expect(chapeuNoAvatar).toHaveCount(0);

    await previa.getByRole('button', { name: 'Com o item' }).click();
    await expect(chapeuNoAvatar).toHaveCount(1);

    await modal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(modal).toHaveCount(0);

    // Nada mudou no servidor: saldo, inventario e aparencia salva.
    await page.reload();
    await abrirLoja(page);
    await expect(saldoDaLoja(page)).toHaveText(`${SALDO_INICIAL} ATP`);
    await filtro(page, 'Acessórios').click();
    await expect(card(page, 'Chapéu de Cowboy').getByRole('button', { name: 'Comprar' })).toBeVisible();
    await card(page, 'Chapéu de Cowboy').getByRole('button', { name: 'Pré-visualizar Chapéu de Cowboy' }).click();
    await previa.getByRole('button', { name: 'Como está agora' }).click();
    await expect(chapeuNoAvatar).toHaveCount(0);
    await modal.getByRole('button', { name: 'Cancelar' }).click();

    await filtro(page, 'Meu Inventário').click();
    await expect(page.getByText('Você ainda não possui itens. Compre algo na loja!')).toBeVisible();
  });
});

testAlunoSemSaldo.describe('Loja: aluno sem saldo', () => {
  testAlunoSemSaldo.beforeEach(() => restaurarAlunosLojaAvatar());

  testAlunoSemSaldo('Tentar comprar sem saldo explica o motivo e não cobra nada', async ({ page }) => {
    await abrirLoja(page);
    await expect(saldoDaLoja(page)).toHaveText('0 ATP');

    await filtro(page, 'Acessórios').click();
    await card(page, 'Boné').getByRole('button', { name: 'Sem saldo' }).click();

    const resultado = page.getByRole('alertdialog', { name: 'Saldo insuficiente' });
    await expect(resultado).toContainText('Boné custa 150 ATP e você tem 0 ATP. Faltam 150 ATP. Nada foi cobrado.');
    await resultado.getByRole('button', { name: 'Entendi' }).click();
    await expect(resultado).toHaveCount(0);

    await page.reload();
    await abrirLoja(page);
    await expect(saldoDaLoja(page)).toHaveText('0 ATP');
    await filtro(page, 'Meu Inventário').click();
    await expect(page.getByText('Você ainda não possui itens. Compre algo na loja!')).toBeVisible();
    await filtro(page, 'Histórico').click();
    await expect(page.getByText('Você ainda não possui compras ou utilizações registradas.')).toBeVisible();
  });
});

testAlunoComItemLegado.describe('Loja: itens legados', () => {
  testAlunoComItemLegado.beforeEach(() => restaurarAlunosLojaAvatar());

  testAlunoComItemLegado('Itens legados não aparecem e o aluno que tinha um recebeu o reembolso', async ({ page }) => {
    await abrirLoja(page);

    // Saldo do seed (40) + 60 ATP devolvidos pela Coruja.
    await expect(saldoDaLoja(page)).toHaveText('100 ATP');

    await expect(filtro(page, 'Ícones')).toHaveCount(0);
    await expect(filtro(page, 'Avatares')).toHaveCount(0);

    await filtro(page, 'Todos').click();
    const nomesNoCatalogo = await nomesDosCards(page).allInnerTexts();
    expect(nomesNoCatalogo.length).toBeGreaterThan(0);
    for (const legado of ITENS_LEGADOS) {
      expect(nomesNoCatalogo).not.toContain(legado);
    }

    await filtro(page, 'Meu Inventário').click();
    await expect(page.getByText('Você ainda não possui itens. Compre algo na loja!')).toBeVisible();

    await filtro(page, 'Histórico').click();
    await expect(page.getByText('Você ainda não possui compras ou utilizações registradas.')).toBeVisible();
  });
});
