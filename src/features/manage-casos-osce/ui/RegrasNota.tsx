import { Copy } from 'lucide-react';
import { criarConfiguracaoPadrao } from '../model/avaliacaoPadrao';
import type { ConfiguracaoAvaliacao } from '../model/types';

type RegrasNotaProps = {
  value: ConfiguracaoAvaliacao;
  onChange: (value: ConfiguracaoAvaliacao) => void;
};

type CampoPercentual =
  | 'faixaExcelente'
  | 'faixaBom'
  | 'faixaSuficiente'
  | 'faixaLimitrofe'
  | 'corteAprovacao';

const FAIXAS: { campo: CampoPercentual; rotulo: string }[] = [
  { campo: 'faixaExcelente', rotulo: 'Excelente' },
  { campo: 'faixaBom', rotulo: 'Bom' },
  { campo: 'faixaSuficiente', rotulo: 'Suficiente' },
  { campo: 'faixaLimitrofe', rotulo: 'Limítrofe' },
];

const inputClassName =
  'h-8 w-full rounded-md border border-[#d8dee9] bg-white px-3 text-xs text-[#0b1840] outline-none focus:border-[#00e5cc]';

// Regras de nota do caso (US27): faixas, corte, item critico e escala global.
export const RegrasNota = ({ value, onChange }: RegrasNotaProps) => {
  const campoPercentual = (campo: CampoPercentual, rotulo: string) => (
    <label key={campo} className="block text-[11px] font-bold text-[#8a9ab8]">
      {rotulo}
      <input
        type="number"
        min={0}
        max={100}
        value={Number.isNaN(value[campo]) ? '' : value[campo]}
        onChange={(event) => onChange({ ...value, [campo]: event.target.valueAsNumber })}
        className={inputClassName}
      />
    </label>
  );

  const atualizarRotulo = (nota: number, rotulo: string) => {
    onChange({
      ...value,
      escalaGlobal: value.escalaGlobal.map((atual, i) => (i === nota ? rotulo : atual)),
    });
  };

  // A liberacao do resultado e uma escolha a parte: o padrao nao a altera.
  const usarPadrao = () => {
    onChange({ ...criarConfiguracaoPadrao(), liberarResultado: value.liberarResultado });
  };

  return (
    <section className="space-y-4 rounded-lg border border-[#e5e9f0] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0b1840]">Regras de nota</h2>
          <p className="text-[11px] text-[#8a9ab8]">
            Use o padrão do protocolo OSCE ou ajuste para este caso.
          </p>
        </div>
        <button
          type="button"
          onClick={usarPadrao}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-[#0b1840] px-3 text-xs font-bold text-white"
        >
          <Copy size={13} aria-hidden="true" />
          Usar padrão
        </button>
      </div>

      <fieldset>
        <legend className="mb-1 text-xs font-bold text-[#334155]">
          Faixas do checklist (% mínimo)
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FAIXAS.map(({ campo, rotulo }) => campoPercentual(campo, rotulo))}
        </div>
      </fieldset>

      {campoPercentual('corteAprovacao', 'Corte de aprovação (%)')}

      <label className="flex items-center gap-2 text-xs text-[#334155]">
        <input
          type="checkbox"
          checked={value.itemCriticoReprova}
          onChange={(event) => onChange({ ...value, itemCriticoReprova: event.target.checked })}
        />
        Item crítico não cumprido limita a faixa a “Limítrofe” e reprova
      </label>

      <fieldset>
        <legend className="mb-1 text-xs font-bold text-[#334155]">
          Escala de nota global (0 a 4)
        </legend>
        <div className="grid gap-2 sm:grid-cols-5">
          {value.escalaGlobal.map((rotulo, nota) => (
            <label key={nota} className="block text-[11px] font-bold text-[#8a9ab8]">
              {nota}
              <input
                value={rotulo}
                onChange={(event) => atualizarRotulo(nota, event.target.value)}
                aria-label={`Rótulo da nota ${nota}`}
                className={inputClassName}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
};