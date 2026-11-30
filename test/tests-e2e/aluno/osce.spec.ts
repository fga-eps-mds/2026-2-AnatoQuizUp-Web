import { test, expect, type Page } from '@playwright/test';

// Testes E2E da simulação OSCE com o BFF mockado (page.route): cobrem os critérios
// da US24 (contextualização e encerramento) e o aviso de falha da IA da T1.9. A
// detecção de despedida roda no cliente, então o mock não esconde essa lógica.

const DIAGNOSTICO = 'Síndrome coronariana aguda';

const CENARIO = {
  id: 'caso-1',
  titulo: 'Dor torácica aguda',
  especialidade: 'Cardiologia',
  dificuldade: 'Médio',
  contextoInicial: {
    local: 'Pronto-socorro de um hospital geral',
    papelEstudante: 'Médico plantonista',
    idade: 58,
    sexo: 'Masculino',
    queixa: 'Dor no peito há duas horas',
  },
  // De propósito: o Web não pode exibir o diagnóstico mesmo que o BFF o mande.
  diagnosticoEsperado: DIAGNOSTICO,
};

const RESPOSTA_PACIENTE = 'A dor começou há duas horas, no peito, e piora ao respirar.';

const AVALIACAO = {
  cenarioId: 'caso-1',
  titulo: 'Dor torácica aguda',
  diagnosticoEsperado: DIAGNOSTICO,
  comentarioFinal: 'Boa anamnese, cobriu os principais pontos da queixa.',
  itens: [
    {
      id: 'item-1',
      dominio: 'Anamnese',
      descricao: 'Investigou características da dor (início, irradiação, fatores de piora)',
      ancoras: { competente: 'Perguntou início, irradiação e fatores de piora/melhora' },
      peso: 2,
      permiteParcial: false,
      nivel: 'competente',
      justificativa: 'Perguntou início e fator de piora.',
      pontos: 2,
      pontosMaximos: 2,
    },
  ],
  pontuacao: 2,
  pontuacaoMaxima: 2,
  percentual: 100,
  nivelChecklist: 'excelente',
  rotuloChecklist: 'Excelente',
  notaGlobal: 4,
  rotuloNotaGlobal: 'Excelente',
  ancoraNotaGlobal: 'Conduz a anamnese com autonomia.',
  justificativaNotaGlobal: 'Cobriu os pontos essenciais sem necessitar de pistas.',
  aprovado: true,
  itensCriticosNaoCumpridos: [],
  divergente: false,
};

type OpcoesMock = {
  // Gera a resposta de cada POST /mensagem a partir do número da chamada (1, 2...).
  responderMensagem?: (chamada: number) => { status: number; json: unknown };
};

type ContadoresMock = { mensagens: number; finalizacoes: number };

const mockarBffOsce = async (page: Page, opcoes: OpcoesMock = {}): Promise<ContadoresMock> => {
  const contadores: ContadoresMock = { mensagens: 0, finalizacoes: 0 };
  const responderMensagem =
    opcoes.responderMensagem ?? (() => ({ status: 200, json: { resposta: RESPOSTA_PACIENTE } }));

  await page.addInitScript(() => localStorage.setItem('access_token', 'teste'));

  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/autenticacao/usuario-atual')) {
      return route.fulfill({
        json: {
          dados: {
            usuario: {
              id: 'aluno-1',
              nome: 'Aluno',
              email: 'aluno@example.com',
              papel: 'ALUNO',
              status: 'ATIVO',
            },
          },
        },
      });
    }

    if (url.includes('/ia/osce/cenarios')) {
      return route.fulfill({ json: { cenarios: [CENARIO] } });
    }

    if (method === 'POST' && url.includes('/ia/osce/caso-1/mensagem')) {
      contadores.mensagens += 1;
      const { status, json } = responderMensagem(contadores.mensagens);
      return route.fulfill({ status, json });
    }

    if (method === 'POST' && url.includes('/ia/osce/caso-1/finalizar')) {
      contadores.finalizacoes += 1;
      return route.fulfill({ json: { avaliacao: AVALIACAO } });
    }

    return route.fulfill({ json: { dados: {} } });
  });

  return contadores;
};

const abrirChat = async (page: Page) => {
  await page.goto('/aluno/osce');
  await page.getByText('Dor torácica aguda').click();
  await page.getByRole('button', { name: 'Iniciar atendimento' }).click();
};

const campoMensagem = (page: Page) => page.getByPlaceholder('Pergunte algo ao paciente');

const enviar = async (page: Page, texto: string) => {
  await campoMensagem(page).fill(texto);
  await page.getByRole('button', { name: 'Enviar pergunta ao paciente' }).click();
};

const modalEncerramento = (page: Page) =>
  page.getByRole('dialog', { name: 'Encerrar e ver avaliação?' });

test('aluno escolhe um cenário, conversa com o paciente e vê o feedback da rubrica', { tag: '@mock' }, async ({
  page,
}) => {
  await mockarBffOsce(page);
  await page.goto('/aluno/osce');

  await expect(page.getByRole('heading', { name: 'Simulação OSCE' })).toBeVisible();
  await expect(page.getByText('Dor torácica aguda')).toBeVisible();

  await page.getByText('Dor torácica aguda').click();

  // Tela "porta da estação": o aluno lê o cenário antes do chat abrir.
  await expect(page.getByRole('heading', { name: 'Dor torácica aguda' })).toBeVisible();
  await page.getByRole('button', { name: 'Iniciar atendimento' }).click();

  await enviar(page, 'Qual é a sua queixa principal e desde quando ela começou?');
  await expect(page.getByText(RESPOSTA_PACIENTE)).toBeVisible();

  await page.getByRole('button', { name: 'Encerrar e receber feedback' }).click();

  const feedback = page.getByRole('region', { name: 'Resultado da estação OSCE' });
  await expect(feedback).toBeVisible();
  await expect(feedback.getByText(DIAGNOSTICO)).toBeVisible();
  await expect(feedback.getByText('Aprovado')).toBeVisible();
  await expect(feedback.getByText('2 / 2 pts', { exact: true })).toBeVisible();
});

test.describe('US24: contextualização e encerramento do atendimento', { tag: '@mock' }, () => {
  test('card do caso mostra só título, especialidade e dificuldade, sem o diagnóstico', async ({
    page,
  }) => {
    await mockarBffOsce(page);
    await page.goto('/aluno/osce');

    const card = page.getByRole('button', { name: /Dor torácica aguda/ });
    await expect(card).toBeVisible();
    await expect(card.getByText('Dor torácica aguda')).toBeVisible();
    await expect(card.getByText('Cardiologia')).toBeVisible();
    await expect(card.getByText('Médio')).toBeVisible();

    // Nada além desses três campos: o contexto fica para a tela do cenário.
    await expect(card.getByText(CENARIO.contextoInicial.local)).toHaveCount(0);
    await expect(card.getByText(CENARIO.contextoInicial.queixa)).toHaveCount(0);

    // O diagnóstico vem no JSON, mas não aparece nem na lista nem no cenário.
    await expect(page.getByText(DIAGNOSTICO)).toHaveCount(0);
    await card.click();
    await expect(page.getByRole('button', { name: 'Iniciar atendimento' })).toBeVisible();
    await expect(page.getByText(DIAGNOSTICO)).toHaveCount(0);
  });

  test('cenário mostra local, papel e paciente, e o campo só abre após "Iniciar atendimento"', async ({
    page,
  }) => {
    await mockarBffOsce(page);
    await page.goto('/aluno/osce');
    await page.getByText('Dor torácica aguda').click();

    const cenario = page.getByRole('region', { name: 'Dor torácica aguda' });
    await expect(cenario.getByRole('heading', { name: 'Dor torácica aguda' })).toBeVisible();
    await expect(cenario.getByText('Local')).toBeVisible();
    await expect(cenario.getByText(CENARIO.contextoInicial.local)).toBeVisible();
    await expect(cenario.getByText('Seu papel')).toBeVisible();
    await expect(cenario.getByText(CENARIO.contextoInicial.papelEstudante)).toBeVisible();
    await expect(cenario.getByText('58 anos, sexo masculino')).toBeVisible();
    await expect(cenario.getByText(CENARIO.contextoInicial.queixa)).toBeVisible();

    await expect(campoMensagem(page)).toHaveCount(0);

    // "Voltar" retorna à lista sem abrir o chat.
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('button', { name: /Dor torácica aguda/ })).toBeVisible();
    await expect(campoMensagem(page)).toHaveCount(0);

    await page.getByText('Dor torácica aguda').click();
    await page.getByRole('button', { name: 'Iniciar atendimento' }).click();
    await expect(campoMensagem(page)).toBeEnabled();
  });

  test('despedida abre a confirmação, e a segunda despedida não vai para a IA', async ({
    page,
  }) => {
    const contadores = await mockarBffOsce(page, {
      responderMensagem: () => ({
        status: 200,
        json: { resposta: 'Obrigado, doutor. Até logo.' },
      }),
    });
    await abrirChat(page);

    await enviar(page, 'Obrigado, era isso. Tchau!');

    // O paciente responde uma única vez e então vem a confirmação.
    await expect(page.getByText('Obrigado, doutor. Até logo.')).toHaveCount(1);
    const modal = modalEncerramento(page);
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Continuar atendimento' })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Encerrar', exact: true })).toBeVisible();
    expect(contadores.mensagens).toBe(1);

    await modal.getByRole('button', { name: 'Continuar atendimento' }).click();
    await expect(modal).toBeHidden();
    await expect(campoMensagem(page)).toBeEnabled();

    // Segunda despedida: confirma direto, sem nova chamada nem nova resposta.
    await enviar(page, 'Até logo');
    await expect(modal).toBeVisible();
    expect(contadores.mensagens).toBe(1);
    await expect(page.getByText('Obrigado, doutor. Até logo.')).toHaveCount(1);

    await modal.getByRole('button', { name: 'Encerrar', exact: true }).click();
    const feedback = page.getByRole('region', { name: 'Resultado da estação OSCE' });
    await expect(feedback).toBeVisible();
    await expect(feedback.getByText(DIAGNOSTICO)).toBeVisible();
    expect(contadores.finalizacoes).toBe(1);
  });

  test('"até mais" no meio de uma pergunta não é tratado como despedida', async ({ page }) => {
    const contadores = await mockarBffOsce(page);
    await abrirChat(page);

    await enviar(page, 'Dói até mais quando o senhor anda?');

    await expect(page.getByText(RESPOSTA_PACIENTE)).toBeVisible();
    await expect(modalEncerramento(page)).toHaveCount(0);
    expect(contadores.mensagens).toBe(1);
  });

  test('atalho "Encerrar e receber feedback" segue visível com o chat rolado', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await mockarBffOsce(page, {
      responderMensagem: (chamada) => ({
        status: 200,
        json: {
          resposta: `Resposta ${chamada}: ${'A dor é em aperto, no meio do peito, e às vezes vai para o braço esquerdo. '.repeat(4)}`,
        },
      }),
    });
    await abrirChat(page);

    for (let i = 1; i <= 8; i += 1) {
      await enviar(page, `Pergunta ${i}: pode descrever melhor a dor?`);
      await expect(page.getByText(`Resposta ${i}:`)).toBeVisible();
    }

    // Garante que houve rolagem: a primeira pergunta saiu da tela.
    await expect(page.getByText('Pergunta 1: pode descrever melhor a dor?')).not.toBeInViewport();

    const atalho = page.getByRole('button', { name: 'Encerrar e receber feedback' });
    await expect(atalho).toBeInViewport();
    await expect(atalho).toBeEnabled();
  });
});

test.describe('T1.9: falha da IA no chat OSCE', { tag: '@mock' }, () => {
  test('503 mostra o aviso e "Tentar de novo" reenvia sem duplicar a pergunta', async ({
    page,
  }) => {
    const contadores = await mockarBffOsce(page, {
      responderMensagem: (chamada) =>
        chamada === 1
          ? { status: 503, json: { mensagem: 'Serviço indisponível' } }
          : { status: 200, json: { resposta: RESPOSTA_PACIENTE } },
    });
    await abrirChat(page);

    const pergunta = 'Quando a dor começou?';
    await enviar(page, pergunta);

    const aviso = page.getByRole('alert').filter({ hasText: 'O paciente simulado está fora do ar' });
    await expect(aviso).toBeVisible();
    await expect(page.getByText('Não enviada')).toBeVisible();
    expect(contadores.mensagens).toBe(1);

    await aviso.getByRole('button', { name: 'Tentar de novo' }).click();

    await expect(page.getByText(RESPOSTA_PACIENTE)).toBeVisible();
    await expect(page.getByText(pergunta, { exact: true })).toHaveCount(1);
    await expect(page.getByText('Não enviada')).toHaveCount(0);
    await expect(aviso).toHaveCount(0);
    expect(contadores.mensagens).toBe(2);
  });
});
