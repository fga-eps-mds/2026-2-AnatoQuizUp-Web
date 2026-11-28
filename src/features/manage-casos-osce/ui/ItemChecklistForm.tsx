import { useState, type FormEvent } from 'react';
import type { ItemChecklist } from '../model/types';

type ItemChecklistFormProps = {
  item: ItemChecklist;
  onSalvar: (item: ItemChecklist) => void;
  onCancelar: () => void;
};

// Sugestoes de dominio; o professor pode digitar outro.
const DOMINIOS_SUGERIDOS = [
  'Comunicação e rapport',
  'Identificação do problema',
  'Raciocínio clínico',
  'Encerramento',
];

const CAMPOS = [
  { campo: 'nome', rotulo: 'Nome do item', limite: 300 },
  { campo: 'criterioCompleto', rotulo: 'Critério “completo”', limite: 2000 },
  { campo: 'criterioParcial', rotulo: 'Critério “parcial” (opcional)', limite: 2000 },
  { campo: 'comentarioFeedback', rotulo: 'Comentário de feedback', limite: 2000 },
] as const;

const inputClassName =
  'h-8 w-full rounded-md border border-[#d8dee9] bg-white px-3 text-xs text-[#0b1840] outline-none focus:border-[#00e5cc]';

// Formulario de criacao e edicao de um item do checklist (US27).
export const ItemChecklistForm = ({ item, onSalvar, onCancelar }: ItemChecklistFormProps) => {
  const [rascunho, setRascunho] = useState(item);
  const [erro, setErro] = useState('');

  const salvar = (event: FormEvent) => {
    event.preventDefault();
    const obrigatorios = [rascunho.dominio, rascunho.nome, rascunho.criterioCompleto];
    if (obrigatorios.some((valor) => !valor.trim())) {
      setErro('Preencha domínio, nome e critério “completo”.');
      return;
    }
    onSalvar(rascunho);
  };

  return (
    <form onSubmit={salvar} className="space-y-3 rounded-lg border border-[#00e5cc] p-3">
      <label className="block text-xs font-bold text-[#334155]">
        Domínio
        <input
          list="dominios-checklist"
          maxLength={200}
          value={rascunho.dominio}
          onChange={(event) => setRascunho({ ...rascunho, dominio: event.target.value })}
          className={inputClassName}
        />
      </label>
      <datalist id="dominios-checklist">
        {DOMINIOS_SUGERIDOS.map((dominio) => (
          <option key={dominio} value={dominio} />
        ))}
      </datalist>

      {CAMPOS.map(({ campo, rotulo, limite }) => (
        <label key={campo} className="block text-xs font-bold text-[#334155]">
          {rotulo}
          <input
            maxLength={limite}
            value={rascunho[campo] ?? ''}
            onChange={(event) => setRascunho({ ...rascunho, [campo]: event.target.value })}
            className={inputClassName}
          />
        </label>
      ))}

      <div className="flex items-center gap-4 text-xs font-bold text-[#334155]">
        <label className="flex items-center gap-2">
          Peso
          <select
            value={rascunho.peso}
            onChange={(event) =>
              setRascunho({ ...rascunho, peso: Number(event.target.value) as ItemChecklist['peso'] })
            }
            className="h-8 rounded-md border border-[#d8dee9] bg-white px-2"
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={rascunho.critico}
            onChange={(event) => setRascunho({ ...rascunho, critico: event.target.checked })}
          />
          Crítico
        </label>
      </div>

      {erro ? (
        <p role="alert" className="text-xs font-bold text-[#a32d2d]">
          {erro}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancelar}
          className="h-8 rounded-md border border-[#d8dee9] px-4 text-xs font-bold text-[#4a5578]"
        >
          Cancelar
        </button>
        <button type="submit" className="h-8 rounded-md bg-[#0b1840] px-4 text-xs font-bold text-white">
          Salvar item
        </button>
      </div>
    </form>
  );
};