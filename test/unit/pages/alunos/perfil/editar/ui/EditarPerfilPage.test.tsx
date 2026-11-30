jest.mock('../../../../../../../src/features/editar-conta', () => ({
  InformacoesPessoaisForm: () => <section>Form de informações pessoais</section>,
  AlterarSenhaForm: () => <section>Form de alterar senha</section>,
  DadosAcademicosForm: () => <section id="dados-academicos">Form de dados academicos</section>,
}));

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { EditarPerfilPage } from '../../../../../../../src/pages/aluno/perfil/editar';

describe('EditarPerfilPage', () => {
  it('renderiza titulo, link de volta e os tres forms', () => {
    render(
      <MemoryRouter>
        <EditarPerfilPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Editar informações' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Meu Perfil/i })).toHaveAttribute(
      'href',
      '/aluno/perfil',
    );
    expect(screen.getByText('Form de informações pessoais')).toBeInTheDocument();
    expect(screen.getByText('Form de dados academicos')).toBeInTheDocument();
    expect(screen.getByText('Form de alterar senha')).toBeInTheDocument();
  });

  it('rola ate o formulario indicado no hash da URL', () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    render(
      <MemoryRouter initialEntries={['/aluno/perfil/editar#dados-academicos']}>
        <EditarPerfilPage />
      </MemoryRouter>,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });
});
