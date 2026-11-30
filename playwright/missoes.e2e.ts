import { execFileSync } from 'node:child_process';

// Container do docker/docker-compose.e2e.yml que roda o seed do aluno das missoes.
// Pode ser trocado por variavel de ambiente se o ambiente E2E usar outro nome.
const CONTAINER_QUIZ = process.env.E2E_CONTAINER_QUIZ ?? 'anatoquizup-backend-quiz';

const SCRIPT_RESTAURACAO = 'prisma:seed:e2e:missoes';

/**
 * Restaura o aluno de teste das missoes (missoes@seed.com) a um aluno que nunca jogou:
 * sem respostas, rodadas, missoes, XP, conquistas ou moedas no Quiz-Service. So mexe
 * nesse aluno; os demais dados do ambiente E2E ficam como estao.
 *
 * O banco do ambiente E2E nao expoe porta fixa no host, por isso a restauracao roda o
 * seed dentro do container. Use em `test.beforeEach` do teste de integracao das missoes.
 */
export function restaurarAlunoMissoes() {
  try {
    execFileSync('docker', ['exec', CONTAINER_QUIZ, 'npm', 'run', '--silent', SCRIPT_RESTAURACAO], {
      stdio: 'pipe',
      timeout: 120_000,
    });
  } catch (erro) {
    const saida = (erro as { stderr?: Buffer }).stderr?.toString().trim();
    throw new Error(
      `Nao foi possivel restaurar o aluno das missoes no container "${CONTAINER_QUIZ}". ` +
        `O ambiente E2E esta no ar (npm run e2e:complete)?${saida ? `\n${saida}` : ''}`,
    );
  }
}
