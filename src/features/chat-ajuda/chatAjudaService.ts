// Servico do chat de ajuda: desempenho (percentual de acerto/erro) e o "saiba
// mais" da questao atual do quiz - ver fga-eps-mds/2026-2-AnatoQuizUp-Doc#341.
import { httpClient } from '../../shared/api/httpClient';
import { extractErrorMessage } from '../manage-questions/model/questionService';

const QUIZ_ENDPOINT = '/quiz';

// Resposta de GET /quiz/questoes/:id/ajuda. Percentuais vem null quando a
// questao ainda nao tem nenhuma resposta registrada; saibaMais vem null
// quando a questao nao tem esse campo cadastrado.
export type AjudaQuestao = {
  questaoId: string;
  totalRespostas: number;
  percentualAcerto: number | null;
  percentualErro: number | null;
  saibaMais: string | null;
};

// GET /quiz/questoes/:id/ajuda — desempenho agregado e saiba mais da questao.
export const buscarAjudaQuestao = async (questaoId: string): Promise<AjudaQuestao> => {
  try {
    const { data } = await httpClient.get<AjudaQuestao>(`${QUIZ_ENDPOINT}/questoes/${questaoId}/ajuda`);

    return data;
  } catch (error) {
    throw new Error(extractErrorMessage(error));
  }
};
