import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ItemChecklist } from '../model/types';
import { ItemChecklistForm } from './ItemChecklistForm';

type ChecklistAvaliacaoProps = {
  itens: ItemChecklist[];
  onChange: (itens: ItemChecklist[]) => void;
};

const LIMITE_ITENS = 50;

const itemVazio: ItemChecklist = {
  dominio: '',
  nome: '',
  criterioCompleto: '',
  criterioParcial: '',
  peso: 1,
  critico: false,
  comentarioFeedback: '',
};

const botaoClassName =
  'flex size-7 items-center justify-center rounded-md border border-[#d8dee9] text-[#185fa5] disabled:opacity-40';

// Checklist de avaliacao do caso (US27): adicionar, editar, reordenar e remover.
export const ChecklistAvaliacao = ({ itens, onChange }: ChecklistAvaliacaoProps) => {
  // Posicao em edicao; itens.length representa um item novo.
  const [editando, setEditando] = useState<number | null>(null);
  const [arrastado, setArrastado] = useState<number | null>(null);
  // Enquanto o formulario esta aberto, as demais acoes ficam bloqueadas.
  const bloqueado = editando !== null;

  const pontos = itens.reduce((total, item) => total + item.peso, 0);
  const criticos = itens.filter((item) => item.critico).length;

  const mover = (de: number, para: number) => {
    const nova = [...itens];
    const [item] = nova.splice(de, 1);
    nova.splice(para, 0, item);
    onChange(nova);
  };

  const salvarItem = (posicao: number, item: ItemChecklist) => {
    const nova = [...itens];
    nova[posicao] = item;
    onChange(nova);
    setEditando(null);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0b1840]">Checklist de avaliação</h2>
          <p className="text-[11px] text-[#8a9ab8]">
            Itens: {itens.length} · Pontos: {pontos} · Críticos: {criticos}. Arraste para reordenar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditando(itens.length)}
          disabled={bloqueado || itens.length >= LIMITE_ITENS}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#c8d6f8] px-3 text-xs font-bold text-[#185fa5] disabled:opacity-40"
        >
          <Plus size={13} aria-hidden="true" />
          Adicionar item
        </button>
      </div>

      <ul className="space-y-2">
        {itens.map((item, index) =>
          editando === index ? (
            <li key={index}>
              <ItemChecklistForm
                item={item}
                onSalvar={(salvo) => salvarItem(index, salvo)}
                onCancelar={() => setEditando(null)}
              />
            </li>
          ) : (
            <li
              key={index}
              draggable={!bloqueado}
              onDragStart={(event) => {
                event.dataTransfer?.setData('text/plain', String(index));
                setArrastado(index);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (arrastado !== null) mover(arrastado, index);
                setArrastado(null);
              }}
              onDragEnd={() => setArrastado(null)}
              className="flex gap-2 rounded-lg border border-[#e5e9f0] p-3"
            >
              <GripVertical size={14} aria-hidden="true" className="shrink-0 cursor-grab text-[#8a9ab8]" />
              <div className="min-w-0 flex-1 text-xs text-[#4a5578]">
                <p className="text-[10px] font-bold uppercase text-[#185fa5]">{item.dominio}</p>
                <p className="font-bold text-[#0b1840]">{item.nome}</p>
                <p>Completo: {item.criterioCompleto}</p>
                <p>{item.criterioParcial?.trim() ? `Parcial: ${item.criterioParcial}` : 'Sem crédito parcial'}</p>
                <p>Feedback: {item.comentarioFeedback?.trim() || '—'}</p>
                <p className="mt-1 font-bold">
                  Peso {item.peso}
                  {item.critico ? (
                    <span className="ml-2 rounded bg-[#fff3cd] px-2 py-0.5 text-[#8a5a00]">Crítico</span>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 items-start gap-1">
                <button
                  type="button"
                  aria-label={`Subir item ${index + 1}`}
                  disabled={bloqueado || index === 0}
                  onClick={() => mover(index, index - 1)}
                  className={botaoClassName}
                >
                  <ArrowUp size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Descer item ${index + 1}`}
                  disabled={bloqueado || index === itens.length - 1}
                  onClick={() => mover(index, index + 1)}
                  className={botaoClassName}
                >
                  <ArrowDown size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Editar item ${index + 1}`}
                  disabled={bloqueado}
                  onClick={() => setEditando(index)}
                  className={botaoClassName}
                >
                  <Pencil size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Remover item ${index + 1}`}
                  disabled={bloqueado}
                  onClick={() => onChange(itens.filter((_, i) => i !== index))}
                  className={`${botaoClassName} text-[#a32d2d]`}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </li>
          ),
        )}
      </ul>

      {editando === itens.length ? (
        <ItemChecklistForm
          item={itemVazio}
          onSalvar={(novo) => salvarItem(itens.length, novo)}
          onCancelar={() => setEditando(null)}
        />
      ) : null}
    </section>
  );
};