import { httpClient } from '../../../../../src/shared/api/httpClient';
import { criarConfiguracaoPadrao } from '../../../../../src/features/manage-casos-osce/model/avaliacaoPadrao';
import {
  salvarChecklist,
  salvarConfiguracaoAvaliacao,
} from '../../../../../src/features/manage-casos-osce/model/casoOsceService';

jest.mock('../../../../../src/shared/api/httpClient', () => ({
  httpClient: { put: jest.fn() },
}));

const putMock = (httpClient as unknown as { put: jest.Mock }).put;

describe('avaliacao do caso OSCE', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    putMock.mockResolvedValue({ data: { dados: { id: 'caso-1' } } });
  });

  it('envia o checklist sem os campos opcionais vazios', async () => {
    await salvarChecklist('caso-1', [
      {
        dominio: 'Encerramento',
        nome: 'Explica a conduta',
        criterioCompleto: 'Explica.',
        criterioParcial: null,
        comentarioFeedback: '  ',
        peso: 1,
        critico: false,
      },
    ]);

    const [url, corpo] = putMock.mock.calls[0];
    expect(url).toBe('/casos-osce/caso-1/checklist');
    expect(corpo.itens[0].criterioParcial).toBeUndefined();
    expect(corpo.itens[0].comentarioFeedback).toBeUndefined();
  });

  it('envia a configuracao padrao', async () => {
    await salvarConfiguracaoAvaliacao('caso-1', criarConfiguracaoPadrao());

    expect(putMock).toHaveBeenCalledWith(
      '/casos-osce/caso-1/avaliacao',
      expect.objectContaining({ corteAprovacao: 60, liberarResultado: true }),
    );
  });
});