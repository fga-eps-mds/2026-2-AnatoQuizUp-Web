jest.mock('../../../../../src/features/chat-ajuda/chatAjudaService', () => ({
  buscarAjudaQuestao: jest.fn(),
}));

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { buscarAjudaQuestao } from '../../../../../src/features/chat-ajuda/chatAjudaService';
import { ChatAjudaModal } from '../../../../../src/features/chat-ajuda/ui/ChatAjudaModal';

const buscarAjudaQuestaoMock = buscarAjudaQuestao as jest.Mock;

const renderizar = (questaoId = 'questao-1', onClose = jest.fn()) => {
  const { rerender } = render(<ChatAjudaModal onClose={onClose} questaoId={questaoId} />);
  return { onClose, rerender };
};

// Controla manualmente quando a promise de buscarAjudaQuestao resolve, para
// poder observar o estado de carregamento antes de liberar a resposta.
const criarPromiseControlavel = <T,>() => {
  let resolve!: (valor: T) => void;
  let reject!: (erro: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const ajudaComDados = {
  questaoId: 'questao-1',
  totalRespostas: 10,
  percentualAcerto: 70,
  percentualErro: 30,
  saibaMais: 'Revise **Cranio** com atencao.',
};

describe('ChatAjudaModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('mostra o spinner enquanto busca a ajuda e depois exibe o percentual de acerto/erro e o saiba mais', async () => {
    const ajuda = criarPromiseControlavel<typeof ajudaComDados>();
    buscarAjudaQuestaoMock.mockReturnValue(ajuda.promise);

    renderizar();

    expect(screen.getByText('Carregando dados da questão...')).toBeInTheDocument();

    ajuda.resolve(ajudaComDados);

    await waitFor(() =>
      expect(screen.queryByText('Carregando dados da questão...')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('70% de acerto · 30% de erro')).toBeInTheDocument();
    expect(screen.getByText('Cranio', { selector: 'strong' })).toBeInTheDocument();
  });

  it('mostra um texto claro quando a questao ainda nao tem respostas, em vez de 0%', async () => {
    buscarAjudaQuestaoMock.mockResolvedValue({
      ...ajudaComDados,
      totalRespostas: 0,
      percentualAcerto: null,
      percentualErro: null,
    });

    renderizar();

    expect(
      await screen.findByText('Ainda não há respostas suficientes para calcular o desempenho desta questão.'),
    ).toBeInTheDocument();
  });

  it('mostra um aviso quando a questao nao tem saiba mais', async () => {
    buscarAjudaQuestaoMock.mockResolvedValue({ ...ajudaComDados, saibaMais: null });

    renderizar();

    expect(
      await screen.findByText('Esta questão ainda não tem um "saiba mais" cadastrado.'),
    ).toBeInTheDocument();
  });

  it('mostra erro quando a busca da ajuda falha', async () => {
    buscarAjudaQuestaoMock.mockRejectedValue(new Error('Ajuda indisponivel.'));

    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Ajuda indisponivel.');
  });

  it('busca de novo ao trocar o id da questao', async () => {
    buscarAjudaQuestaoMock.mockResolvedValueOnce(ajudaComDados);
    const { rerender, onClose } = renderizar('questao-1');
    await screen.findByText('70% de acerto · 30% de erro');

    buscarAjudaQuestaoMock.mockResolvedValueOnce({
      ...ajudaComDados,
      questaoId: 'questao-2',
      percentualAcerto: 40,
      percentualErro: 60,
    });
    rerender(<ChatAjudaModal onClose={onClose} questaoId="questao-2" />);

    expect(buscarAjudaQuestaoMock).toHaveBeenNthCalledWith(2, 'questao-2');
    expect(await screen.findByText('40% de acerto · 60% de erro')).toBeInTheDocument();
  });

  it('nao mostra mais a dica por IA nem o campo de pergunta livre', async () => {
    buscarAjudaQuestaoMock.mockResolvedValue(ajudaComDados);

    renderizar();
    await screen.findByText('70% de acerto · 30% de erro');

    expect(screen.queryByPlaceholderText('Pergunte algo sobre o conteudo...')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar pergunta' })).not.toBeInTheDocument();
    expect(screen.queryByText(/historico insuficiente/i)).not.toBeInTheDocument();
  });

  it('fecha ao clicar no botao Fechar, no overlay e ao pressionar Escape', async () => {
    buscarAjudaQuestaoMock.mockResolvedValue(ajudaComDados);
    const { onClose } = renderizar();
    await screen.findByText('70% de acerto · 30% de erro');

    await userEvent.click(screen.getByRole('button', { name: 'Fechar ajuda' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(screen.getByTestId('chat-ajuda-overlay'));
    expect(onClose).toHaveBeenCalledTimes(2);

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
