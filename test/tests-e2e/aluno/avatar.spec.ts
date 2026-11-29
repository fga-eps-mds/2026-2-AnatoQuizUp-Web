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
});
