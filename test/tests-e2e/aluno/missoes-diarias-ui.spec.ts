import { test, expect, type Page } from '@playwright/test';

/**
 * Suíte E2E de interface e fluxo visual das Missões Diárias (US18 / Issues #83 e #84).
 *
 * Valida no navegador real (Chromium) todos os estados do protótipo aprovado pelo PO
 * em `MissoesPage.tsx`, a integração visual de `<output>` em `ResponderQuizPage.tsx`,
 * a renovação automática quando `periodo.fim` expira e os guardas de rota (`ProtectedRoute`).
 */

type MissaoPayload = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string;
  tipo: 'RESPONDER_QUESTOES' | 'ACERTAR_QUESTOES' | 'CONCLUIR_QUIZZES';
  meta: number;
  progresso: number;
  recompensaXp: number;
  status: 'EM_ANDAMENTO' | 'CONCLUIDA';
  concluidaEm: string | null;
};

type MissoesPayload = {
  periodo: { inicio: string; fim: string; fusoHorario: string };
  missoes: MissaoPayload[];
  resumo: { concluidas: number; total: number; xpGanhoHoje: number };
};

const USUARIO_ALUNO = {
  id: 'aluno-e2e-ui',
  nome: 'Estudante E2E',
  email: 'estudante.e2e@anatoquizup.test',
  papel: 'ALUNO',
  status: 'ATIVO',
};

const USUARIO_PROFESSOR = {
  id: 'prof-e2e-ui',
  nome: 'Docente E2E',
  email: 'professor.e2e@anatoquizup.test',
  papel: 'PROFESSOR',
  status: 'ATIVO',
};

const criarPayloadPadrao = (fimIso: string): MissoesPayload => ({
  periodo: {
    inicio: new Date(new Date(fimIso).getTime() - 86_400_000).toISOString(),
    fim: fimIso,
    fusoHorario: 'America/Sao_Paulo',
  },
  resumo: { concluidas: 1, total: 3, xpGanhoHoje: 30 },
  missoes: [
    {
      id: 'm-1',
      codigo: 'AQUECIMENTO_DIARIO',
      nome: 'Aquecimento diário',
      descricao: 'Responda 5 questões em qualquer quiz.',
      tipo: 'RESPONDER_QUESTOES',
      meta: 5,
      progresso: 5,
      recompensaXp: 30,
      status: 'CONCLUIDA',
      concluidaEm: new Date().toISOString(),
    },
    {
      id: 'm-2',
      codigo: 'PRECISAO_ANATOMICA',
      nome: 'Precisão anatômica',
      descricao: 'Acerte 8 questões durante os quizzes.',
      tipo: 'ACERTAR_QUESTOES',
      meta: 8,
      progresso: 4,
      recompensaXp: 50,
      status: 'EM_ANDAMENTO',
      concluidaEm: null,
    },
    {
      id: 'm-3',
      codigo: 'RITMO_ESTUDO',
      nome: 'Ritmo de estudo',
      descricao: 'Conclua 3 quizzes com tema ou dificuldade diferentes.',
      tipo: 'CONCLUIR_QUIZZES',
      meta: 3,
      progresso: 1,
      recompensaXp: 70,
      status: 'EM_ANDAMENTO',
      concluidaEm: null,
    },
  ],
});

async function autenticarNaSessao(page: Page, usuario: typeof USUARIO_ALUNO | typeof USUARIO_PROFESSOR) {
  await page.addInitScript(() => {
    localStorage.setItem('access_token', 'token-e2e-missoes-ui');
  });
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/autenticacao/usuario-atual')) {
      return route.fulfill({ json: { dados: { usuario } } });
    }
    return route.fulfill({ json: { dados: {} } });
  });
}

test.describe('Missões diárias — Interface, estados e fluxo no navegador', () => {
  test('CT-MD-UI-01: exibe estado de carregamento antes da resposta e renderiza as 3 missões ao concluir', async ({
    page,
  }) => {
    let liberarResposta!: () => void;
    const aguardarLiberacao = new Promise<void>((resolve) => {
      liberarResposta = resolve;
    });

    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      await aguardarLiberacao;
      await route.fulfill({
        json: criarPayloadPadrao(new Date(Date.now() + 3 * 3_600_000).toISOString()),
      });
    });

    await page.goto('/aluno/missoes');
    await expect(page.getByText('Carregando suas missões')).toBeAttached();
    await expect(page.getByText('Atualizando...')).toBeVisible();

    liberarResposta();

    await expect(page.getByRole('heading', { name: 'Missões diárias' })).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(3);
    await expect(page.getByText(/Renova em \d{2}h \d{2}min/)).toBeVisible();
  });

  test('CT-MD-UI-02: exibe progresso, recompensas em XP, barras acessíveis e contagem regressiva', async ({
    page,
  }) => {
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      await route.fulfill({
        json: criarPayloadPadrao(new Date(Date.now() + 2 * 3_600_000 + 15 * 60_000).toISOString()),
      });
    });

    await page.goto('/aluno/missoes');

    await expect(page.getByRole('heading', { name: 'Seu progresso de hoje' })).toBeVisible();
    await expect(page.getByText('1 de 3 missões concluídas')).toBeVisible();
    await expect(page.getByText('30 XP', { exact: true })).toBeVisible();
    await expect(page.getByText('ganhos hoje')).toBeVisible();
    await expect(page.getByText(/Renova em 02h 1[45]min/)).toBeVisible();

    const cardAquecimento = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Aquecimento diário' }) });
    await expect(cardAquecimento).toContainText('CONCLUÍDA');
    await expect(cardAquecimento).toContainText('+30 XP');
    await expect(cardAquecimento).toContainText('5 de 5');
    await expect(cardAquecimento.getByRole('progressbar', { name: 'Progresso: 100%' })).toBeVisible();

    const cardPrecisao = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Precisão anatômica' }) });
    await expect(cardPrecisao).toContainText('EM ANDAMENTO');
    await expect(cardPrecisao).toContainText('+50 XP');
    await expect(cardPrecisao).toContainText('4 de 8');
    await expect(cardPrecisao.getByRole('progressbar', { name: 'Progresso: 50%' })).toBeVisible();

    const cardRitmo = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Ritmo de estudo' }) });
    await expect(cardRitmo).toContainText('EM ANDAMENTO');
    await expect(cardRitmo).toContainText('+70 XP');
    await expect(cardRitmo).toContainText('1 de 3');
    await expect(cardRitmo.getByRole('progressbar', { name: 'Progresso: 33%' })).toBeVisible();
  });

  test('CT-MD-UI-03: exibe estado de celebração quando todas as missões do dia foram concluídas', async ({
    page,
  }) => {
    const fimIso = new Date(Date.now() + 4 * 3_600_000).toISOString();
    const agoraIso = new Date().toISOString();
    const todasConcluidas: MissoesPayload = {
      ...criarPayloadPadrao(fimIso),
      resumo: { concluidas: 3, total: 3, xpGanhoHoje: 150 },
      missoes: criarPayloadPadrao(fimIso).missoes.map((m) => ({
        ...m,
        progresso: m.meta,
        status: 'CONCLUIDA',
        concluidaEm: agoraIso,
      })),
    };

    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      await route.fulfill({ json: todasConcluidas });
    });

    await page.goto('/aluno/missoes');

    await expect(
      page.getByRole('heading', { name: 'Você completou as missões de hoje!' }),
    ).toBeVisible();
    await expect(
      page.getByText('Recompensas liberadas. Volte amanhã para novas missões.'),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Resumo das missões' })).toBeVisible();
    await expect(page.getByText('3 de 3 missões concluídas')).toBeVisible();
    await expect(page.getByText('150 XP', { exact: true })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Progresso: 100%' })).toHaveCount(4);
  });

  test('CT-MD-UI-04: exibe estado vazio com contagem para próxima renovação e retorno ao início', async ({
    page,
  }) => {
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      await route.fulfill({
        json: {
          periodo: {
            inicio: new Date().toISOString(),
            fim: new Date(Date.now() + 5 * 3_600_000).toISOString(),
            fusoHorario: 'America/Sao_Paulo',
          },
          missoes: [],
          resumo: { concluidas: 0, total: 0, xpGanhoHoje: 0 },
        },
      });
    });

    await page.goto('/aluno/missoes');

    await expect(page.getByRole('heading', { name: 'Nenhuma missão disponível agora' })).toBeVisible();
    await expect(page.getByText(/Próxima renovação: \d{2}h \d{2}min/)).toBeVisible();

    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL(/\/aluno\/home$/);
  });

  test('CT-MD-UI-05: exibe alerta em erro 503 e recupera ao clicar em "Tentar novamente"', async ({
    page,
  }) => {
    let falhar = true;
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      if (falhar) {
        return route.fulfill({ status: 503, json: { mensagem: 'Serviço temporariamente indisponível' } });
      }
      return route.fulfill({
        json: criarPayloadPadrao(new Date(Date.now() + 3_600_000).toISOString()),
      });
    });

    await page.goto('/aluno/missoes');

    await expect(page.getByRole('alert')).toContainText('Não conseguimos carregar suas missões');
    await expect(page.getByText('Não foi possível atualizar')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voltar ao início' })).toBeVisible();

    falhar = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();

    await expect(page.getByRole('heading', { name: 'Aquecimento diário' })).toBeVisible();
    await expect(page.getByText('1 de 3 missões concluídas')).toBeVisible();
  });

  test('CT-MD-UI-06: renova automaticamente as missões na virada de meia-noite (America/Sao_Paulo)', async ({
    page,
  }) => {
    // 23:50:00 em Brasília (02:50:00 UTC do dia seguinte) -> 10 minutos para a virada diária.
    const antesDaMeiaNoite = new Date('2026-10-26T02:50:00.000Z');
    const meiaNoiteBrasilia = new Date('2026-10-26T03:00:00.000Z');
    const proximaMeiaNoite = new Date('2026-10-27T03:00:00.000Z');

    await page.clock.install({ time: antesDaMeiaNoite });

    let virouDia = false;
    let chamadasAposVirada = 0;
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      if (!virouDia) {
        return route.fulfill({ json: criarPayloadPadrao(meiaNoiteBrasilia.toISOString()) });
      }
      chamadasAposVirada += 1;
      // Novo dia após 00:00 BRT: missões anteriores expiraram e novas iniciam zeradas.
      return route.fulfill({
        json: {
          periodo: {
            inicio: meiaNoiteBrasilia.toISOString(),
            fim: proximaMeiaNoite.toISOString(),
            fusoHorario: 'America/Sao_Paulo',
          },
          resumo: { concluidas: 0, total: 3, xpGanhoHoje: 0 },
          missoes: [
            {
              id: 'm-novo-1',
              codigo: 'PRATICA_DIARIA',
              nome: 'Prática diária',
              descricao: 'Responda 10 questões em qualquer quiz.',
              tipo: 'RESPONDER_QUESTOES',
              meta: 10,
              progresso: 0,
              recompensaXp: 50,
              status: 'EM_ANDAMENTO',
              concluidaEm: null,
            },
            {
              id: 'm-novo-2',
              codigo: 'BONS_ACERTOS',
              nome: 'Bons acertos',
              descricao: 'Acerte 5 questões durante os quizzes.',
              tipo: 'ACERTAR_QUESTOES',
              meta: 5,
              progresso: 0,
              recompensaXp: 30,
              status: 'EM_ANDAMENTO',
              concluidaEm: null,
            },
            {
              id: 'm-novo-3',
              codigo: 'VARIEDADE_ESTUDO',
              nome: 'Variedade de estudo',
              descricao: 'Conclua 2 quizzes com tema ou dificuldade diferentes.',
              tipo: 'CONCLUIR_QUIZZES',
              meta: 2,
              progresso: 0,
              recompensaXp: 50,
              status: 'EM_ANDAMENTO',
              concluidaEm: null,
            },
          ],
        },
      });
    });

    await page.goto('/aluno/missoes');
    await expect(page.getByText('1 de 3 missões concluídas')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aquecimento diário' })).toBeVisible();

    // Avança 10 minutos e 2 segundos cruzando 00:00 America/Sao_Paulo.
    virouDia = true;
    await page.clock.fastForward('10:02');

    await expect(page.getByRole('heading', { name: 'Prática diária' })).toBeVisible();
    await expect(page.getByText('0 de 3 missões concluídas')).toBeVisible();
    await expect(page.getByText('0 XP', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aquecimento diário' })).toHaveCount(0);
    expect(chamadasAposVirada).toBeGreaterThanOrEqual(1);
  });

  test('CT-MD-UI-07: mostra erro se a recarga automática da renovação falhar e permite recuperar', async ({
    page,
  }) => {
    const inicio = new Date('2026-10-26T02:50:00.000Z');
    const virada = new Date('2026-10-26T03:00:00.000Z');
    await page.clock.install({ time: inicio });

    let modo: 'antes' | 'erro' | 'recuperado' = 'antes';
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/missoes/minhas', async (route) => {
      if (modo === 'antes') return route.fulfill({ json: criarPayloadPadrao(virada.toISOString()) });
      if (modo === 'erro') return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: criarPayloadPadrao(new Date('2026-10-27T03:00:00.000Z').toISOString()),
      });
    });

    await page.goto('/aluno/missoes');
    await expect(page.getByRole('heading', { name: 'Aquecimento diário' })).toBeVisible();

    modo = 'erro';
    await page.clock.fastForward('10:02');
    await expect(page.getByRole('alert')).toContainText('Não conseguimos carregar suas missões');

    modo = 'recuperado';
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByRole('heading', { name: 'Aquecimento diário' })).toBeVisible();
  });

  test('CT-MD-UI-08 e CT-MD-UI-09: exibe aviso acessível <output> ao concluir missão na resposta e na conclusão do quiz', async ({
    page,
  }) => {
    await autenticarNaSessao(page, USUARIO_ALUNO);
    await page.route('**/api/v1/quiz/tentativas', async (route) => {
      await route.fulfill({
        status: 201,
        json: {
          tentativaId: 'tent-e2e-1',
          totalQuestoes: 2,
          questoes: [
            {
              id: 'q-e2e-1',
              tipo: 'MULTIPLA_ESCOLHA',
              dificuldade: 'FACIL',
              enunciado: 'Qual osso compõe o esqueleto axial?',
              alternativas: {
                alternativaA: 'Esterno',
                alternativaB: 'Fêmur',
                alternativaC: null,
                alternativaD: null,
                alternativaE: null,
              },
            },
            {
              id: 'q-e2e-2',
              tipo: 'MULTIPLA_ESCOLHA',
              dificuldade: 'MEDIA',
              enunciado: 'Qual estrutura coordena o equilíbrio motor?',
              alternativas: {
                alternativaA: 'Cerebelo',
                alternativaB: 'Tálamo',
                alternativaC: null,
                alternativaD: null,
                alternativaE: null,
              },
            },
          ],
        },
      });
    });

    let respostasEnviadas = 0;
    await page.route('**/api/v1/quiz/responder', async (route) => {
      respostasEnviadas += 1;
      await route.fulfill({
        json: {
          correcao: true,
          respostaCorreta: 'A',
          saibaMais: 'Explicação da questão.',
          moedasConcedidas: 10,
          saldoMoedas: 10 * respostasEnviadas,
          conquistasDesbloqueadas: [],
          missoesConcluidas:
            respostasEnviadas === 1 ? [{ nome: 'Aquecimento diário', recompensaXp: 30 }] : [],
        },
      });
    });

    await page.route('**/api/v1/quiz/tentativas/tent-e2e-1/concluir', async (route) => {
      await route.fulfill({
        json: {
          tentativaId: 'tent-e2e-1',
          tema: 'Sistema Esquelético',
          dificuldade: 'FACIL',
          totalQuestoes: 2,
          totalAcertos: 2,
          jaConcluida: false,
          recompensa: { xpBase: 10, bonusDesempenho: 15, bonusPowerUp: 0, xpTotalRecebido: 25 },
          progresso: {
            xpTotal: 125,
            xpElo: 125,
            nivel: 2,
            proximoNivel: 3,
            xpNoNivel: 25,
            xpNecessarioNoNivel: 200,
            xpFaltante: 175,
            percentual: 13,
          },
          subiuDeNivel: true,
          nivelAnterior: 1,
          missoesConcluidas: [{ nome: 'Ritmo de estudo', recompensaXp: 70 }],
        },
      });
    });

    await page.goto('/aluno/quiz/responder?tema=Sistema%20Esquel%C3%A9tico&dificuldade=FACIL');
    await expect(page.getByText('Qual osso compõe o esqueleto axial?')).toBeVisible();

    // 1ª questão dispara conclusão da missão de responder/acertar questões.
    await page.getByRole('button', { name: /Esterno/ }).click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.locator('output')).toHaveText('Missão concluída: Aquecimento diário · +30 XP');

    // Avançar limpa o aviso anterior.
    await page.getByRole('button', { name: 'Próxima' }).click();
    await expect(page.locator('output')).toHaveCount(0);

    // Última questão -> concluir quiz dispara conclusão da missão CONCLUIR_QUIZZES.
    await page.getByRole('button', { name: /Cerebelo/ }).click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.getByRole('button', { name: 'Concluir quiz' }).click();

    await expect(page.locator('output')).toHaveText('Missão concluída: Ritmo de estudo · +70 XP');
  });

  test('CT-MD-UI-10: visitante sem autenticação é redirecionado para /login e professor para /professor/home', async ({
    page,
  }) => {
    // 1. Sem token: /aluno/missoes redireciona para /login.
    await page.goto('/aluno/missoes');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Missões diárias' })).toHaveCount(0);

    // 2. Professor autenticado: /aluno/missoes redireciona para /professor/home.
    await autenticarNaSessao(page, USUARIO_PROFESSOR);
    await page.goto('/aluno/missoes');
    await expect(page).toHaveURL(/\/professor\/home$/);
    await expect(page.getByRole('heading', { name: 'Missões diárias' })).toHaveCount(0);
  });
});
