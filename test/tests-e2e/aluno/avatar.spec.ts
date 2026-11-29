import type { Locator, Page } from '@playwright/test';

import { expect, testAlunoComItens as test } from '../../../playwright/login.fixtures';
import { restaurarAlunosLojaAvatar } from '../../../playwright/lojaAvatar.e2e';

// Imagens que o avatar desenha para cada item do aluno com itens (seed da E2E.04).
const IMAGEM = {
  trancas: 'cabelo-trancas',
  chapeuCowboy: 'acessorio-chapeu-cowboy',
  luvaGoleiro: 'luva-goleiro-posicao',
  botaCoturno: 'bota-coturno-posicao',
  bone: 'acessorio-bone',
};

// Fundo Azul Noturno (#0A1128), equipado no seed.
const COR_FUNDO_AZUL_NOTURNO = 'rgb(10, 17, 40)';

const imagemNoAvatar = (avatar: Locator, nomeArquivo: string) => avatar.locator(`img[src*="${nomeArquivo}"]`);

const avatarDoEditor = (page: Page) => page.getByRole('region', { name: 'Seu avatar' }).locator('[data-fundo]');

const painelDoEditor = (page: Page) => page.getByRole('region', { name: 'Personalizar avatar' });

async function abrirEditor(page: Page) {
  await page.goto('/aluno/perfil/avatar');
  await page.getByRole('button', { name: 'Editar aparência do avatar' }).click();
  await expect(painelDoEditor(page)).toBeVisible();
}

async function salvarEditor(page: Page) {
  await painelDoEditor(page).getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();
}

test.describe('Editor de avatar e personalização do perfil', () => {
  test.beforeEach(() => restaurarAlunosLojaAvatar());

  test('Equipar e salvar um item comprado mantém o item ao recarregar', async ({ page }) => {
    await abrirEditor(page);
    await expect(imagemNoAvatar(avatarDoEditor(page), IMAGEM.chapeuCowboy)).toHaveCount(0);

    const painel = painelDoEditor(page);
    await painel.getByRole('tab', { name: 'Acessórios' }).click();
    await painel.getByRole('button', { name: 'Chapéu de Cowboy', exact: true }).click();
    await expect(imagemNoAvatar(avatarDoEditor(page), IMAGEM.chapeuCowboy)).toHaveCount(1);
    await salvarEditor(page);

    await page.reload();
    await expect(imagemNoAvatar(avatarDoEditor(page), IMAGEM.chapeuCowboy)).toHaveCount(1);
    await page.getByRole('button', { name: 'Editar aparência do avatar' }).click();
    await painelDoEditor(page).getByRole('tab', { name: 'Acessórios' }).click();
    await expect(painelDoEditor(page).getByRole('button', { name: 'Chapéu de Cowboy', exact: true }))
      .toHaveAttribute('aria-pressed', 'true');
  });

  test('Cabelo, acessório, luva e calçado salvos ao mesmo tempo aparecem juntos', async ({ page }) => {
    await abrirEditor(page);
    const painel = painelDoEditor(page);

    await painel.getByRole('tab', { name: 'Aparência' }).click();
    await painel.getByRole('button', { name: 'Tranças', exact: true }).click();
    await painel.getByRole('tab', { name: 'Acessórios' }).click();
    await painel.getByRole('button', { name: 'Chapéu de Cowboy', exact: true }).click();
    await painel.getByRole('button', { name: 'Goleiro', exact: true }).click();
    await painel.getByRole('tab', { name: 'Calçados' }).click();
    await painel.getByRole('button', { name: 'Coturno', exact: true }).click();
    await salvarEditor(page);

    await page.reload();
    const avatar = avatarDoEditor(page);
    for (const imagem of [IMAGEM.trancas, IMAGEM.chapeuCowboy, IMAGEM.luvaGoleiro, IMAGEM.botaCoturno]) {
      await expect(imagemNoAvatar(avatar, imagem)).toHaveCount(1);
    }
  });

  test('Item não comprado não é equipado e o editor indica a Loja', async ({ page }) => {
    await abrirEditor(page);
    const painel = painelDoEditor(page);

    await painel.getByRole('tab', { name: 'Acessórios' }).click();
    const bone = painel.getByRole('button', { name: 'Boné (adquira na loja)' });
    // O item aparece como desabilitado (aria-disabled), mas continua clicavel para
    // explicar que ele esta na Loja; por isso o clique e forcado.
    await expect(bone).toHaveAttribute('aria-disabled', 'true');
    await bone.click({ force: true });

    await expect(painel.getByRole('status')).toHaveText('Boné ainda não é seu. Ele está disponível na Loja.');
    await expect(bone).toHaveAttribute('aria-pressed', 'false');
    await expect(imagemNoAvatar(avatarDoEditor(page), IMAGEM.bone)).toHaveCount(0);
    await expect(painel.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();

    await painel.getByRole('link', { name: 'Loja' }).click();
    await expect(page).toHaveURL(/\/aluno\/loja$/);
    await expect(page.getByRole('heading', { name: 'Loja Virtual' })).toBeVisible();
  });

  test('A API recusa com 403 o avatar com item não comprado, sem alterar a aparência salva', async ({ page }) => {
    // Usa a mesma URL e o mesmo token da chamada que a tela faz ao abrir o editor.
    const leituraDoAvatar = page.waitForRequest(
      (requisicao) => requisicao.method() === 'GET' && requisicao.url().endsWith('/usuarios/meu-avatar'),
    );
    await page.goto('/aluno/perfil/avatar');
    const requisicao = await leituraDoAvatar;
    const url = requisicao.url();
    const headers = { Authorization: (await requisicao.allHeaders()).authorization };

    const aparenciaSalva = async () => (await (await page.request.get(url, { headers })).json()).dados;
    const comItem = (acessorio: string) => ({
      corCerebro: 'verde',
      cabelo: 'trancas',
      acessorio,
      luva: null,
      calcado: null,
    });

    // Item comprado: aceito.
    const comprado = await page.request.put(url, { headers, data: comItem('chapeu-cowboy') });
    expect(comprado.status()).toBe(200);
    expect((await aparenciaSalva()).acessorio).toBe('chapeu-cowboy');

    // Item nao comprado: recusado, e a aparencia salva continua a anterior.
    const naoComprado = await page.request.put(url, { headers, data: comItem('bone') });
    expect(naoComprado.status()).toBe(403);
    expect(await aparenciaSalva()).toMatchObject({ cabelo: 'trancas', acessorio: 'chapeu-cowboy' });
  });

  test('O avatar e o fundo equipado aparecem no menu lateral, no perfil e no editor', async ({ page }) => {
    const conferir = async (avatar: Locator) => {
      await expect(avatar).toHaveAttribute('data-fundo', 'personalizado');
      await expect(avatar).toHaveCSS('background-color', COR_FUNDO_AZUL_NOTURNO);
      await expect(imagemNoAvatar(avatar, IMAGEM.trancas)).toHaveCount(1);
    };

    await page.goto('/aluno/perfil');
    await conferir(page.getByRole('button').filter({ hasText: 'Meu Perfil' }).locator('[data-fundo]'));
    await conferir(page.getByRole('region', { name: 'Identidade do aluno' }).locator('[data-fundo]'));

    await page.goto('/aluno/perfil/avatar');
    await conferir(avatarDoEditor(page));
  });

  test('A personalização do perfil só tem Molduras, Títulos e Fundos, com prévia dos itens não comprados', async ({ page }) => {
    await page.goto('/aluno/perfil/personalizar');
    const aba = (nome: string) => page.getByRole('button', { name: new RegExp(`^${nome} \\d+$`) });

    for (const removida of ['Ícones', 'Avatares', 'Aparência']) {
      await expect(aba(removida)).toHaveCount(0);
    }

    for (const nome of ['Molduras', 'Títulos', 'Fundos']) {
      await aba(nome).click();
      await expect(page.getByRole('heading', { name: nome, level: 2 })).toBeVisible();

      // Itens nao comprados: desenhados como os possuidos (sem <img>), e nao como imagem quebrada.
      const bloqueados = page.getByRole('button').filter({ hasText: 'Adquira na loja' });
      await expect(bloqueados.first()).toBeVisible();
      await expect(bloqueados.locator('img')).toHaveCount(0);
    }

    // O fundo do seed aparece como possuido e em uso.
    await expect(page.getByRole('button').filter({ hasText: 'Azul Noturno' })).toContainText('Equipado');

    const imagensQuebradas = await page.locator('img').evaluateAll((imagens) =>
      (imagens as HTMLImageElement[])
        .filter((imagem) => imagem.complete && imagem.naturalWidth === 0)
        .map((imagem) => imagem.getAttribute('src')),
    );
    expect(imagensQuebradas).toEqual([]);
  });
});
