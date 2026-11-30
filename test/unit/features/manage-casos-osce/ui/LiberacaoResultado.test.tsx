import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiberacaoResultado } from '../../../../../src/features/manage-casos-osce/ui/LiberacaoResultado';

describe('LiberacaoResultado', () => {
  it('marca a opcao atual e avisa a mudanca', async () => {
    const onChange = jest.fn();
    render(<LiberacaoResultado liberar onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Liberar' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Não liberar' }));

    expect(onChange).toHaveBeenCalledWith(false);
  });
});