// Gemini falsa para os testes E2E do OSCE (US25).
//
// O ChatbotOSCE roda de verdade no ambiente E2E, mas aponta GEMINI_BASE_URL para
// este servidor. Assim o teste nao gasta cota, nao depende da instabilidade da API
// do Google e sempre recebe a mesma resposta. O que continua sendo testado de
// verdade e o que e do projeto: o BFF, o ChatbotOSCE (montagem dos turnos, resultado
// literal dos exames, transcricao da avaliacao, pontuacao) e a tela.
//
// Regras, pela ultima fala do aluno (sem acento e em minusculas):
//  - cita um exame cadastrado no caso (nome ou apelido) -> examesSolicitados
//  - cita um exame conhecido que o caso nao tem          -> examesNaoCadastrados
//  - cita "exame fisico"                                  -> pediuExameFisico
//  - qualquer outra fala                                  -> FALA_PADRAO
// Na avaliacao final, todos os itens saem "competente", e o comentario final lista
// os exames que apareceram na transcricao, para o teste conferir que eles chegaram.
//
// Sem dependencias: roda com `node server.mjs` na imagem node:alpine.
import http from "node:http";

const PORTA = Number(process.env.PORT ?? 8080);

const FALA_PADRAO = "Pode perguntar, doutor. Eu respondo o que souber.";
const FALA_PEDIDO_EXAME = "Pode pedir, doutor. Quero saber o que eu tenho.";

// Exames que o aluno pode citar nos testes dos 3 casos, com os apelidos aceitos. A
// `chave` acha o nome cadastrado no caso (ex.: "tomografia" -> "Tomografia de cranio
// sem contraste"); o `nome` so aparece quando o caso NAO tem o exame.
const EXAMES_CONHECIDOS = [
  {
    nome: "Eletrocardiograma",
    chave: "eletrocardiograma",
    apelidos: ["eletrocardiograma", "ecg"],
  },
  {
    nome: "Ecocardiograma",
    chave: "ecocardiograma",
    apelidos: ["ecocardiograma"],
  },
  { nome: "Troponina", chave: "troponina", apelidos: ["troponina"] },
  {
    nome: "Radiografia de tórax",
    chave: "radiografia",
    apelidos: ["radiografia", "raio-x", "raio x"],
  },
  { nome: "Tomografia", chave: "tomografia", apelidos: ["tomografia"] },
  {
    nome: "Ressonância magnética",
    chave: "ressonancia",
    apelidos: ["ressonancia"],
  },
  {
    nome: "Punção lombar",
    chave: "puncao lombar",
    apelidos: ["puncao lombar", "liquor"],
  },
  { nome: "Hemograma completo", chave: "hemograma", apelidos: ["hemograma"] },
  {
    nome: "Ultrassonografia de abdome",
    chave: "ultrassonografia",
    apelidos: ["ultrassonografia", "ultrassom"],
  },
  {
    nome: "Exame de urina",
    chave: "exame de urina",
    apelidos: ["exame de urina", "eas"],
  },
];

const normalizar = (texto) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const contemPalavra = (texto, termo) =>
  new RegExp(
    `(^|[^a-z0-9])${termo.replace(/[-\s]/g, "[-\\s]")}([^a-z0-9]|$)`,
  ).test(texto);

const textosDoUltimoTurnoDoAluno = (contents = []) => {
  const doAluno = contents.filter((item) => item.role === "user");
  const ultimo = doAluno[doAluno.length - 1];
  return (ultimo?.parts ?? []).map((parte) => parte.text ?? "");
};

// O ChatbotOSCE junta no mesmo turno as notas dos exames ja entregues
// ("[Nota da simulacao: ...]") e a fala nova; so a fala nova conta como pedido.
const ultimaFalaDoAluno = (contents) =>
  textosDoUltimoTurnoDoAluno(contents)
    .filter((texto) => !texto.startsWith("[Nota da simulacao"))
    .at(-1) ?? "";

// Na avaliacao, a transcricao inteira vem num unico texto.
const transcricaoCompleta = (contents) =>
  textosDoUltimoTurnoDoAluno(contents).join("\n");

// Resposta do paciente (POST /osce/:id/mensagem).
const responderPaciente = (corpo, schema) => {
  const fala = normalizar(ultimaFalaDoAluno(corpo.contents));
  const cadastrados = schema.properties?.examesSolicitados?.items?.enum ?? [];

  const examesSolicitados = [];
  const examesNaoCadastrados = [];

  for (const exame of EXAMES_CONHECIDOS) {
    if (!exame.apelidos.some((apelido) => contemPalavra(fala, apelido)))
      continue;
    const cadastrado = cadastrados.find((nome) =>
      normalizar(nome).includes(exame.chave),
    );
    if (cadastrado) examesSolicitados.push(cadastrado);
    else examesNaoCadastrados.push(exame.nome);
  }

  const pediuExameFisico = contemPalavra(fala, "exame fisico");
  const pediuAlgo =
    pediuExameFisico || examesSolicitados.length || examesNaoCadastrados.length;

  return {
    fala: pediuAlgo ? FALA_PEDIDO_EXAME : FALA_PADRAO,
    pediuExameFisico,
    examesSolicitados,
    examesNaoCadastrados,
  };
};

// Avaliacao final (POST /osce/:id/finalizar): todos os itens competentes.
const responderAvaliacao = (corpo, schema) => {
  const transcricao = transcricaoCompleta(corpo.contents);
  const ids = schema.properties.itens.items.properties.id.enum ?? [];

  const entregues = [
    ...transcricao.matchAll(/\[Resultado entregue ao aluno — ([^\]]+)\]/g),
  ].map((achado) => achado[1]);
  const indisponiveis = [
    ...transcricao.matchAll(
      /\[Exame pedido pelo aluno e indisponivel no caso — ([^\]]+)\]/g,
    ),
  ].map((achado) => achado[1]);

  return {
    itens: ids.map((id) => ({
      id,
      nivel: "competente",
      justificativa: "Cumprido (E2E).",
    })),
    notaGlobal: "4",
    justificativaNotaGlobal: "Conduziu o atendimento com autonomia (E2E).",
    comentarioFinal:
      `Exames entregues: ${entregues.join(", ") || "nenhum"}. ` +
      `Exames indisponíveis: ${indisponiveis.join(", ") || "nenhum"}.`,
  };
};

const responderGeracao = (corpo) => {
  const schema = corpo.generationConfig?.responseSchema;

  if (schema?.properties?.fala)
    return JSON.stringify(responderPaciente(corpo, schema));
  if (schema?.properties?.itens)
    return JSON.stringify(responderAvaliacao(corpo, schema));

  // Botao "melhorar com IA" do editor: devolve o proprio texto.
  return ultimaFalaDoAluno(corpo.contents) || "Texto (E2E).";
};

const enviarJson = (resposta, status, corpo) => {
  resposta.writeHead(status, { "Content-Type": "application/json" });
  resposta.end(JSON.stringify(corpo));
};

const servidor = http.createServer((requisicao, resposta) => {
  if (requisicao.method === "GET" && requisicao.url === "/health") {
    return enviarJson(resposta, 200, { status: "ok" });
  }

  if (
    requisicao.method !== "POST" ||
    !/:generateContent$/.test(requisicao.url ?? "")
  ) {
    return enviarJson(resposta, 404, {
      error: { message: "Rota nao simulada." },
    });
  }

  let bruto = "";
  requisicao.on("data", (pedaco) => {
    bruto += pedaco;
  });
  requisicao.on("end", () => {
    try {
      const texto = responderGeracao(JSON.parse(bruto));
      enviarJson(resposta, 200, {
        candidates: [{ content: { role: "model", parts: [{ text: texto }] } }],
      });
    } catch (erro) {
      console.error("Erro ao processar requisicao:", erro);
      enviarJson(resposta, 400, { error: { message: "Requisicao invalida." } });
    }
  });
});

servidor.listen(PORTA, () => {
  console.log(`Gemini falsa ouvindo na porta ${PORTA}`);
});
