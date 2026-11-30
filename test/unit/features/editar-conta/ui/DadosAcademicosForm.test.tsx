jest.mock('../../../../../src/app/providers/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../../../../src/features/editar-conta/model/editarContaService', () => ({
  atualizarDadosAcademicos: jest.fn(),
}));

jest.mock('../../../../../src/shared/api/opcoesAcademicasService', () => ({
  listarOpcoesAcademicas: jest.fn(),
}));

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuth } from '../../../../../src/app/providers/AuthProvider';
import { atualizarDadosAcademicos } from '../../../../../src/features/editar-conta/model/editarContaService';
import { DadosAcademicosForm } from '../../../../../src/features/editar-conta/ui/DadosAcademicosForm';
import { listarOpcoesAcademicas } from '../../../../../src/shared/api/opcoesAcademicasService';

const useAuthMock = useAuth as jest.Mock;
const atualizarMock = atualizarDadosAcademicos as jest.Mock;
const listarOpcoesMock = listarOpcoesAcademicas as jest.Mock;
const recarregarUsuarioMock = jest.fn();

const NAO_SE_APLICA = 'Não se aplica';
const OPCOES = {
  escolaridades: [],
  instituicoes: [NAO_SE_APLICA, 'Universidade de Brasilia', 'Instituto Federal de Brasilia'],
  cursos: [NAO_SE_APLICA, 'Medicina', 'Enfermagem'],
  periodos: [NAO_SE_APLICA, '5o Periodo', '6o Periodo'],
  naoSeAplica: NAO_SE_APLICA,
};

const aluno = {
  id: 'aluno-1',
  name: 'Joao Silva',
  nickname: 'joaos',
  email: 'joao@example.com',
  role: 'STUDENT',
  status: 'ACTIVE',
  authProvider: 'LOCAL',
  institution: 'Universidade de Brasilia',
  course: 'Medicina',
  period: 5,
};

const renderForm = async (user: object = aluno) => {
  useAuthMock.mockReturnValue({ user, recarregarUsuario: recarregarUsuarioMock });
  render(<DadosAcademicosForm />);
  await waitFor(() => expect(screen.getByLabelText('Instituição')).toBeEnabled());
};

describe('DadosAcademicosForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    listarOpcoesMock.mockResolvedValue(OPCOES);
    atualizarMock.mockResolvedValue(undefined);
    recarregarUsuarioMock.mockResolvedValue(undefined);
  });

  it('preenche os campos com os dados atuais do aluno', async () => {
    await renderForm();

    expect(screen.getByLabelText('Instituição')).toHaveValue('Universidade de Brasilia');
    expect(screen.getByLabelText('Curso')).toHaveValue('Medicina');
    expect(screen.getByLabelText('Período')).toHaveValue('5o Periodo');
  });

  it('deixa em branco os dados que nao estao entre as opcoes', async () => {
    await renderForm({ ...aluno, institution: null, course: 'Outro curso', period: null });

    expect(screen.getByLabelText('Instituição')).toHaveValue('');
    expect(screen.getByLabelText('Curso')).toHaveValue('');
    expect(screen.getByLabelText('Período')).toHaveValue('');
  });

  it('reconhece o aluno com "Nao se aplica" nos tres campos', async () => {
    await renderForm({ ...aluno, institution: NAO_SE_APLICA, course: NAO_SE_APLICA, period: null });

    expect(screen.getByLabelText('Período')).toHaveValue(NAO_SE_APLICA);
  });

  it('salva os dados escolhidos e recarrega o usuario', async () => {
    const user = userEvent.setup();
    await renderForm();

    await user.selectOptions(screen.getByLabelText('Curso'), 'Enfermagem');
    await user.selectOptions(screen.getByLabelText('Período'), '6o Periodo');
    await user.click(screen.getByRole('button', { name: 'Salvar dados acadêmicos' }));

    expect(atualizarMock).toHaveBeenCalledWith({
      instituicao: 'Universidade de Brasilia',
      curso: 'Enfermagem',
      periodo: '6o Periodo',
    });
    expect(recarregarUsuarioMock).toHaveBeenCalled();
    expect(await screen.findByText('Dados acadêmicos atualizados.')).toBeInTheDocument();
  });

  it('aplica "Nao se aplica" aos tres campos e limpa os outros ao sair dele', async () => {
    const user = userEvent.setup();
    await renderForm();

    await user.selectOptions(screen.getByLabelText('Curso'), NAO_SE_APLICA);
    expect(screen.getByLabelText('Instituição')).toHaveValue(NAO_SE_APLICA);
    expect(screen.getByLabelText('Período')).toHaveValue(NAO_SE_APLICA);

    await user.selectOptions(screen.getByLabelText('Instituição'), 'Universidade de Brasilia');
    expect(screen.getByLabelText('Curso')).toHaveValue('');
    expect(screen.getByLabelText('Período')).toHaveValue('');
  });

  it('exige os tres campos antes de salvar', async () => {
    const user = userEvent.setup();
    await renderForm({ ...aluno, institution: null, course: null, period: null });

    await user.click(screen.getByRole('button', { name: 'Salvar dados acadêmicos' }));

    expect(screen.getByText('Selecione a instituição.')).toBeInTheDocument();
    expect(screen.getByText('Selecione o curso.')).toBeInTheDocument();
    expect(screen.getByText('Selecione o período.')).toBeInTheDocument();
    expect(atualizarMock).not.toHaveBeenCalled();
  });

  it('mostra o erro do backend ao falhar', async () => {
    const user = userEvent.setup();
    atualizarMock.mockRejectedValueOnce(new Error('Dados invalidos.'));
    await renderForm();

    await user.click(screen.getByRole('button', { name: 'Salvar dados acadêmicos' }));

    expect(await screen.findByText('Dados invalidos.')).toBeInTheDocument();
    expect(recarregarUsuarioMock).not.toHaveBeenCalled();
  });

  it('avisa quando as opcoes nao carregam e mantem o envio bloqueado', async () => {
    listarOpcoesMock.mockRejectedValueOnce(new Error('offline'));
    useAuthMock.mockReturnValue({ user: aluno, recarregarUsuario: recarregarUsuarioMock });
    render(<DadosAcademicosForm />);

    expect(await screen.findByText('Não foi possível carregar as opções acadêmicas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar dados acadêmicos' })).toBeDisabled();
  });

  it('nao renderiza sem usuario autenticado', () => {
    useAuthMock.mockReturnValue({ user: null, recarregarUsuario: recarregarUsuarioMock });
    const { container } = render(<DadosAcademicosForm />);

    expect(container).toBeEmptyDOMElement();
  });
});
