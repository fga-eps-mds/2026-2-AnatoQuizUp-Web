import { execFileSync } from 'node:child_process';

// Containers do docker/docker-compose.e2e.yml que rodam os seeds de loja e avatar.
// Podem ser trocados por variavel de ambiente se o ambiente E2E usar outros nomes.
const CONTAINER_USUARIO = process.env.E2E_CONTAINER_USUARIO ?? 'anatoquizup-backend-user';
const CONTAINER_QUIZ = process.env.E2E_CONTAINER_QUIZ ?? 'anatoquizup-backend-quiz';

const SCRIPT_RESTAURACAO = 'prisma:seed:e2e:loja-avatar';

/**
 * Restaura os alunos de teste da loja e do avatar ao estado do seed: aparencia
 * salva (Usuario-Service) e carteira, compras e inventario (Quiz-Service). So mexe
 * nesses alunos; os demais dados do ambiente E2E ficam como estao.
 *
 * Os bancos do ambiente E2E nao expoem porta fixa no host, por isso a restauracao
 * roda o seed dentro dos containers. Use em `test.beforeEach`/`beforeAll` dos
 * cenarios que compram, equipam ou salvam o avatar.
 */
export function restaurarAlunosLojaAvatar() {
  for (const container of [CONTAINER_USUARIO, CONTAINER_QUIZ]) {
    try {
      execFileSync('docker', ['exec', container, 'npm', 'run', '--silent', SCRIPT_RESTAURACAO], {
        stdio: 'pipe',
        timeout: 120_000,
      });
    } catch (erro) {
      const saida = (erro as { stderr?: Buffer }).stderr?.toString().trim();
      throw new Error(
        `Nao foi possivel restaurar os alunos de teste no container "${container}". ` +
          `O ambiente E2E esta no ar (npm run e2e:complete)?${saida ? `\n${saida}` : ''}`,
      );
    }
  }
}
