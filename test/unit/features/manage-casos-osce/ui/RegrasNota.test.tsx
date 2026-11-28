import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  criarConfiguracaoVazia,
  validarRegrasNota,
} from '../../../../../src/features/manage-casos-osce/model/regrasNota';
import { RegrasNota } from '../../../../../src/features/manage-casos-osce/ui/RegrasNota';

const Formulario = () => {
  const [value, setValue] = useState(criarConfiguracaoVazia);
  return (
    <>
      <RegrasNota value={value} onChange={setValue} />
      <p data-testid="erro">{validarRegrasNota(value) ?? 'ok'}</p>
    </>
  );
};

describe('RegrasNota', () => {
  it('comeca em branco e preenche com o padrao', async () => {
    render(<Formulario />);
    expect(screen.getByLabelText('Excelente')).toHaveValue(null);

    await userEvent.click(screen.getByRole('button', { name: 'Usar padrão' }));

    expect(screen.getByLabelText('Excelente')).toHaveValue(90);
    expect(screen.getByLabelText('Corte de aprovação (%)')).toHaveValue(60);
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByLabelText('Rótulo da nota 4')).toHaveValue('Aprovação excelente');
    expect(screen.getByTestId('erro')).toHaveTextContent('ok');
  });

  it('permite editar e aponta faixas fora de ordem', async () => {
    render(<Formulario />);
    await userEvent.click(screen.getByRole('button', { name: 'Usar padrão' }));

    await userEvent.clear(screen.getByLabelText('Bom'));
    await userEvent.type(screen.getByLabelText('Bom'), '95');

    expect(screen.getByTestId('erro')).toHaveTextContent('ordem decrescente');
  });
});