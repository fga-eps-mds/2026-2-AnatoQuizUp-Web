import type { ConfiguracaoAvaliacao } from './types';

// Valores aplicados pelo botao "Usar padrao" (US27).
export const criarConfiguracaoPadrao = (): ConfiguracaoAvaliacao => ({
  faixaExcelente: 90,
  faixaBom: 75,
  faixaSuficiente: 60,
  faixaLimitrofe: 50,
  corteAprovacao: 60,
  itemCriticoReprova: true,
  escalaGlobal: [
    'Reprovação clara',
    'Limítrofe',
    'Aprovação',
    'Boa aprovação',
    'Aprovação excelente',
  ],
  liberarResultado: true,
});