type LiberacaoResultadoProps = {
  liberar: boolean;
  onChange: (liberar: boolean) => void;
};

const OPCOES = [
  { valor: true, rotulo: 'Liberar' },
  { valor: false, rotulo: 'Não liberar' },
];

// Escolha de mostrar ou nao o resultado ao estudante (US27).
export const LiberacaoResultado = ({ liberar, onChange }: LiberacaoResultadoProps) => (
  <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e5e9f0] p-4">
    <div>
      <h2 className="text-sm font-bold text-[#0b1840]">Liberar resultado ao estudante</h2>
      <p className="text-[11px] text-[#8a9ab8]">
        Desative para usar o caso como prova: o aluno verá apenas “atendimento concluído”.
      </p>
    </div>
    <div
      role="group"
      aria-label="Liberar resultado ao estudante"
      className="flex overflow-hidden rounded-md border border-[#d8dee9]"
    >
      {OPCOES.map((opcao) => (
        <button
          key={opcao.rotulo}
          type="button"
          aria-pressed={liberar === opcao.valor}
          onClick={() => onChange(opcao.valor)}
          className={`h-8 px-4 text-xs font-bold ${
            liberar === opcao.valor ? 'bg-[#0b1840] text-white' : 'bg-white text-[#4a5578]'
          }`}
        >
          {opcao.rotulo}
        </button>
      ))}
    </div>
  </section>
);