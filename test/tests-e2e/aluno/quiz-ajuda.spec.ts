import { testAluno as test, expect, type Page } from '../../../playwright/login.fixtures';

// E2E da US26.2 (Doc#341): o modal de Ajuda do quiz mostra so o desempenho (% de
// acerto/erro) e o "saiba mais" da questao atual - sem dica por IA nem chat. Os
// dados vem de GET /quiz/questoes/:id/ajuda (BFF -> Quiz-Service). Cada teste cria
// sua(s) propria(s) questao(oes) com um tema unico via API (autenticado como
// professor), pra isolar o sorteio do quiz e nao depender do seed compartilhado.

const API_BASE = 'http://localhost:14000/api/v1';

const loginComoProfessor = async (page: Page): Promise<string> => {
  const resposta = await page.request.post(`${API_BASE}/autenticacao/login`, {
    data: { email: 'professor@anatoquizup.com', senha: 'professor123' },
  });
  const corpo = await resposta.json();
  return corpo.dados.accessToken as string;
};

// Cria uma questao de multipla escolha com tema unico. O endpoint exige saibaMais
// nao vazio (schemaCriarQuestao do Quiz-Service) - por isso nao da pra criar, via
// API publica, uma questao sem saiba mais (ver teste "sem saibaMais" mais abaixo).
const criarQuestao = async (
  page: Page,
  token: string,
  opcoes: { tema: string; enunciado: string; saibaMais: string },
): Promise<string> => {
  const resposta = await page.request.post(`${API_BASE}/questoes`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      tema: opcoes.tema,
      enunciado: opcoes.enunciado,
      tipo: 'MULTIPLA_ESCOLHA',
      dificuldade: 'FACIL',
      alternativaCorreta: 'A',
      saibaMais: opcoes.saibaMais,
      'alternativas[A]': 'Alternativa correta',
      'alternativas[B]': 'Alternativa errada B',
      'alternativas[C]': 'Alternativa errada C',
      'alternativas[D]': 'Alternativa errada D',
      'alternativas[E]': 'Alternativa errada E',
    },
  });
  const corpo = await resposta.json();
  if (!resposta.ok()) throw new Error(`Falha ao criar questão de teste: ${JSON.stringify(corpo)}`);
  return corpo.dados.id as string;
};

const excluirQuestao = async (page: Page, token: string, id: string) => {
  await page.request.delete(`${API_BASE}/questoes/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
};

// Inicia uma tentativa filtrada pelo tema (o professor tambem pode responder quiz)
// e responde a 1a questao do sorteio, so pra gerar uma resolucao registrada.
const gerarUmaResposta = async (
  page: Page,
  token: string,
  opcoes: { tema: string; questaoId: string; respostaMarcada: 'A' | 'B' },
) => {
  const tentativa = await page.request.post(`${API_BASE}/quiz/tentativas`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { tema: opcoes.tema },
  });
  const corpoTentativa = await tentativa.json();

  await page.request.post(`${API_BASE}/quiz/responder`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      questaoId: opcoes.questaoId,
      tipo: 'MULTIPLA_ESCOLHA',
      respostaMarcada: opcoes.respostaMarcada,
      tentativaId: corpoTentativa.tentativaId,
    },
  });
};

// Nenhuma chamada a /ia/dica ou /ia/perguntar deve sair do browser (a dica por IA e
// o chat livre nao fazem mais parte do modal de Ajuda, so o endpoint de desempenho).
const monitorarChamadasIA = (page: Page) => {
  const chamadas: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/ia/dica') || url.includes('/ia/perguntar')) chamadas.push(url);
  });
  return chamadas;
};

test.describe('Modal de Ajuda do quiz (desempenho da questão + saiba mais)', () => {
  test('mostra a % de acerto/erro (somando 100%) e o saiba mais, sem dica por IA nem chat', async ({
    page,
  }) => {
    const tema = `Ajuda E2E ${Date.now()}`;
    const saibaMais = 'O fêmur é o osso mais longo do corpo humano.';
    const token = await loginComoProfessor(page);
    const questaoId = await criarQuestao(page, token, { tema, enunciado: `Pergunta ${tema}`, saibaMais });

    // 1 acerto + 1 erro -> 50% de acerto, 50% de erro.
    await gerarUmaResposta(page, token, { tema, questaoId, respostaMarcada: 'A' });
    await gerarUmaResposta(page, token, { tema, questaoId, respostaMarcada: 'B' });

    const chamadasIA = monitorarChamadasIA(page);

    await page.goto(`/aluno/quiz/responder?tema=${encodeURIComponent(tema)}`);
    await expect(page.getByText(`Pergunta ${tema}`)).toBeVisible();

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await expect(page.getByText(/^\d+% de acerto · \d+% de erro$/)).toBeVisible();
    const textoPercentual = await page.getByText(/^\d+% de acerto · \d+% de erro$/).textContent();
    // Acerto e erro sao arredondados separadamente (Math.round) no Quiz-Service,
    // entao a soma pode ficar em 99/100/101 - tolera essa margem de 1.
    const [, acerto, erro] = textoPercentual?.match(/^(\d+)% de acerto · (\d+)% de erro$/) ?? [];
    expect(Math.abs(Number(acerto) + Number(erro) - 100)).toBeLessThanOrEqual(1);

    await expect(page.getByText(saibaMais)).toBeVisible();

    await expect(page.getByPlaceholder('Pergunte algo sobre o conteudo...')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviar pergunta' })).toHaveCount(0);
    await expect(page.getByText(/aluno ainda nao tem historico suficiente/i)).toHaveCount(0);

    await page.getByRole('button', { name: 'Fechar ajuda' }).click();
    expect(chamadasIA).toEqual([]);

    await excluirQuestao(page, token, questaoId);
  });

  test('questão sem respostas mostra um texto claro (não 0%); depois de responder, o desempenho é atualizado', async ({
    page,
  }) => {
    const tema = `Ajuda E2E Sem Respostas ${Date.now()}`;
    const token = await loginComoProfessor(page);
    const questaoId = await criarQuestao(page, token, {
      tema,
      enunciado: `Pergunta ${tema}`,
      saibaMais: 'Saiba mais de teste.',
    });

    await page.goto(`/aluno/quiz/responder?tema=${encodeURIComponent(tema)}`);
    await expect(page.getByText(`Pergunta ${tema}`)).toBeVisible();

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(
      page.getByText('Ainda não há respostas suficientes para calcular o desempenho desta questão.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Fechar ajuda' }).click();

    // Responde a questao (corretamente) e confere que o desempenho reflete essa resposta.
    await page.getByRole('button', { name: /Alternativa correta/ }).click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByRole('main')).toContainText(/Resposta Correta!/);

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByText('100% de acerto · 0% de erro')).toBeVisible();

    await excluirQuestao(page, token, questaoId);
  });

  // A API exige saibaMais nao vazio na criacao (schemaCriarQuestao do Quiz-Service),
  // entao nao ha como preparar esse cenario via API publica. Precisa de uma questao
  // seed no ambiente e2e do Quiz-Service com saibaMais nulo - pedido ja repassado
  // a god/agente quiz; destravar este teste quando essa fixture existir.
  test.skip('questão sem saiba mais mostra o aviso definido', () => {});

  test('trocar de questão (Próxima) e reabrir Ajuda mostra os dados da nova questão', async ({ page }) => {
    const tema = `Ajuda E2E Troca ${Date.now()}`;
    const token = await loginComoProfessor(page);
    const enunciado1 = `Pergunta 1 ${tema}`;
    const enunciado2 = `Pergunta 2 ${tema}`;
    const saibaMaisPorEnunciado: Record<string, string> = {
      [enunciado1]: 'Saiba mais da primeira questão.',
      [enunciado2]: 'Saiba mais da segunda questão.',
    };

    const questaoId1 = await criarQuestao(page, token, {
      tema,
      enunciado: enunciado1,
      saibaMais: saibaMaisPorEnunciado[enunciado1],
    });
    const questaoId2 = await criarQuestao(page, token, {
      tema,
      enunciado: enunciado2,
      saibaMais: saibaMaisPorEnunciado[enunciado2],
    });

    await page.goto(`/aluno/quiz/responder?tema=${encodeURIComponent(tema)}`);

    // A ordem do sorteio nao e garantida: identifica a questao atual pelo enunciado,
    // esperando o carregamento da rodada (expect faz polling, ao contrario de isVisible()).
    const lerEnunciadoAtual = async () => {
      await expect(page.getByText(enunciado1).or(page.getByText(enunciado2))).toBeVisible();
      return (await page.getByText(enunciado1).isVisible()) ? enunciado1 : enunciado2;
    };

    const primeiroEnunciado = await lerEnunciadoAtual();
    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByText(saibaMaisPorEnunciado[primeiroEnunciado])).toBeVisible();
    await page.getByRole('button', { name: 'Fechar ajuda' }).click();

    await page.getByRole('button', { name: /Alternativa correta/ }).click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.getByRole('button', { name: 'Próxima' }).click();

    const segundoEnunciado = await lerEnunciadoAtual();
    expect(segundoEnunciado).not.toBe(primeiroEnunciado);

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByText(saibaMaisPorEnunciado[segundoEnunciado])).toBeVisible();
    await expect(page.getByText(saibaMaisPorEnunciado[primeiroEnunciado])).not.toBeVisible();

    await excluirQuestao(page, token, questaoId1);
    await excluirQuestao(page, token, questaoId2);
  });

  test('fechar o modal (botão Fechar e tecla Esc) volta ao quiz sem perder a alternativa marcada', async ({
    page,
  }) => {
    const tema = `Ajuda E2E Fechar ${Date.now()}`;
    const token = await loginComoProfessor(page);
    const questaoId = await criarQuestao(page, token, {
      tema,
      enunciado: `Pergunta ${tema}`,
      saibaMais: 'Saiba mais de teste.',
    });

    await page.goto(`/aluno/quiz/responder?tema=${encodeURIComponent(tema)}`);
    await expect(page.getByText(`Pergunta ${tema}`)).toBeVisible();

    // Marca a alternativa errada B (nao a correta A) antes de abrir a ajuda, pra
    // provar que a selecao sobrevive - se tivesse se perdido, "Confirmar" sem
    // nenhuma alternativa selecionada ficaria desabilitado.
    await page.getByRole('button', { name: /Alternativa errada B/ }).click();

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar ajuda' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Ajuda' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByRole('main')).toContainText(/Resposta Incorreta!/);

    await excluirQuestao(page, token, questaoId);
  });
});
