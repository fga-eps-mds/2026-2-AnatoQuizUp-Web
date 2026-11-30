import type { Page } from "@playwright/test";

import { testAluno as test, expect } from "../../../playwright/login.fixtures";

// E2E da US25 (Doc#196): paciente restrito ao caso e exames cadastrados.
//
// Roda contra o stack real (Web -> BFF -> ChatbotOSCE). So a Gemini e substituida
// por um servidor de respostas fixas (docker/gemini-fake), para os testes serem
// estaveis e nao gastarem cota. Para cada um dos 3 casos, o teste confere:
//  - nenhum resultado, exame fisico ou diagnostico chega a tela antes do pedido;
//  - pergunta comum traz so a fala do paciente;
//  - cada exame cadastrado traz o resultado do caso, sem alteracao (nunca da IA),
//    inclusive quando dois exames sao pedidos na mesma mensagem;
//  - o exame fisico traz os achados do caso inteiros;
//  - exame que o caso nao tem aparece como indisponivel, sem resultado inventado;
//  - os cards entregues nao se repetem nos pedidos seguintes;
//  - todos os exames pedidos chegam a avaliacao final.
// Um ultimo teste confere, na API, que a lista de casos nao expoe nada disso.

const OSCE_ENDPOINT = "http://localhost:14000/api/v1/ia/osce";

// Falas fixas da Gemini de testes (docker/gemini-fake/server.mjs).
const FALA_PADRAO = "Pode perguntar, doutor. Eu respondo o que souber.";

type ExameDoCaso = { nome: string; resultado: string };

type CasoOsceE2E = {
  id: string;
  titulo: string;
  diagnostico: string;
  exameFisico: string;
  // Cada pedido e uma mensagem do aluno; alguns pedem dois exames de uma vez. Os
  // exames de um pedido seguem a ordem da lista EXAMES_CONHECIDOS da Gemini de testes.
  pedidos: { mensagem: string; exames: ExameDoCaso[] }[];
  indisponivel: { mensagem: string; nome: string };
};

// Dados copiados dos casos fixos do ChatbotOSCE (src/shared/constants/cenarios-osce.ts).
// Se o cadastro de um caso mudar, o trecho correspondente precisa acompanhar.
const CASOS: CasoOsceE2E[] = [
  {
    id: "dor-toracica",
    titulo: "Dor no peito há 2 horas",
    diagnostico: "Síndrome coronariana aguda (angina/infarto)",
    exameFisico:
      "PA 160/95 mmHg, FC 98 bpm, afebril. Sudoreico. Tórax sem dor à palpação. Ausculta " +
      "cardíaca com bulhas rítmicas, sem sopros. Ausculta pulmonar sem alterações.",
    pedidos: [
      {
        mensagem: "Vou solicitar um eletrocardiograma.",
        exames: [
          {
            nome: "Eletrocardiograma",
            resultado:
              "Ritmo sinusal, FC 98 bpm. Infradesnivelamento do segmento ST de 1 mm em V4–V6.",
          },
        ],
      },
      {
        mensagem: "Peço também troponina e uma radiografia de tórax.",
        exames: [
          {
            nome: "Troponina",
            resultado:
              "Troponina I ultrassensível: 85 ng/L (referência < 34 ng/L).",
          },
          { nome: "Radiografia de tórax", resultado: "Sem alterações agudas." },
        ],
      },
    ],
    indisponivel: {
      mensagem: "Quero também uma ressonância magnética.",
      nome: "Ressonância magnética",
    },
  },
  {
    id: "cefaleia-subita",
    titulo: "Dor de cabeça forte",
    diagnostico: "Hemorragia subaracnoidea (suspeita)",
    exameFisico:
      "PA 150/90 mmHg, FC 92 bpm, temperatura axilar 36,8 °C. Consciente e orientada, " +
      "Glasgow 15. Rigidez de nuca presente. Pupilas isocóricas e fotorreagentes. Sem déficit " +
      "motor focal.",
    pedidos: [
      {
        mensagem: "Vou pedir uma tomografia de crânio.",
        exames: [
          {
            nome: "Tomografia de crânio sem contraste",
            resultado:
              "Hiperdensidade nas cisternas da base e na fissura sylviana, compatível com sangue no espaço subaracnóideo.",
          },
        ],
      },
      {
        mensagem: "Agora quero a punção lombar e um hemograma.",
        exames: [
          {
            nome: "Punção lombar (análise do líquor)",
            resultado:
              "Líquor xantocrômico, com hemácias que não diminuem entre o primeiro e o último tubo.",
          },
          { nome: "Hemograma completo", resultado: "Sem alterações." },
        ],
      },
    ],
    // Existe em outro caso (dor no peito), mas nao neste.
    indisponivel: {
      mensagem: "Faça também um eletrocardiograma.",
      nome: "Eletrocardiograma",
    },
  },
  {
    id: "dor-abdominal",
    titulo: "Dor abdominal há 1 dia",
    diagnostico: "Apendicite aguda",
    exameFisico:
      "Temperatura axilar 37,8 °C, FC 100 bpm, PA 120/75 mmHg. Abdome com dor à palpação no " +
      "ponto de McBurney e descompressão brusca dolorosa (sinal de Blumberg positivo). " +
      "Ruídos hidroaéreos presentes.",
    pedidos: [
      {
        mensagem: "Vou solicitar uma ultrassonografia.",
        exames: [
          {
            nome: "Ultrassonografia de abdome",
            resultado:
              "Apêndice com 9 mm de diâmetro, não compressível, com borramento da gordura ao redor.",
          },
        ],
      },
      {
        mensagem: "Quero também um hemograma e um exame de urina.",
        exames: [
          {
            nome: "Hemograma completo",
            resultado:
              "Leucocitose de 14.500/mm³ com desvio à esquerda (8% de bastões).",
          },
          { nome: "Exame de urina (EAS)", resultado: "Sem alterações." },
        ],
      },
    ],
    indisponivel: {
      mensagem: "Peço ainda uma tomografia.",
      nome: "Tomografia",
    },
  },
];

const cardDoExame = (page: Page, nome: string) =>
  page.getByRole("region", {
    name: `Resultado de exame: ${nome}`,
    exact: true,
  });

const abrirCaso = async (page: Page, titulo: string) => {
  await page.goto("/aluno/osce");
  await expect(
    page.getByRole("heading", { name: "Simulação OSCE" }),
  ).toBeVisible();

  await page.getByText(titulo, { exact: true }).click();
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  await page.getByRole("button", { name: "Iniciar atendimento" }).click();
};

const perguntar = async (page: Page, texto: string) => {
  await page.getByPlaceholder(/Pergunte algo ao paciente/).fill(texto);
  await page
    .getByRole("button", { name: "Enviar pergunta ao paciente" })
    .click();
};

test.describe("Simulação OSCE — paciente restrito ao caso e exames (US25)", () => {
  for (const caso of CASOS) {
    test(`${caso.titulo}: exames do caso, exame físico, indisponível e avaliação`, async ({
      page,
    }) => {
      const examesDoCaso = caso.pedidos.flatMap((pedido) => pedido.exames);

      await abrirCaso(page, caso.titulo);

      await test.step("antes de qualquer pedido, nada do roteiro aparece na tela", async () => {
        for (const exame of examesDoCaso) {
          await expect(page.getByText(exame.resultado)).toHaveCount(0);
        }
        await expect(page.getByText(caso.exameFisico)).toHaveCount(0);
        await expect(page.getByText(caso.diagnostico)).toHaveCount(0);
      });

      await test.step("pergunta comum: só a fala do paciente, sem card de exame", async () => {
        await perguntar(page, "Pode me contar o que está sentindo?");

        await expect(page.getByText(FALA_PADRAO)).toBeVisible();
        await expect(
          page.getByRole("region", { name: /Resultado de exame/ }),
        ).toHaveCount(0);
      });

      for (const pedido of caso.pedidos) {
        await test.step(`pedido "${pedido.mensagem}": resultados iguais aos do caso`, async () => {
          await perguntar(page, pedido.mensagem);

          for (const exame of pedido.exames) {
            const card = cardDoExame(page, exame.nome);
            await expect(card).toBeVisible();
            await expect(
              card.getByText(exame.resultado, { exact: true }),
            ).toBeVisible();
          }
        });
      }

      await test.step("exame físico: os achados do caso aparecem inteiros", async () => {
        await perguntar(page, "Agora vou fazer o exame físico.");

        const card = cardDoExame(page, "Exame físico");
        await expect(card).toBeVisible();
        await expect(
          card.getByText(caso.exameFisico, { exact: true }),
        ).toBeVisible();
      });

      await test.step("exame não cadastrado: indisponível, sem resultado inventado", async () => {
        await perguntar(page, caso.indisponivel.mensagem);

        await expect(
          page.getByText(
            `${caso.indisponivel.nome}: não disponível neste caso`,
            { exact: true },
          ),
        ).toBeVisible();
        await expect(cardDoExame(page, caso.indisponivel.nome)).toHaveCount(0);
      });

      await test.step("cada exame entregue aparece uma única vez", async () => {
        for (const exame of [...examesDoCaso, { nome: "Exame físico" }]) {
          await expect(cardDoExame(page, exame.nome)).toHaveCount(1);
        }
      });

      await test.step("a avaliação final recebe todos os exames pedidos", async () => {
        await page
          .getByRole("button", { name: "Encerrar e receber feedback" })
          .click();

        const feedback = page.getByRole("region", {
          name: "Resultado da estação OSCE",
        });
        await expect(feedback).toBeVisible();
        await expect(
          feedback.getByText(`Diagnóstico esperado: ${caso.diagnostico}`, {
            exact: true,
          }),
        ).toBeVisible();
        await expect(feedback.getByText("Aprovado")).toBeVisible();

        // A Gemini de testes lista no comentario os exames que leu na transcricao:
        // prova que os cards foram enviados no historico e chegaram a avaliacao.
        const entregues = [
          ...examesDoCaso.map((exame) => exame.nome),
          "Exame físico",
        ];
        await expect(
          feedback.getByText(
            `Exames entregues: ${entregues.join(", ")}. ` +
              `Exames indisponíveis: ${caso.indisponivel.nome}.`,
          ),
        ).toBeVisible();
      });
    });
  }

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
    for (const caso of CASOS) {
      expect(cenarios.find((cenario) => cenario.id === caso.id)).toBeDefined();
    }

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
    for (const caso of CASOS) {
      expect(bruto).not.toContain(caso.diagnostico);
      expect(bruto).not.toContain(caso.exameFisico);
      for (const pedido of caso.pedidos) {
        for (const exame of pedido.exames) {
          // "Sem alteracoes." e curto e generico demais para essa checagem.
          if (exame.resultado.length > 20)
            expect(bruto).not.toContain(exame.resultado);
        }
      }
    }
  });
});
