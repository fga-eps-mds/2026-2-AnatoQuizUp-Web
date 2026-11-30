import { testAluno as test, expect } from "../../../playwright/login.fixtures";

// E2E da US25 (Doc#196): paciente restrito ao caso e exames cadastrados.
//
// Roda contra o stack real (Web -> BFF -> ChatbotOSCE). So a Gemini e falsa
// (docker/gemini-fake), porque e um servico externo pago e instavel: com ela, o
// paciente responde sempre igual e o teste nao passa ou falha por sorte. O que a US25
// garante e codigo do projeto, e e isso que estes testes conferem:
//  - o resultado de cada exame sai do cadastro do caso, sem alteracao (nunca da IA);
//  - exame que o caso nao tem aparece como indisponivel, sem resultado inventado;
//  - nenhum resultado, exame fisico ou diagnostico chega ao navegador antes do pedido;
//  - os exames pedidos entram na transcricao usada pela avaliacao final.
// Que o paciente "nao revela o diagnostico" depende do comportamento da IA real e
// fica coberto pelos testes unitarios do prompt (simulacao-paciente.test.ts).

const OSCE_ENDPOINT = "http://localhost:14000/api/v1/ia/osce";

// Caso fixo do ChatbotOSCE (src/shared/constants/cenarios-osce.ts, id dor-toracica).
// Se o cadastro do caso mudar, estes textos precisam acompanhar.
const CASO = {
  id: "dor-toracica",
  titulo: "Dor no peito há 2 horas",
  diagnostico: "Síndrome coronariana aguda (angina/infarto)",
  eletrocardiograma:
    "Ritmo sinusal, FC 98 bpm. Infradesnivelamento do segmento ST de 1 mm em V4–V6.",
  exameFisico:
    "PA 160/95 mmHg, FC 98 bpm, afebril. Sudoreico. Tórax sem dor à palpação. Ausculta " +
    "cardíaca com bulhas rítmicas, sem sopros. Ausculta pulmonar sem alterações.",
};

// Falas fixas da Gemini falsa (docker/gemini-fake/server.mjs).
const FALA_PADRAO =
  "Começou faz umas duas horas, doutor. É um aperto no meio do peito.";
const FALA_PEDIDO_EXAME = "Pode pedir, doutor. Quero saber o que eu tenho.";

const abrirCaso = async (page: import("@playwright/test").Page) => {
  await page.goto("/aluno/osce");
  await expect(
    page.getByRole("heading", { name: "Simulação OSCE" }),
  ).toBeVisible();

  await page.getByText(CASO.titulo).click();
  await expect(page.getByRole("heading", { name: CASO.titulo })).toBeVisible();
  await page.getByRole("button", { name: "Iniciar atendimento" }).click();
};

const perguntar = async (
  page: import("@playwright/test").Page,
  texto: string,
) => {
  await page.getByPlaceholder(/Pergunte algo ao paciente/).fill(texto);
  await page
    .getByRole("button", { name: "Enviar pergunta ao paciente" })
    .click();
};

test.describe("Simulação OSCE — paciente restrito ao caso e exames (US25)", () => {
  test("exames cadastrados vêm do caso, os não cadastrados ficam indisponíveis e entram na avaliação", async ({
    page,
  }) => {
    await abrirCaso(page);

    await test.step("antes de qualquer pedido, nenhum resultado aparece na tela", async () => {
      await expect(page.getByText(CASO.eletrocardiograma)).toHaveCount(0);
      await expect(page.getByText(CASO.exameFisico)).toHaveCount(0);
      await expect(page.getByText(CASO.diagnostico)).toHaveCount(0);
    });

    await test.step("pergunta comum: só a fala do paciente, sem card de exame", async () => {
      await perguntar(page, "Qual é a sua queixa e desde quando ela começou?");

      await expect(page.getByText(FALA_PADRAO)).toBeVisible();
      await expect(
        page.getByRole("region", { name: /Resultado de exame/ }),
      ).toHaveCount(0);
    });

    await test.step("exame cadastrado: o resultado é o texto do caso, sem alteração", async () => {
      await perguntar(page, "Vou solicitar um eletrocardiograma.");

      await expect(page.getByText(FALA_PEDIDO_EXAME)).toBeVisible();
      const ecg = page.getByRole("region", {
        name: "Resultado de exame: Eletrocardiograma",
      });
      await expect(ecg).toBeVisible();
      await expect(
        ecg.getByText(CASO.eletrocardiograma, { exact: true }),
      ).toBeVisible();
    });

    await test.step("exame físico: os achados do caso aparecem inteiros", async () => {
      await perguntar(page, "Agora vou fazer o exame físico.");

      const exameFisico = page.getByRole("region", {
        name: "Resultado de exame: Exame físico",
      });
      await expect(exameFisico).toBeVisible();
      await expect(
        exameFisico.getByText(CASO.exameFisico, { exact: true }),
      ).toBeVisible();
    });

    await test.step("exame não cadastrado: indisponível, sem resultado inventado", async () => {
      await perguntar(page, "Quero também uma ressonância magnética.");

      await expect(
        page.getByText("Ressonância magnética: não disponível neste caso"),
      ).toBeVisible();
      await expect(
        page.getByRole("region", {
          name: "Resultado de exame: Ressonância magnética",
        }),
      ).toHaveCount(0);
      // Pedidos seguintes nao repetem os cards de exames ja entregues.
      await expect(
        page.getByRole("region", {
          name: "Resultado de exame: Eletrocardiograma",
        }),
      ).toHaveCount(1);
    });

    await test.step("a avaliação final recebe os exames pedidos", async () => {
      await page
        .getByRole("button", { name: "Encerrar e receber feedback" })
        .click();

      const feedback = page.getByRole("region", {
        name: "Resultado da estação OSCE",
      });
      await expect(feedback).toBeVisible();
      await expect(feedback.getByText(CASO.diagnostico)).toBeVisible();
      await expect(feedback.getByText("Aprovado")).toBeVisible();
      // A Gemini falsa lista no comentario os exames que leu na transcricao: prova que
      // os cards de exame foram enviados no historico e chegaram a avaliacao.
      await expect(
        feedback.getByText(
          "Exames entregues: Eletrocardiograma, Exame físico. Exames indisponíveis: Ressonância magnética.",
        ),
      ).toBeVisible();
    });
  });

  test("API: a lista de casos não expõe roteiro, exames nem diagnóstico", async ({
    page,
  }) => {
    // Abre o app so para ler o token da sessao do fixture.
    await page.goto("/aluno/osce");
    await expect(
      page.getByRole("heading", { name: "Simulação OSCE" }),
    ).toBeVisible();
    const token = await page.evaluate(() =>
      localStorage.getItem("access_token"),
    );

    const resposta = await page.request.get(`${OSCE_ENDPOINT}/cenarios`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(resposta.status()).toBe(200);

    const { cenarios } = (await resposta.json()) as {
      cenarios: Record<string, unknown>[];
    };
    const caso = cenarios.find((cenario) => cenario.id === CASO.id);
    expect(caso).toBeDefined();

    for (const cenario of cenarios) {
      for (const campoOculto of [
        "historiaSintomas",
        "exameFisico",
        "exames",
        "diagnosticoEsperado",
        "perfilPaciente",
        "rubrica",
      ]) {
        expect(cenario).not.toHaveProperty(campoOculto);
      }
    }

    const bruto = JSON.stringify(cenarios);
    expect(bruto).not.toContain(CASO.eletrocardiograma);
    expect(bruto).not.toContain(CASO.diagnostico);
  });
});
