import { testProfessor as test, expect } from '../../../playwright/login.fixtures';

const CASOS_OSCE_ENDPOINT = 'http://localhost:14000/api/v1/casos-osce';

// O efeito de carregamento do editor (cria ou busca o caso) chama
// setFormValues quando a requisicao resolve; se comecarmos a preencher o
// passo 1 antes disso, essa resolucao sobrescreve o que ja digitamos. Espera
// a rede assentar (sem requisicoes novas por 500ms) antes de interagir com o
// formulario, em vez de uma espera fixa.
const aguardarEditorEstavel = (page: import('@playwright/test').Page) => page.waitForLoadState('networkidle');

// "Próximo" e "Cancelar" disparam o autosave do passo atual sem esperar a
// requisicao terminar (CasoOsceEditorPage.tsx: `void salvarPasso(step); ...`).
// Varios desses saves nao-esperados em sequencia rapida competem entre si: um
// waitForResponse generico pode casar com o PATCH de um passo anterior ainda
// pendente, nao com o que a acao atual acabou de disparar - por isso cada
// transicao espera a sua propria resposta antes de seguir pra proxima acao,
// nunca deixando mais de um PATCH em voo por vez.
const esperarPatchCaso = (page: import('@playwright/test').Page) =>
  page.waitForResponse(
    (resp) => resp.request().method() === 'PATCH' && resp.url().includes(`${CASOS_OSCE_ENDPOINT}/`),
  );

const avancarEEsperarSalvar = async (page: import('@playwright/test').Page) => {
  const resposta = esperarPatchCaso(page);
  await page.getByRole('button', { name: 'Próximo' }).click();
  await resposta;
};

// Alem de esperar o PATCH do "Cancelar", recarrega a lista antes de seguir -
// em vez de confiar so na navegacao, que acontece antes do save assentar.
const cancelarEEsperarSalvar = async (page: import('@playwright/test').Page) => {
  const respostaSalvamento = esperarPatchCaso(page);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await respostaSalvamento;
  await page.waitForURL('**/professor/osce');
  await page.reload();
};

// Limpeza via API direta: evita depender de localizar a linha de um rascunho
// sem titulo (campo obrigatorio vazio) na tabela.
const excluirCasoPorApi = async (
  page: import('@playwright/test').Page,
  id: string,
) => {
  const token = await page.evaluate(() => localStorage.getItem('access_token'));
  await page.request.delete(`${CASOS_OSCE_ENDPOINT}/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
};

// E2E da US26 (Doc#197/#340): cadastro de casos OSCE pelo professor. Fluxo
// completo contra o stack real (BFF -> Quiz-Service), sem mocks: menu, lista,
// editor em 4 passos com autosave, exames complementares e persistencia ao
// reabrir um rascunho.

test.describe('Casos OSCE (professor)', () => {
  test('menu "Casos OSCE" leva a /professor/osce e mostra a lista', async ({ page }) => {
    await page.goto('/professor/home');
    await expect(page.getByRole('button', { name: 'Casos OSCE' })).toBeVisible();

    await page.getByRole('button', { name: 'Casos OSCE' }).click();

    await page.waitForURL('**/professor/osce');
    await expect(page.getByRole('heading', { name: 'Casos OSCE' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Novo caso' })).toBeVisible();
  });

  test('cria um caso completo (4 passos), com exames, conclui e aparece na lista como rascunho', async ({
    page,
  }) => {
    const titulo = `Caso E2E ${Date.now()}`;

    await page.goto('/professor/osce');
    await page.getByRole('button', { name: 'Novo caso' }).click();
    await page.waitForURL(/\/professor\/osce\/.+\/editar/);
    await aguardarEditorEstavel(page);

    // Passo 1: dados gerais.
    await page.getByLabel(/título/i).fill(titulo);
    await page.getByLabel(/especialidade/i).fill('Cardiologia');
    await page.getByLabel(/dificuldade/i).selectOption('MEDIA');
    await page.getByLabel(/diagnóstico esperado/i).fill('Infarto agudo do miocárdio');
    await avancarEEsperarSalvar(page);

    // Passo 2: contextualização, com pre-visualizacao do texto do aluno.
    await page.getByLabel(/^local/i).fill('Pronto-socorro de um hospital geral');
    await page.getByLabel(/papel do estudante/i).fill('Médico(a) responsável pelo primeiro atendimento');
    await page.getByLabel(/^idade/i).fill('58');
    await page.getByLabel(/^sexo/i).fill('Masculino');
    await page.getByLabel(/^queixa/i).fill('Dor no peito');
    await expect(page.getByText(/Local: Pronto-socorro de um hospital geral\./)).toBeVisible();
    await expect(page.getByText(/58 anos, Masculino/)).toBeVisible();
    await avancarEEsperarSalvar(page);

    // Passo 3: roteiro do paciente + exames complementares (adicionar e remover).
    await page.getByLabel(/perfil do paciente/i).fill('Caminhoneiro, fala pausada, ansioso');
    await page.getByLabel(/história e sintomas/i).fill('Dor iniciou há 2 horas, irradia pro braço esquerdo');
    await page.getByLabel(/exame físico/i).fill('Sudorese, PA 150x95, FC 102');

    await page.getByRole('button', { name: 'Adicionar exame' }).click();
    await page.getByLabel('Nome do exame 1').fill('Eletrocardiograma');
    await page.getByLabel('Resultado do exame 1').fill('Supradesnivelamento de ST');

    await page.getByRole('button', { name: 'Adicionar exame' }).click();
    await page.getByLabel('Nome do exame 2').fill('Exame a remover');
    await page.getByLabel('Remover exame 2').click();
    await expect(page.getByLabel('Nome do exame 2')).toHaveCount(0);
    await expect(page.getByLabel('Nome do exame 1')).toHaveValue('Eletrocardiograma');

    await avancarEEsperarSalvar(page);

    // Passo 4: avaliacao (US27) ja coberta por outros specs; aqui so conclui o rascunho.
    await page.getByRole('button', { name: 'Concluir rascunho' }).click();

    await page.waitForURL('**/professor/osce');
    const linha = page.getByRole('row').filter({ hasText: titulo });
    await expect(linha).toBeVisible();
    await expect(linha.getByText('Cardiologia')).toBeVisible();
    await expect(linha.getByText('Médio')).toBeVisible();
    await expect(linha.getByText('Rascunho')).toBeVisible();
    await expect(linha.getByRole('button', { name: 'Continuar' })).toBeVisible();

    // Limpeza: exclui o caso de teste pra nao acumular lixo na base compartilhada.
    await linha.getByLabel(/excluir caso/i).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByRole('row').filter({ hasText: titulo })).toHaveCount(0);
  });

  test('reabre um rascunho e os dados dos 3 passos persistem, incluindo o exame', async ({ page }) => {
    const titulo = `Caso Persistencia ${Date.now()}`;

    await page.goto('/professor/osce');
    await page.getByRole('button', { name: 'Novo caso' }).click();
    await page.waitForURL(/\/professor\/osce\/.+\/editar/);
    await aguardarEditorEstavel(page);

    await page.getByLabel(/título/i).fill(titulo);
    await page.getByLabel(/especialidade/i).fill('Pediatria');
    await page.getByLabel(/dificuldade/i).selectOption('FACIL');
    await page.getByLabel(/diagnóstico esperado/i).fill('Bronquiolite viral aguda');
    await avancarEEsperarSalvar(page);

    await page.getByLabel(/^local/i).fill('Ambulatório pediátrico');
    await page.getByLabel(/papel do estudante/i).fill('Pediatra plantonista');
    await page.getByLabel(/^idade/i).fill('2');
    await page.getByLabel(/^sexo/i).fill('Feminino');
    await page.getByLabel(/^queixa/i).fill('Tosse e chiado no peito');
    await avancarEEsperarSalvar(page);

    await page.getByLabel(/perfil do paciente/i).fill('Acompanhada pela mãe, irritada');
    await page.getByLabel(/história e sintomas/i).fill('Tosse há 3 dias, piora à noite');
    await page.getByLabel(/exame físico/i).fill('Sibilos difusos, SatO2 94%');
    await page.getByRole('button', { name: 'Adicionar exame' }).click();
    await page.getByLabel('Nome do exame 1').fill('Oximetria');
    await page.getByLabel('Resultado do exame 1').fill('94%');

    // Sai pelo "Cancelar" (que tambem salva o passo atual) em vez de concluir.
    await cancelarEEsperarSalvar(page);

    const linha = page.getByRole('row').filter({ hasText: titulo });
    await expect(linha).toBeVisible();
    await linha.getByRole('button', { name: 'Continuar' }).click();
    await page.waitForURL(/\/professor\/osce\/.+\/editar/);
    // Espera o titulo real (ja salvo) aparecer no cabecalho: condicao mais
    // precisa que "rede ociosa" pra essa reentrada, onde ja sabemos o valor
    // esperado e a tela da lista anterior nao pode mais estar presente.
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible();

    // Passo 1 recarregado com os dados salvos.
    await expect(page.getByLabel(/título/i)).toHaveValue(titulo);
    await expect(page.getByLabel(/especialidade/i)).toHaveValue('Pediatria');
    await expect(page.getByLabel(/diagnóstico esperado/i)).toHaveValue('Bronquiolite viral aguda');
    await page.getByRole('button', { name: 'Próximo' }).click();

    // Passo 2 recarregado.
    await expect(page.getByLabel(/^local/i)).toHaveValue('Ambulatório pediátrico');
    await expect(page.getByLabel(/^queixa/i)).toHaveValue('Tosse e chiado no peito');
    await page.getByRole('button', { name: 'Próximo' }).click();

    // Passo 3 recarregado, exame complementar incluso.
    await expect(page.getByLabel(/perfil do paciente/i)).toHaveValue('Acompanhada pela mãe, irritada');
    await expect(page.getByLabel('Nome do exame 1')).toHaveValue('Oximetria');
    await expect(page.getByLabel('Resultado do exame 1')).toHaveValue('94%');

    // Limpeza: exclui o caso de teste pra nao acumular lixo na base compartilhada.
    await cancelarEEsperarSalvar(page);
    await page.getByRole('row').filter({ hasText: titulo }).getByLabel(/excluir caso/i).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
    await expect(page.getByRole('row').filter({ hasText: titulo })).toHaveCount(0);
  });

  test('passo 1: campo obrigatório vazio falha ao salvar (erro visível)', async ({ page }) => {
    await page.goto('/professor/osce');
    await page.getByRole('button', { name: 'Novo caso' }).click();
    await page.waitForURL(/\/professor\/osce\/.+\/editar/);
    await aguardarEditorEstavel(page);

    const id = page.url().match(/\/professor\/osce\/([^/]+)\/editar/)?.[1];

    // Preenche titulo e dificuldade, mas deixa "Especialidade" (obrigatorio) vazio.
    await page.getByLabel(/título/i).fill(`Caso validacao ${Date.now()}`);
    await page.getByLabel(/dificuldade/i).selectOption('FACIL');
    await page.getByRole('button', { name: 'Próximo' }).click();

    await expect(page.getByRole('alert')).toContainText(/não foi possível salvar|falha na valida/i);

    if (id) await excluirCasoPorApi(page, id);
  });

  test('exclui um caso e ele desaparece da lista', async ({ page }) => {
    const titulo = `Caso a excluir ${Date.now()}`;

    await page.goto('/professor/osce');
    await page.getByRole('button', { name: 'Novo caso' }).click();
    await page.waitForURL(/\/professor\/osce\/.+\/editar/);
    await aguardarEditorEstavel(page);
    // Preenche os 4 campos do passo 1 (todos obrigatorios): uma unica autosave
    // com algum campo vazio falha a requisicao inteira (ver teste de validacao),
    // entao o titulo so persiste se o passo inteiro for valido.
    await page.getByLabel(/título/i).fill(titulo);
    await page.getByLabel(/especialidade/i).fill('Dermatologia');
    await page.getByLabel(/dificuldade/i).selectOption('FACIL');
    await page.getByLabel(/diagnóstico esperado/i).fill('Dermatite de contato');
    await cancelarEEsperarSalvar(page);

    const linha = page.getByRole('row').filter({ hasText: titulo });
    await expect(linha).toBeVisible();

    await linha.getByLabel(/excluir caso/i).click();
    await expect(page.getByText(`Excluir o caso "${titulo}"?`)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();

    await expect(page.getByRole('row').filter({ hasText: titulo })).toHaveCount(0);
  });
});
