export {
  alterarSenha,
  atualizarDadosAcademicos,
  atualizarDadosPessoais,
  ApelidoEmUsoError,
  SenhaAtualIncorretaError,
} from './model/editarContaService';
export type {
  AlterarSenhaPayload,
  AtualizarDadosAcademicosPayload,
  AtualizarDadosPessoaisPayload,
} from './model/editarContaService';
export { AlterarSenhaForm } from './ui/AlterarSenhaForm';
export { DadosAcademicosForm } from './ui/DadosAcademicosForm';
export { InformacoesPessoaisForm } from './ui/InformacoesPessoaisForm';
