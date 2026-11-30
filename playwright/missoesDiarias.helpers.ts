import { expect, type APIRequestContext } from '@playwright/test';

export const E2E_API_BASE = process.env.E2E_BFF_URL ?? 'http://localhost:14000/api/v1';

export type TipoMissaoDiaria = 'RESPONDER_QUESTOES' | 'ACERTAR_QUESTOES' | 'CONCLUIR_QUIZZES';

export type MissaoDiaria = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string;
  tipo: TipoMissaoDiaria;
  meta: number;
  progresso: number;
  recompensaXp: number;
  status: 'EM_ANDAMENTO' | 'CONCLUIDA';
  concluidaEm: string | null;
};

export type RespostaMissoesDiarias = {
  periodo: {
    inicio: string;
    fim: string;
    fusoHorario: string;
  };
  periodicidade?: 'DIARIA' | 'SEMANAL';
  missoes: MissaoDiaria[];
  resumo: {
    concluidas: number;
    total: number;
    xpGanhoHoje: number;
    xpGanhoNoPeriodo?: number;
  };
};

export type QuestaoQuizApi = {
  id: string;
  tipo: 'MULTIPLA_ESCOLHA' | 'CERTO_ERRADO';
  dificuldade?: 'FACIL' | 'MEDIA' | 'DIFICIL';
  enunciado?: string;
};

export type TentativaIniciadaApi = {
  tentativaId: string;
  totalQuestoes: number;
  questoes: QuestaoQuizApi[];
};

export type RespostaQuizApi = {
  correcao: boolean;
  respostaCorreta: string;
  missoesConcluidas?: { nome: string; recompensaXp: number }[];
  conquistasDesbloqueadas?: unknown[];
};

export type ResultadoTentativaApi = {
  tentativaId: string;
  tema: string | null;
  dificuldade: string | null;
  totalQuestoes: number;
  totalAcertos: number;
  jaConcluida: boolean;
  recompensa: {
    xpBase: number;
    bonusDesempenho: number;
    bonusPowerUp: number;
    xpTotalRecebido: number;
  };
  progresso: {
    xpTotal: number;
    xpElo?: number;
    nivel: number;
  };
  missoesConcluidas?: { nome: string; recompensaXp: number }[];
};

export type ProgressoXpApi = {
  xpTotal: number;
  xpElo?: number;
  nivel: number;
  ultimaAtividadeEm?: string | null;
};

export type HistoricoXpApi = {
  dados: {
    id: string;
    data: string;
    origem: 'QUIZ_CONCLUIDO' | 'MISSAO_CONCLUIDA';
    valor: number;
    missao?: { codigo: string; nome: string } | null;
  }[];
};

export type RankingGeralApi = {
  usuarioAtual: {
    xpTotal: number;
    nivel: number;
  };
};

// Catálogo fixo das 6 missões diárias aprovadas pelo PO e inseridas pela migration
// `20261022120000_missoes_diarias` do Quiz-Service.
export const CATALOGO_MISSOES_DIARIAS: Record<
  string,
  { tipo: TipoMissaoDiaria; meta: number; recompensaXp: 30 | 50 | 70 }
> = {
  AQUECIMENTO_DIARIO: { tipo: 'RESPONDER_QUESTOES', meta: 5, recompensaXp: 30 },
  PRATICA_DIARIA: { tipo: 'RESPONDER_QUESTOES', meta: 10, recompensaXp: 50 },
  BONS_ACERTOS: { tipo: 'ACERTAR_QUESTOES', meta: 5, recompensaXp: 30 },
  PRECISAO_ANATOMICA: { tipo: 'ACERTAR_QUESTOES', meta: 8, recompensaXp: 50 },
  VARIEDADE_ESTUDO: { tipo: 'CONCLUIR_QUIZZES', meta: 2, recompensaXp: 50 },
  RITMO_ESTUDO: { tipo: 'CONCLUIR_QUIZZES', meta: 3, recompensaXp: 70 },
};

export const RECOMPENSAS_DIARIAS_VALIDAS = new Set([30, 50, 70]);

export const authHeaders = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function loginViaApi(
  request: APIRequestContext,
  email: string,
  senha: string,
): Promise<string> {
  const response = await request.post(`${E2E_API_BASE}/autenticacao/login`, {
    data: { email, senha },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { dados: { accessToken: string } };
  expect(body.dados.accessToken).toBeTruthy();
  return body.dados.accessToken;
}

export async function buscarMissoesDiarias(
  request: APIRequestContext,
  token: string,
  extra?: { query?: string; headers?: Record<string, string> },
): Promise<RespostaMissoesDiarias> {
  const sufixo = extra?.query ? `?${extra.query}` : '';
  const response = await request.get(`${E2E_API_BASE}/missoes/minhas${sufixo}`, {
    headers: { ...authHeaders(token), ...(extra?.headers ?? {}) },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as RespostaMissoesDiarias;
}

export async function consultarProgressoXp(
  request: APIRequestContext,
  token: string,
): Promise<ProgressoXpApi> {
  const response = await request.get(`${E2E_API_BASE}/quiz/progresso`, {
    headers: authHeaders(token),
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as ProgressoXpApi;
}

export async function consultarHistoricoXp(
  request: APIRequestContext,
  token: string,
): Promise<HistoricoXpApi> {
  const response = await request.get(`${E2E_API_BASE}/quiz/xp/historico?limit=100`, {
    headers: authHeaders(token),
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as HistoricoXpApi;
}

export async function consultarRankingGeral(
  request: APIRequestContext,
  token: string,
): Promise<RankingGeralApi> {
  const response = await request.get(`${E2E_API_BASE}/ranking/geral`, {
    headers: authHeaders(token),
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as RankingGeralApi;
}

export function escolherAlternativaErrada(tipo: QuestaoQuizApi['tipo'], respostaCorreta: string): string {
  if (tipo === 'CERTO_ERRADO') {
    return respostaCorreta === 'C' ? 'E' : 'C';
  }
  const opcoes = ['A', 'B', 'C', 'D', 'E'];
  return opcoes.find((letra) => letra !== respostaCorreta) ?? 'B';
}

/**
 * Descobre o gabarito de uma questão respondendo como professor (papel que não participa
 * das missões nem recebe XP), garantindo testes determinísticos sobre questões reais do seed.
 */
export async function descobrirGabaritoViaProfessor(
  request: APIRequestContext,
  professorToken: string,
  questao: QuestaoQuizApi,
): Promise<string> {
  const sondagem = await request.post(`${E2E_API_BASE}/quiz/responder`, {
    headers: authHeaders(professorToken),
    data: {
      questaoId: questao.id,
      tipo: questao.tipo,
      respostaMarcada: questao.tipo === 'CERTO_ERRADO' ? 'C' : 'A',
    },
  });
  expect(sondagem.status()).toBe(200);
  const body = (await sondagem.json()) as RespostaQuizApi;
  expect(body.respostaCorreta).toBeTruthy();
  return body.respostaCorreta;
}

export async function criarQuestaoIsoladaComoProfessor(
  request: APIRequestContext,
  professorToken: string,
  opcoes: { tema: string; enunciado: string; dificuldade?: 'FACIL' | 'MEDIA' | 'DIFICIL' },
): Promise<string> {
  const response = await request.post(`${E2E_API_BASE}/questoes`, {
    headers: authHeaders(professorToken),
    multipart: {
      tema: opcoes.tema,
      enunciado: opcoes.enunciado,
      tipo: 'MULTIPLA_ESCOLHA',
      dificuldade: opcoes.dificuldade ?? 'FACIL',
      alternativaCorreta: 'A',
      saibaMais: 'Explicação gerada para validação E2E de missões diárias.',
      'alternativas[A]': 'Alternativa correta A',
      'alternativas[B]': 'Alternativa incorreta B',
      'alternativas[C]': 'Alternativa incorreta C',
      'alternativas[D]': 'Alternativa incorreta D',
      'alternativas[E]': 'Alternativa incorreta E',
    },
  });
  const body = (await response.json()) as { dados?: { id: string } };
  if (!response.ok() || !body.dados?.id) {
    throw new Error(`Falha ao criar questão E2E: ${response.status()} ${JSON.stringify(body)}`);
  }
  return body.dados.id;
}

export async function excluirQuestaoComoProfessor(
  request: APIRequestContext,
  professorToken: string,
  questaoId: string,
): Promise<void> {
  await request.delete(`${E2E_API_BASE}/questoes/${questaoId}`, {
    headers: authHeaders(professorToken),
  });
}

export async function iniciarEConcluirRodada(
  request: APIRequestContext,
  alunoToken: string,
  professorToken: string,
  filtros: { tema?: string; dificuldade?: 'FACIL' | 'MEDIA' | 'DIFICIL' },
): Promise<{ tentativa: TentativaIniciadaApi; resultado: ResultadoTentativaApi }> {
  const initResp = await request.post(`${E2E_API_BASE}/quiz/tentativas`, {
    headers: authHeaders(alunoToken),
    data: {
      ...(filtros.tema ? { tema: filtros.tema } : {}),
      ...(filtros.dificuldade ? { dificuldade: filtros.dificuldade } : {}),
    },
  });
  expect(initResp.status()).toBe(201);
  const tentativa = (await initResp.json()) as TentativaIniciadaApi;
  expect(tentativa.questoes.length).toBeGreaterThan(0);

  for (const questao of tentativa.questoes) {
    const gabarito = await descobrirGabaritoViaProfessor(request, professorToken, questao);
    const resp = await request.post(`${E2E_API_BASE}/quiz/responder`, {
      headers: authHeaders(alunoToken),
      data: {
        questaoId: questao.id,
        tipo: questao.tipo,
        respostaMarcada: gabarito,
        tentativaId: tentativa.tentativaId,
      },
    });
    expect(resp.status()).toBe(200);
  }

  const concluirResp = await request.post(
    `${E2E_API_BASE}/quiz/tentativas/${tentativa.tentativaId}/concluir`,
    { headers: authHeaders(alunoToken) },
  );
  expect(concluirResp.status()).toBe(200);
  const resultado = (await concluirResp.json()) as ResultadoTentativaApi;
  return { tentativa, resultado };
}
