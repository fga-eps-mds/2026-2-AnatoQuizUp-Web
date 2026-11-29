import type { ConfiguracaoAvaliacao } from './types';

// Formulario ainda nao preenchido: NaN e texto vazio aparecem como campos em branco.
export const criarConfiguracaoVazia = (): ConfiguracaoAvaliacao => ({
  faixaExcelente: NaN,
  faixaBom: NaN,
  faixaSuficiente: NaN,
  faixaLimitrofe: NaN,
  corteAprovacao: NaN,
  itemCriticoReprova: false,
  escalaGlobal: ['', '', '', '', ''],
  liberarResultado: true,
});

// Indica que o professor ainda nao mexeu nas regras (nada a salvar).
export const regrasNotaEmBranco = (c: ConfiguracaoAvaliacao): boolean =>
  JSON.stringify(c) === JSON.stringify(criarConfiguracaoVazia());

const percentualValido = (valor: number) => Number.isInteger(valor) && valor >= 0 && valor <= 100;

// Mesmas regras do Quiz-Service. Devolve a mensagem de erro ou null.
export const validarRegrasNota = (c: ConfiguracaoAvaliacao): string | null => {
  const faixas = [c.faixaExcelente, c.faixaBom, c.faixaSuficiente, c.faixaLimitrofe];

  if (![...faixas, c.corteAprovacao].every(percentualValido)) {
    return 'Preencha as faixas e o corte com números inteiros de 0 a 100.';
  }
  if (!faixas.every((faixa, i) => i === 0 || faixas[i - 1] > faixa)) {
    return 'As faixas devem estar em ordem decrescente.';
  }
  if (c.escalaGlobal.some((rotulo) => !rotulo.trim())) {
    return 'Preencha os 5 rótulos da escala global.';
  }
  return null;
};