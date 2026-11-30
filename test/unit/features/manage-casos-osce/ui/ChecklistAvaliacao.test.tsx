import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { ItemChecklist } from '../../../../../src/features/manage-casos-osce/model/types';
import { ChecklistAvaliacao } from '../../../../../src/features/manage-casos-osce/ui/ChecklistAvaliacao';

const item = (nome: string): ItemChecklist => ({
  dominio: 'Encerramento',
  nome,
  criterioCompleto: 'Faz.',
  peso: 1,
  critico: false,
});

const Formulario = ({ iniciais = [] }: { iniciais?: ItemChecklist[] }) => {
  const [itens, setItens] = useState(iniciais);
  return <ChecklistAvaliacao itens={itens} onChange={setItens} />;
};

const nomes = () => screen.getAllByRole('listitem').map((li) => li.querySelectorAll('p')[1]?.textContent);

describe('ChecklistAvaliacao', () => {
  it('exige os campos obrigatorios e adiciona um item', async () => {
    render(<Formulario />);
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar item' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Domínio'), 'Encerramento');
    await userEvent.type(screen.getByLabelText('Nome do item'), 'Explica a conduta');
    await userEvent.type(screen.getByLabelText('Critério “completo”'), 'Explica.');
    await userEvent.selectOptions(screen.getByLabelText('Peso'), '2');
    await userEvent.click(screen.getByLabelText('Crítico'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar item' }));

    expect(screen.getByText('Explica a conduta')).toBeInTheDocument();
    expect(screen.getByText('Sem crédito parcial')).toBeInTheDocument();
    expect(screen.getByText(/Itens: 1 · Pontos: 2 · Críticos: 1/)).toBeInTheDocument();
  });

  it('edita um item', async () => {
    render(<Formulario iniciais={[item('A')]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Editar item 1' }));
    await userEvent.clear(screen.getByLabelText('Nome do item'));
    await userEvent.type(screen.getByLabelText('Nome do item'), 'Novo nome');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar item' }));

    expect(screen.getByText('Novo nome')).toBeInTheDocument();
  });

  it('reordena pelos botoes, arrastando, e remove', async () => {
    render(<Formulario iniciais={[item('A'), item('B'), item('C')]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Descer item 1' }));
    expect(nomes()).toEqual(['B', 'A', 'C']);

    const linhas = screen.getAllByRole('listitem');
    fireEvent.dragStart(linhas[2]);
    fireEvent.drop(linhas[0]);
    expect(nomes()).toEqual(['C', 'B', 'A']);

    await userEvent.click(screen.getByRole('button', { name: 'Remover item 2' }));
    expect(nomes()).toEqual(['C', 'A']);
  });
});