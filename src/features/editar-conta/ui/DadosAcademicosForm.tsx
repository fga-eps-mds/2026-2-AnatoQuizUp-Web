import { useEffect, useState } from 'react';
import { GraduationCap, Save } from 'lucide-react';

import { useAuth } from '../../../app/providers/AuthProvider';
import type { User } from '../../../entities/user/model/types';
import {
  listarOpcoesAcademicas,
  type OpcoesAcademicas,
} from '../../../shared/api/opcoesAcademicasService';
import { Select } from '../../../shared/ui/select';
import { atualizarDadosAcademicos } from '../model/editarContaService';

type Campo = 'instituicao' | 'curso' | 'periodo';
type Valores = Record<Campo, string>;
type FieldErrors = Partial<Record<Campo, string>>;

const CAMPOS: Campo[] = ['instituicao', 'curso', 'periodo'];

const MENSAGEM_OBRIGATORIO: Record<Campo, string> = {
  instituicao: 'Selecione a instituição.',
  curso: 'Selecione o curso.',
  periodo: 'Selecione o período.',
};

const VALORES_VAZIOS: Valores = { instituicao: '', curso: '', periodo: '' };

/** Extrai a mensagem de um erro desconhecido, com texto de fallback. */
const mensagemErro = (err: unknown, fallback: string) => (
  err instanceof Error ? err.message : fallback
);

/**
 * Valores iniciais a partir do usuario: so os que existem nas opcoes do cadastro. O
 * periodo chega como numero (5) e vira o rotulo da opcao ("5o Periodo"); quando
 * instituicao e curso sao "Nao se aplica", o periodo tambem e.
 */
const valoresDoUsuario = (user: User, opcoes: OpcoesAcademicas): Valores => {
  const escolher = (valor: string | null | undefined, lista: string[]) => (
    valor && lista.includes(valor) ? valor : ''
  );
  const naoSeAplica =
    Boolean(opcoes.naoSeAplica) &&
    user.institution === opcoes.naoSeAplica &&
    user.course === opcoes.naoSeAplica;

  return {
    instituicao: escolher(user.institution, opcoes.instituicoes),
    curso: escolher(user.course, opcoes.cursos),
    periodo: naoSeAplica
      ? opcoes.naoSeAplica
      : escolher(user.period ? `${user.period}o Periodo` : null, opcoes.periodos),
  };
};

/**
 * Formulario de edicao dos dados academicos do aluno (instituicao, curso e periodo),
 * com as mesmas opcoes do cadastro. Como no cadastro, "Nao se aplica" vale para os
 * tres campos juntos. Persiste via service e recarrega o usuario autenticado ao salvar.
 */
export const DadosAcademicosForm = () => {
  const { user, recarregarUsuario } = useAuth();
  const [opcoes, setOpcoes] = useState<OpcoesAcademicas | null>(null);
  const [erroOpcoes, setErroOpcoes] = useState('');
  const [valores, setValores] = useState<Valores>(VALORES_VAZIOS);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const usuarioId = user?.id;

  // Carrega as opcoes uma vez por aluno e preenche os campos com os dados atuais dele.
  useEffect(() => {
    if (!user) return undefined;
    let ativo = true;

    listarOpcoesAcademicas()
      .then((lista) => {
        if (!ativo) return;
        setOpcoes(lista);
        setValores(valoresDoUsuario(user, lista));
      })
      .catch(() => {
        if (ativo) setErroOpcoes('Não foi possível carregar as opções acadêmicas.');
      });

    return () => {
      ativo = false;
    };
    // Depende so do id: recarregar o mesmo aluno depois de salvar nao deve buscar as
    // opcoes de novo nem sobrescrever o que esta no formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioId]);

  if (!user) {
    return null;
  }

  const naoSeAplica = opcoes?.naoSeAplica ?? '';

  /** Aplica a regra do "Nao se aplica": escolhido em um campo, vale para os tres. */
  const alterarCampo = (campo: Campo, valor: string) => {
    setSuccessMessage('');
    setFormError('');
    setFieldErrors({});

    if (naoSeAplica && valor === naoSeAplica) {
      setValores({ instituicao: naoSeAplica, curso: naoSeAplica, periodo: naoSeAplica });
      return;
    }

    // Saindo do "Nao se aplica": os outros campos precisam ser escolhidos de novo.
    setValores((atuais) => {
      const proximos = { ...atuais, [campo]: valor };
      if (naoSeAplica && atuais[campo] === naoSeAplica) {
        CAMPOS.filter((outro) => outro !== campo && proximos[outro] === naoSeAplica)
          .forEach((outro) => {
            proximos[outro] = '';
          });
      }
      return proximos;
    });
  };

  /** Valida os tres campos, envia a atualizacao e recarrega o usuario. */
  const handleSubmit = async () => {
    setFormError('');
    setSuccessMessage('');

    const errors: FieldErrors = {};
    CAMPOS.forEach((campo) => {
      if (!valores[campo]) errors[campo] = MENSAGEM_OBRIGATORIO[campo];
    });
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsLoading(true);

    try {
      await atualizarDadosAcademicos(valores);
      await recarregarUsuario();
      setSuccessMessage('Dados acadêmicos atualizados.');
    } catch (err) {
      setFormError(mensagemErro(err, 'Não foi possível salvar seus dados acadêmicos.'));
    } finally {
      setIsLoading(false);
    }
  };

  const paraOpcoes = (lista: string[]) => lista.map((valor) => ({ label: valor, value: valor }));

  return (
    <form
      id="dados-academicos"
      aria-label="editar dados acadêmicos"
      className="scroll-mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <GraduationCap size={20} />
        </span>
        <div>
          <h2 className="text-xl font-black text-[#00214d]">Dados acadêmicos</h2>
          <p className="mt-1 text-sm font-semibold text-gray-500">
            Mantenha sua instituição, seu curso e seu período atualizados.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Select
          label="Instituição"
          name="instituicao"
          value={valores.instituicao}
          placeholder="Selecione a instituição..."
          options={paraOpcoes(opcoes?.instituicoes ?? [])}
          disabled={!opcoes}
          onChange={(event) => alterarCampo('instituicao', event.target.value)}
          error={fieldErrors.instituicao}
        />
        <Select
          label="Curso"
          name="curso"
          value={valores.curso}
          placeholder="Selecione o curso..."
          options={paraOpcoes(opcoes?.cursos ?? [])}
          disabled={!opcoes}
          onChange={(event) => alterarCampo('curso', event.target.value)}
          error={fieldErrors.curso}
        />
        <Select
          label="Período"
          name="periodo"
          value={valores.periodo}
          placeholder="Selecione o período..."
          options={paraOpcoes(opcoes?.periodos ?? [])}
          disabled={!opcoes}
          onChange={(event) => alterarCampo('periodo', event.target.value)}
          error={fieldErrors.periodo}
        />
      </div>

      {!opcoes && !erroOpcoes ? (
        <p className="mt-3 text-xs font-semibold text-gray-500">Carregando opções acadêmicas...</p>
      ) : null}

      {erroOpcoes ? (
        <p className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
          {erroOpcoes}
        </p>
      ) : null}

      {formError ? (
        <p className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
          {formError}
        </p>
      ) : null}

      {successMessage ? (
        <p className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      <div className="mt-6 flex justify-end">
        <button
          type="submit"
          disabled={isLoading || !opcoes}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#14b8a6] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0d9488] disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          <Save size={16} />
          {isLoading ? 'Salvando...' : 'Salvar dados acadêmicos'}
        </button>
      </div>
    </form>
  );
};
