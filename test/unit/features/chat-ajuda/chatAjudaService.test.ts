jest.mock('../../../../src/shared/api/httpClient', () => ({
  httpClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock('../../../../src/features/manage-questions/model/questionService', () => ({
  extractErrorMessage: jest.fn(() => 'Erro simulado pelo mock'),
}));

import { buscarAjudaQuestao } from '../../../../src/features/chat-ajuda/chatAjudaService';
import { httpClient } from '../../../../src/shared/api/httpClient';

const httpClientMock = httpClient as unknown as { get: jest.Mock; post: jest.Mock };

describe('chatAjudaService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('buscarAjudaQuestao', () => {
    it('retorna o desempenho e o saiba mais da questao quando a chamada tem sucesso', async () => {
      const ajuda = {
        questaoId: 'questao-1',
        totalRespostas: 10,
        percentualAcerto: 70,
        percentualErro: 30,
        saibaMais: 'O femur e o osso mais longo do corpo.',
      };
      httpClientMock.get.mockResolvedValue({ data: ajuda });

      const resultado = await buscarAjudaQuestao('questao-1');

      expect(httpClientMock.get).toHaveBeenCalledWith('/quiz/questoes/questao-1/ajuda');
      expect(resultado).toEqual(ajuda);
    });

    it('relanca o erro traduzido quando a chamada falha', async () => {
      httpClientMock.get.mockRejectedValue(new Error('falhou'));

      await expect(buscarAjudaQuestao('questao-1')).rejects.toThrow('Erro simulado pelo mock');
    });
  });
});
