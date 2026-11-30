// Modal de ajuda: mostra o desempenho (% de acerto/erro) e o "saiba mais" da
// questao atual do quiz - ver fga-eps-mds/2026-2-AnatoQuizUp-Doc#341.
import { useEffect, useState } from 'react';
import { Loader2, MessageCircleQuestion, X } from 'lucide-react';

import { buscarAjudaQuestao, type AjudaQuestao } from '../chatAjudaService';
import { renderizarTextoComNegrito } from '../../../shared/utils/textoComNegrito';

type ChatAjudaModalProps = {
  onClose: () => void;
  // Id da questao em andamento, usado para buscar o desempenho e o saiba mais dela.
  questaoId: string;
};

export const ChatAjudaModal = ({ onClose, questaoId }: ChatAjudaModalProps) => {
  const [ajuda, setAjuda] = useState<AjudaQuestao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  // Bloqueia o scroll do body enquanto aberto e fecha o modal ao pressionar Escape.
  useEffect(() => {
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const fecharComEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', fecharComEscape);

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener('keydown', fecharComEscape);
    };
  }, [onClose]);

  useEffect(() => {
    buscarAjudaQuestao(questaoId)
      .then((resultado) => {
        setAjuda(resultado);
        setErro(null);
      })
      .catch((error: Error) => setErro(error.message))
      .finally(() => setCarregando(false));
  }, [questaoId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1128]/55 p-4 backdrop-blur-[2px]"
      data-testid="chat-ajuda-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <dialog
        open
        aria-modal="true"
        aria-labelledby="chat-ajuda-title"
        className="static m-0 flex max-h-[85vh] w-full max-w-md flex-col rounded-lg bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageCircleQuestion className="h-5 w-5 text-[#0D9488]" aria-hidden="true" />
            <h2 id="chat-ajuda-title" className="text-base font-black text-[#0A1128]">
              Ajuda
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0A1128]"
            aria-label="Fechar ajuda"
          >
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {carregando && (
            <p className="flex items-center gap-2 text-sm font-medium text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando dados da questão...
            </p>
          )}

          {!carregando && erro && (
            <p role="alert" className="text-sm font-medium text-rose-600">
              {erro}
            </p>
          )}

          {!carregando && !erro && ajuda && (
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-[#64748B]">
                  Desempenho nesta questão
                </h3>
                {ajuda.totalRespostas === 0 ? (
                  <p className="mt-1 text-sm font-medium text-[#0A1128]/80">
                    Ainda não há respostas suficientes para calcular o desempenho desta questão.
                  </p>
                ) : (
                  <p className="mt-1 text-sm font-medium text-[#0A1128]/80">
                    {ajuda.percentualAcerto}% de acerto · {ajuda.percentualErro}% de erro
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-[#64748B]">Saiba mais</h3>
                {ajuda.saibaMais ? (
                  <p className="mt-1 whitespace-pre-wrap rounded-lg bg-[#F8FAFC] p-3 text-sm font-medium leading-relaxed text-[#0A1128]/80">
                    {renderizarTextoComNegrito(ajuda.saibaMais)}
                  </p>
                ) : (
                  <p className="mt-1 text-sm font-medium text-[#0A1128]/80">
                    Esta questão ainda não tem um "saiba mais" cadastrado.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
};
