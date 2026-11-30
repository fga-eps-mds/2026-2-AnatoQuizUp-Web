import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

import {
  AlterarSenhaForm,
  DadosAcademicosForm,
  InformacoesPessoaisForm,
} from '../../../../../features/editar-conta';

/**
 * Pagina de edicao de perfil do aluno: reune os formularios de dados pessoais, de
 * dados academicos e de troca de senha, com um atalho de volta para "Meu Perfil".
 * Um hash na URL (ex.: #dados-academicos) rola ate o formulario correspondente.
 */
export const EditarPerfilPage = () => {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header>
          <Link
            to="/aluno/perfil"
            className="inline-flex items-center gap-1 text-sm font-bold text-[#0d9488] transition-colors hover:text-[#0f766e]"
          >
            <ChevronLeft size={16} />
            Meu Perfil
          </Link>
          <h1 className="mt-3 text-3xl font-black text-[#00214d]">Editar informações</h1>
          <p className="mt-1 text-sm font-semibold text-gray-500">
            Gerencie seus dados de conta, seus dados acadêmicos e sua senha.
          </p>
        </header>

        <InformacoesPessoaisForm />
        <DadosAcademicosForm />
        <AlterarSenhaForm />
      </div>
    </div>
  );
};
