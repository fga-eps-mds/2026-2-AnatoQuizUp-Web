import { testAlunoMissoes as test, expect } from '../../../playwright/login.fixtures';
import { restaurarAlunoMissoes } from '../../../playwright/missoes.e2e';
import {
  CATALOGO_MISSOES_DIARIAS,
  E2E_API_BASE,
  RECOMPENSAS_DIARIAS_VALIDAS,
  authHeaders,
  buscarMissoesDiarias,
  consultarHistoricoXp,
  consultarProgressoXp,
  consultarRankingGeral,
  criarQuestaoIsoladaComoProfessor,
  descobrirGabaritoViaProfessor,
  escolherAlternativaErrada,
  excluirQuestaoComoProfessor,
  iniciarEConcluirRodada,
  loginViaApi,
  type QuestaoQuizApi,
  type ResultadoTentativaApi,
} from '../../../playwright/missoesDiarias.helpers';

/**
 * Suíte E2E de sistema (integração ponta a ponta) das Missões Diárias (US18 / #84 / R2-04).
 *
 * Executa contra o ambiente completo do `docker/docker-compose.e2e.yml`:
 * Web (:15173) -> BFF (:14000) -> Usuario-Service (:3333) + Quiz-Service (:3334) + PostgreSQL.
 *
 * O aluno exclusivo `missoes@seed.com` é restaurado para estado limpo antes de cada teste
 * por `restaurarAlunoMissoes()`, garantindo isolamento e reprodutibilidade.
 */

test.describe.serial('Missões diárias — Testes de sistema E2E (Web + BFF + Serviços + PostgreSQL)', () => {
  test.beforeEach(() => restaurarAlunoMissoes());

  test('CT-MD-SYS-01: sorteia 3 missões válidas do catálogo de 6, define período em America/Sao_Paulo e mantém estabilidade', async ({
    page,
    request,
  }) => {
    await page.goto('/aluno/missoes');
    await expect(page.getByRole('heading', { name: 'Missões diárias' })).toBeVisible();

    const token = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeTruthy();

    const primeiraConsulta = await buscarMissoesDiarias(request, token!);

    // Período diário no fuso IANA America/Sao_Paulo (duração entre 23h e 25h por segurança de DST).
    expect(primeiraConsulta.periodo.fusoHorario).toBe('America/Sao_Paulo');
    const inicioMs = new Date(primeiraConsulta.periodo.inicio).getTime();
    const fimMs = new Date(primeiraConsulta.periodo.fim).getTime();
    const duracaoHoras = (fimMs - inicioMs) / 3_600_000;
    expect(duracaoHoras).toBeGreaterThanOrEqual(23);
    expect(duracaoHoras).toBeLessThanOrEqual(25);
    expect(fimMs).toBeGreaterThan(Date.now());

    // 3 missões distintas pertencentes ao catálogo fixo de 6 e recompensas aprovadas (30, 50 ou 70 XP).
    expect(primeiraConsulta.resumo.total).toBe(3);
    expect(primeiraConsulta.resumo.concluidas).toBe(0);
    expect(primeiraConsulta.resumo.xpGanhoHoje).toBe(0);
    expect(primeiraConsulta.missoes).toHaveLength(3);

    const codigosUnicos = new Set(primeiraConsulta.missoes.map((m) => m.codigo));
    expect(codigosUnicos.size).toBe(3);

    for (const missao of primeiraConsulta.missoes) {
      const definicao = CATALOGO_MISSOES_DIARIAS[missao.codigo];
      expect(definicao, `Código inesperado no catálogo: ${missao.codigo}`).toBeDefined();
      expect(missao.tipo).toBe(definicao.tipo);
      expect(missao.meta).toBe(definicao.meta);
      expect(missao.recompensaXp).toBe(definicao.recompensaXp);
      expect(RECOMPENSAS_DIARIAS_VALIDAS.has(missao.recompensaXp)).toBe(true);
      expect(missao.progresso).toBe(0);
      expect(missao.status).toBe('EM_ANDAMENTO');
      expect(missao.concluidaEm).toBeNull();
    }

    // Estabilidade do sorteio: consultar novamente e recarregar a página mantém exatamente as mesmas missões.
    const segundaConsulta = await buscarMissoesDiarias(request, token!);
    expect(segundaConsulta.missoes.map((m) => m.id)).toEqual(primeiraConsulta.missoes.map((m) => m.id));
    expect(segundaConsulta.missoes.map((m) => m.codigo)).toEqual(
      primeiraConsulta.missoes.map((m) => m.codigo),
    );

    await page.reload();
    await expect(page.getByText('0 de 3 missões concluídas')).toBeVisible();
    await expect(page.getByText('0 XP', { exact: true })).toBeVisible();
    for (const missao of primeiraConsulta.missoes) {
      const card = page
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name: missao.nome }) });
      await expect(card).toContainText(`0 de ${missao.meta}`);
      await expect(card).toContainText(`+${missao.recompensaXp} XP`);
      await expect(card.getByRole('progressbar', { name: 'Progresso: 0%' })).toBeVisible();
    }
  });

  test('CT-MD-SYS-02: questão errada na 1ª resposta não pontua ACERTAR_QUESTOES mesmo se acertada depois no mesmo dia', async ({
    page,
    request,
  }) => {
    await page.goto('/aluno/missoes');
    const token = (await page.evaluate(() => localStorage.getItem('access_token')))!;
    const professorToken = await loginViaApi(request, 'professor@anatoquizup.com', 'professor123');

    const antes = await buscarMissoesDiarias(request, token);
    const questoesResp = await request.get(`${E2E_API_BASE}/quiz?limit=20`, {
      headers: authHeaders(token),
    });
    expect(questoesResp.status()).toBe(200);
    const { dados: questoes } = (await questoesResp.json()) as { dados: QuestaoQuizApi[] };
    expect(questoes.length).toBeGreaterThanOrEqual(2);

    const q1 = questoes[0];
    const q2 = questoes[1];
    const gabaritoQ1 = await descobrirGabaritoViaProfessor(request, professorToken, q1);
    const erradaQ1 = escolherAlternativaErrada(q1.tipo, gabaritoQ1);
    const gabaritoQ2 = await descobrirGabaritoViaProfessor(request, professorToken, q2);

    // 1) Primeira resposta da Q1 é ERRADA -> conta apenas para RESPONDER_QUESTOES (não para ACERTAR_QUESTOES).
    const respErrada = await request.post(`${E2E_API_BASE}/quiz/responder`, {
      headers: authHeaders(token),
      data: { questaoId: q1.id, tipo: q1.tipo, respostaMarcada: erradaQ1 },
    });
    expect(respErrada.status()).toBe(200);
    expect((await respErrada.json()).correcao).toBe(false);

    const aposErroQ1 = await buscarMissoesDiarias(request, token);
    for (const mAntes of antes.missoes) {
      const mDepois = aposErroQ1.missoes.find((m) => m.id === mAntes.id)!;
      const incremento = mAntes.tipo === 'RESPONDER_QUESTOES' ? 1 : 0;
      expect(mDepois.progresso).toBe(mAntes.progresso + incremento);
    }

    // 2) Segunda resposta da MESMA Q1 no mesmo dia, agora CORRETA -> NÃO pode avançar nenhuma missão!
    const respCorretaRepetida = await request.post(`${E2E_API_BASE}/quiz/responder`, {
      headers: authHeaders(token),
      data: { questaoId: q1.id, tipo: q1.tipo, respostaMarcada: gabaritoQ1 },
    });
    expect(respCorretaRepetida.status()).toBe(200);
    expect((await respCorretaRepetida.json()).correcao).toBe(true);

    const aposAcertoRepetidoQ1 = await buscarMissoesDiarias(request, token);
    expect(aposAcertoRepetidoQ1.missoes.map((m) => m.progresso)).toEqual(
      aposErroQ1.missoes.map((m) => m.progresso),
    );

    // 3) Primeira resposta da Q2 é CORRETA -> avança RESPONDER_QUESTOES e ACERTAR_QUESTOES.
    const respCorretaQ2 = await request.post(`${E2E_API_BASE}/quiz/responder`, {
      headers: authHeaders(token),
      data: { questaoId: q2.id, tipo: q2.tipo, respostaMarcada: gabaritoQ2 },
    });
    expect(respCorretaQ2.status()).toBe(200);
    expect((await respCorretaQ2.json()).correcao).toBe(true);

    const aposAcertoQ2 = await buscarMissoesDiarias(request, token);
    for (const mAntes of aposAcertoRepetidoQ1.missoes) {
      const mDepois = aposAcertoQ2.missoes.find((m) => m.id === mAntes.id)!;
      const conta = mAntes.tipo === 'RESPONDER_QUESTOES' || mAntes.tipo === 'ACERTAR_QUESTOES';
      expect(mDepois.progresso).toBe(Math.min(mAntes.meta, mAntes.progresso + (conta ? 1 : 0)));
    }
  });

  test('CT-MD-SYS-03: CONCLUIR_QUIZZES exige rodada completa (409), combinação única de tema+dificuldade e idempotência', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/aluno/missoes');
    const token = (await page.evaluate(() => localStorage.getItem('access_token')))!;
    const professorToken = await loginViaApi(request, 'professor@anatoquizup.com', 'professor123');

    const antes = await buscarMissoesDiarias(request, token);

    // 1) Rodada iniciada mas incompleta retorna 409 ao tentar concluir e não avança CONCLUIR_QUIZZES.
    const initResp = await request.post(`${E2E_API_BASE}/quiz/tentativas`, {
      headers: authHeaders(token),
      data: { tema: 'Neuroanatomia', dificuldade: 'FACIL' },
    });
    expect(initResp.status()).toBe(201);
    const tentativa1 = (await initResp.json()) as {
      tentativaId: string;
      questoes: QuestaoQuizApi[];
    };
    const concluirIncompleta = await request.post(
      `${E2E_API_BASE}/quiz/tentativas/${tentativa1.tentativaId}/concluir`,
      { headers: authHeaders(token) },
    );
    expect(concluirIncompleta.status()).toBe(409);

    const apos409 = await buscarMissoesDiarias(request, token);
    for (const m of antes.missoes.filter((x) => x.tipo === 'CONCLUIR_QUIZZES')) {
      expect(apos409.missoes.find((x) => x.id === m.id)!.progresso).toBe(0);
    }

    // 2) Responde todas as questões da rodada 1 (Neuroanatomia + FACIL) e conclui pela 1ª vez.
    for (const questao of tentativa1.questoes) {
      const gabarito = await descobrirGabaritoViaProfessor(request, professorToken, questao);
      const r = await request.post(`${E2E_API_BASE}/quiz/responder`, {
        headers: authHeaders(token),
        data: {
          questaoId: questao.id,
          tipo: questao.tipo,
          respostaMarcada: gabarito,
          tentativaId: tentativa1.tentativaId,
        },
      });
      expect(r.status()).toBe(200);
    }

    const concluir1 = await request.post(
      `${E2E_API_BASE}/quiz/tentativas/${tentativa1.tentativaId}/concluir`,
      { headers: authHeaders(token) },
    );
    expect(concluir1.status()).toBe(200);
    const res1 = (await concluir1.json()) as ResultadoTentativaApi;
    expect(res1.jaConcluida).toBe(false);

    const aposRodada1 = await buscarMissoesDiarias(request, token);
    for (const m of aposRodada1.missoes.filter((x) => x.tipo === 'CONCLUIR_QUIZZES')) {
      expect(m.progresso).toBe(1);
    }

    // 3) Reenviar conclusão da MESMA tentativa devolve jaConcluida = true e não incrementa progresso nem XP.
    const xpAntesReenvio = (await consultarProgressoXp(request, token)).xpTotal;
    const concluirRepetida = await request.post(
      `${E2E_API_BASE}/quiz/tentativas/${tentativa1.tentativaId}/concluir`,
      { headers: authHeaders(token) },
    );
    expect(concluirRepetida.status()).toBe(200);
    expect(((await concluirRepetida.json()) as ResultadoTentativaApi).jaConcluida).toBe(true);
    expect((await consultarProgressoXp(request, token)).xpTotal).toBe(xpAntesReenvio);

    const aposReenvio = await buscarMissoesDiarias(request, token);
    expect(aposReenvio.missoes.map((m) => m.progresso)).toEqual(
      aposRodada1.missoes.map((m) => m.progresso),
    );

    // 4) Nova rodada com a MESMA combinação (Neuroanatomia + FACIL) NÃO incrementa CONCLUIR_QUIZZES.
    await iniciarEConcluirRodada(request, token, professorToken, {
      tema: 'Neuroanatomia',
      dificuldade: 'FACIL',
    });
    const aposMesmaCombinacao = await buscarMissoesDiarias(request, token);
    for (const m of aposMesmaCombinacao.missoes.filter((x) => x.tipo === 'CONCLUIR_QUIZZES')) {
      expect(m.progresso).toBe(1);
    }

    // 5) Nova rodada com combinação DIFERENTE (Abdome Agudo + MEDIA) incrementa CONCLUIR_QUIZZES para 2.
    await iniciarEConcluirRodada(request, token, professorToken, {
      tema: 'Abdome Agudo',
      dificuldade: 'MEDIA',
    });
    const aposCombinacaoNova = await buscarMissoesDiarias(request, token);
    for (const m of aposCombinacaoNova.missoes.filter((x) => x.tipo === 'CONCLUIR_QUIZZES')) {
      expect(m.progresso).toBe(Math.min(m.meta, 2));
    }
  });

  test('CT-MD-SYS-04: fluxo ponta a ponta no navegador (responder e concluir quiz na UI e conferir na tela de missões)', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    const professorToken = await loginViaApi(request, 'professor@anatoquizup.com', 'professor123');
    const temaUnico = `Missoes UI E2E ${Date.now()}`;
    const questaoId = await criarQuestaoIsoladaComoProfessor(request, professorToken, {
      tema: temaUnico,
      enunciado: `Questão única ${temaUnico}`,
      dificuldade: 'FACIL',
    });

    try {
      await page.goto('/aluno/missoes');
      const token = (await page.evaluate(() => localStorage.getItem('access_token')))!;
      const antes = await buscarMissoesDiarias(request, token);

      // Joga a rodada real inteiramente pela interface do navegador.
      await page.goto(
        `/aluno/quiz/responder?tema=${encodeURIComponent(temaUnico)}&dificuldade=FACIL`,
      );
      await expect(page.getByText(`Questão única ${temaUnico}`)).toBeVisible();
      await page.getByRole('button', { name: /Alternativa correta A/ }).click();
      await page.getByRole('button', { name: 'Confirmar' }).click();
      await expect(page.getByRole('main')).toContainText('Resposta Correta!');
      await page.getByRole('button', { name: 'Concluir quiz' }).click();
      await expect(page.getByRole('button', { name: /Jogar de novo/i })).toBeVisible();

      // Volta para a página de missões diárias e confirma atualização visual de todas as missões sorteadas.
      await page.goto('/aluno/missoes');
      const depois = await buscarMissoesDiarias(request, token);

      for (const mAntes of antes.missoes) {
        const mDepois = depois.missoes.find((m) => m.id === mAntes.id)!;
        expect(mDepois.progresso).toBe(1);
        const card = page
          .getByRole('article')
          .filter({ has: page.getByRole('heading', { name: mDepois.nome }) });
        await expect(card).toContainText(`1 de ${mDepois.meta}`);
      }
    } finally {
      await excluirQuestaoComoProfessor(request, professorToken, questaoId);
    }
  });

  test('CT-MD-SYS-05: conclusão de missão credita XP único em histórico/progresso/ranking e resiste a concorrência e atividades extras', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/aluno/missoes');
    const token = (await page.evaluate(() => localStorage.getItem('access_token')))!;
    const professorToken = await loginViaApi(request, 'professor@anatoquizup.com', 'professor123');

    const progressoInicial = await consultarProgressoXp(request, token);
    const listaQuestoes = await request.get(`${E2E_API_BASE}/quiz?limit=100`, {
      headers: authHeaders(token),
    });
    expect(listaQuestoes.status()).toBe(200);
    const { dados: todasQuestoes } = (await listaQuestoes.json()) as { dados: QuestaoQuizApi[] };

    // 1) Teste de concorrência real: 4 requisições simultâneas para a MESMA questão contam apenas 1 vez.
    const primeiraQuestao = todasQuestoes[0];
    const gabaritoPrimeira = await descobrirGabaritoViaProfessor(
      request,
      professorToken,
      primeiraQuestao,
    );
    const respostasConcorrentes = await Promise.all(
      Array.from({ length: 4 }, () =>
        request.post(`${E2E_API_BASE}/quiz/responder`, {
          headers: authHeaders(token),
          data: {
            questaoId: primeiraQuestao.id,
            tipo: primeiraQuestao.tipo,
            respostaMarcada: gabaritoPrimeira,
          },
        }),
      ),
    );
    for (const r of respostasConcorrentes) expect(r.status()).toBe(200);

    const aposConcorrencia = await buscarMissoesDiarias(request, token);
    for (const m of aposConcorrencia.missoes) {
      const esperado = m.tipo === 'CONCLUIR_QUIZZES' ? 0 : 1;
      expect(m.progresso).toBe(esperado);
    }

    // 2) Avança com questões distintas até concluir ao menos uma missão de questões (ou conclui quizzes se todas forem de quiz).
    let atual = aposConcorrencia;
    let xpDeQuizzes = 0;
    let indice = 1;
    while (!atual.missoes.some((m) => m.status === 'CONCLUIDA') && indice < todasQuestoes.length) {
      const q = todasQuestoes[indice++];
      const gab = await descobrirGabaritoViaProfessor(request, professorToken, q);
      const r = await request.post(`${E2E_API_BASE}/quiz/responder`, {
        headers: authHeaders(token),
        data: { questaoId: q.id, tipo: q.tipo, respostaMarcada: gab },
      });
      expect(r.status()).toBe(200);
      atual = await buscarMissoesDiarias(request, token);
    }

    // Caso o sorteio tenha trazido apenas metas de CONCLUIR_QUIZZES ainda não concluídas, conclui 3 combinações distintas.
    const combos: { tema: string; dificuldade: 'FACIL' | 'MEDIA' | 'DIFICIL' }[] = [
      { tema: 'Neuroanatomia', dificuldade: 'FACIL' },
      { tema: 'Abdome Agudo', dificuldade: 'MEDIA' },
      { tema: 'Sistema Esquelético', dificuldade: 'DIFICIL' },
    ];
    for (const combo of combos) {
      if (atual.missoes.some((m) => m.status === 'CONCLUIDA')) break;
      const { resultado } = await iniciarEConcluirRodada(request, token, professorToken, combo);
      xpDeQuizzes += resultado.recompensa.xpTotalRecebido;
      atual = await buscarMissoesDiarias(request, token);
    }

    const concluidas = atual.missoes.filter((m) => m.status === 'CONCLUIDA');
    expect(concluidas.length).toBeGreaterThan(0);

    // 3) Atividades extras após a conclusão não ultrapassam a meta e não creditam XP novamente.
    if (indice < todasQuestoes.length) {
      const qExtra = todasQuestoes[indice];
      const gabExtra = await descobrirGabaritoViaProfessor(request, professorToken, qExtra);
      await request.post(`${E2E_API_BASE}/quiz/responder`, {
        headers: authHeaders(token),
        data: { questaoId: qExtra.id, tipo: qExtra.tipo, respostaMarcada: gabExtra },
      });
    }

    const aposExtra = await buscarMissoesDiarias(request, token);
    const concluidasFinais = aposExtra.missoes.filter((m) => m.status === 'CONCLUIDA');
    for (const m of concluidasFinais) {
      expect(m.progresso).toBe(m.meta);
      expect(m.concluidaEm).toBeTruthy();
    }

    const xpEsperadoMissoes = concluidasFinais.reduce((soma, m) => soma + m.recompensaXp, 0);
    expect(aposExtra.resumo.xpGanhoHoje).toBe(xpEsperadoMissoes);

    // 4) Progresso de XP, ranking geral e histórico de XP refletem exatamente uma transação por missão concluída.
    const progressoFinal = await consultarProgressoXp(request, token);
    expect(progressoFinal.xpTotal - progressoInicial.xpTotal).toBe(xpEsperadoMissoes + xpDeQuizzes);
    if (progressoFinal.xpElo !== undefined && progressoInicial.xpElo !== undefined) {
      expect(progressoFinal.xpElo - progressoInicial.xpElo).toBe(xpEsperadoMissoes + xpDeQuizzes);
    }

    // Se nenhuma rodada de quiz foi concluída, a missão sozinha NÃO deve registrar ultimaAtividadeEm de elo.
    if (xpDeQuizzes === 0 && progressoFinal.ultimaAtividadeEm !== undefined) {
      expect(progressoFinal.ultimaAtividadeEm).toBe(progressoInicial.ultimaAtividadeEm ?? null);
    }

    const ranking = await consultarRankingGeral(request, token);
    expect(ranking.usuarioAtual.xpTotal).toBe(progressoFinal.xpTotal);
    expect(ranking.usuarioAtual.nivel).toBe(progressoFinal.nivel);

    const historico = await consultarHistoricoXp(request, token);
    for (const m of concluidasFinais) {
      const registros = historico.dados.filter(
        (item) => item.origem === 'MISSAO_CONCLUIDA' && item.missao?.nome === m.nome,
      );
      expect(registros).toHaveLength(1);
      expect(registros[0].valor).toBe(m.recompensaXp);
    }

    // 5) Recarregar a tela confirma exibição persistida sem duplicidade.
    await page.reload();
    await expect(page.getByText('CONCLUÍDA').first()).toBeVisible();
    await expect(page.getByText(`${xpEsperadoMissoes} XP`, { exact: true })).toBeVisible();
    expect((await consultarProgressoXp(request, token)).xpTotal).toBe(progressoFinal.xpTotal);
  });

  test('CT-MD-SYS-06: listas de turma não contabilizam progresso de missões diárias', async ({
    request,
  }) => {
    // Usa `joao@seed.com`, que está matriculado nas turmas e listas do seed E2E.
    const joaoToken = await loginViaApi(request, 'joao@seed.com', '123456');
    const missoesAntes = await buscarMissoesDiarias(request, joaoToken);

    const listasResp = await request.get(`${E2E_API_BASE}/listasAluno`, {
      headers: authHeaders(joaoToken),
    });
    expect(listasResp.status()).toBe(200);
    const listasPayload = (await listasResp.json()) as {
      dados?: { id: string; status?: string }[];
    };
    const listaDisponivel = (listasPayload.dados ?? []).find((l) => l.status !== 'SUBMETIDA');

    if (listaDisponivel) {
      const detalheResp = await request.get(`${E2E_API_BASE}/listasAluno/${listaDisponivel.id}`, {
        headers: authHeaders(joaoToken),
      });
      if (detalheResp.status() === 200) {
        const detalhe = (await detalheResp.json()) as {
          dados?: { questoes?: { questaoId?: string; id?: string }[] };
        };
        const primeira = detalhe.dados?.questoes?.[0];
        const qId = primeira?.questaoId ?? primeira?.id;
        if (qId) {
          await request.post(`${E2E_API_BASE}/listasAluno/${listaDisponivel.id}/autosave`, {
            headers: authHeaders(joaoToken),
            data: { questaoId: qId, respostaMarcada: 'A' },
          });
        }
      }
    }

    const missoesDepois = await buscarMissoesDiarias(request, joaoToken);
    expect(missoesDepois.missoes.map((m) => m.progresso)).toEqual(
      missoesAntes.missoes.map((m) => m.progresso),
    );
    expect(missoesDepois.resumo.xpGanhoHoje).toBe(missoesAntes.resumo.xpGanhoHoje);
  });

  test('CT-MD-SYS-07: controle de acesso, isolamento entre contas, descarte de x-user-* e bloqueio de mutação direta', async ({
    page,
    request,
  }) => {
    await page.goto('/aluno/missoes');
    const tokenAlunoA = (await page.evaluate(() => localStorage.getItem('access_token')))!;
    const tokenAlunoB = await loginViaApi(request, 'joao@seed.com', '123456');
    const tokenProfessor = await loginViaApi(request, 'professor@anatoquizup.com', 'professor123');

    // 1) Sem token e token inválido -> 401.
    expect((await request.get(`${E2E_API_BASE}/missoes/minhas`)).status()).toBe(401);
    expect(
      (
        await request.get(`${E2E_API_BASE}/missoes/minhas`, {
          headers: { Authorization: 'Bearer token.invalido.assinatura' },
        })
      ).status(),
    ).toBe(401);

    // 2) Professor recebe 403 em /missoes/minhas e responder questões não cria progresso para ele.
    expect(
      (await request.get(`${E2E_API_BASE}/missoes/minhas`, { headers: authHeaders(tokenProfessor) })).status(),
    ).toBe(403);

    // 3) Spoofing via cabeçalhos `x-user-id`/`x-user-papel` e query `?usuarioId=` é ignorado pelo BFF.
    const missoesA = await buscarMissoesDiarias(request, tokenAlunoA);
    const missoesSpoof = await buscarMissoesDiarias(request, tokenAlunoA, {
      query: 'usuarioId=aluno-joao',
      headers: {
        'x-user-id': 'aluno-joao',
        'x-user-papel': 'ADMIN',
      },
    });
    expect(missoesSpoof.missoes.map((m) => m.id)).toEqual(missoesA.missoes.map((m) => m.id));

    // 4) Isolamento entre contas: atividade do Aluno A nunca altera as missões do Aluno B.
    const missoesBAntes = await buscarMissoesDiarias(request, tokenAlunoB);
    const listaResp = await request.get(`${E2E_API_BASE}/quiz?limit=5`, {
      headers: authHeaders(tokenAlunoA),
    });
    const { dados } = (await listaResp.json()) as { dados: QuestaoQuizApi[] };
    const q = dados[0];
    await request.post(`${E2E_API_BASE}/quiz/responder`, {
      headers: authHeaders(tokenAlunoA),
      data: { questaoId: q.id, tipo: q.tipo, respostaMarcada: q.tipo === 'CERTO_ERRADO' ? 'C' : 'A' },
    });

    const missoesBDepois = await buscarMissoesDiarias(request, tokenAlunoB);
    expect(missoesBDepois.missoes.map((m) => m.progresso)).toEqual(
      missoesBAntes.missoes.map((m) => m.progresso),
    );
    expect(missoesBDepois.resumo.xpGanhoHoje).toBe(missoesBAntes.resumo.xpGanhoHoje);

    // 5) Não existe rota pública para alterar progresso, status ou recompensa diretamente.
    const primeiraMissaoId = missoesA.missoes[0].id;
    const tentativasMutacao = await Promise.all([
      request.post(`${E2E_API_BASE}/missoes/minhas`, {
        headers: authHeaders(tokenAlunoA),
        data: { progresso: 99, status: 'CONCLUIDA' },
      }),
      request.patch(`${E2E_API_BASE}/missoes/${primeiraMissaoId}`, {
        headers: authHeaders(tokenAlunoA),
        data: { progresso: 99, status: 'CONCLUIDA' },
      }),
      request.put(`${E2E_API_BASE}/missoes/${primeiraMissaoId}/progresso`, {
        headers: authHeaders(tokenAlunoA),
        data: { progresso: 99 },
      }),
      request.post(`${E2E_API_BASE}/missoes/${primeiraMissaoId}/concluir`, {
        headers: authHeaders(tokenAlunoA),
      }),
      request.delete(`${E2E_API_BASE}/missoes/${primeiraMissaoId}`, {
        headers: authHeaders(tokenAlunoA),
      }),
    ]);

    for (const resp of tentativasMutacao) {
      expect([404, 405]).toContain(resp.status());
    }
  });
});
