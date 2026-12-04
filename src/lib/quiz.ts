import { z } from "zod";
import type { Nota } from "./revisao.js";

export const TIPOS = ["multipla", "vf", "lacuna", "flashcard", "pares", "ordem"] as const;
export type Tipo = (typeof TIPOS)[number];

export const NOMES_TIPO: Record<Tipo, string> = {
  multipla: "Múltipla escolha",
  vf: "Verdadeiro ou falso",
  lacuna: "Completar lacuna",
  flashcard: "Flashcards",
  pares: "Associar pares",
  ordem: "Colocar em ordem",
};

// Separador de cada par em "opcoes" do tipo "pares": "termo :: definição".
export const SEPARADOR_PAR = "::";

export const OPCOES_VF = ["Verdadeiro", "Falso"];
export const LACUNA = "____";

// Formato que pedimos à IA. Todos os campos existem em todos os tipos porque as saídas
// estruturadas exigem campos obrigatórios; normalizarQuiz limpa o que não se aplica.
export const QuizSchema = z.object({
  tema: z.string(),
  perguntas: z.array(
    z.object({
      tipo: z.enum(TIPOS),
      pergunta: z.string(),
      opcoes: z.array(z.string()),
      correta: z.number().int(),
      resposta: z.string(),
      explicacao: z.string(),
      trecho: z.string(),
    }),
  ),
});

export interface Pergunta {
  // Ausente em quizzes salvos antes dos novos tipos: vale como múltipla escolha.
  tipo?: Tipo;
  pergunta: string;
  opcoes: string[];
  correta: number;
  // Lacuna: a palavra que falta. Flashcard: o verso do cartão.
  resposta?: string;
  explicacao: string;
  // Frase do material de onde a pergunta saiu (vazio no modo tema).
  trecho?: string;
}

export interface Quiz {
  tema: string;
  perguntas: Pergunta[];
}

export function tipoDe(p: Pergunta): Tipo {
  return p.tipo ?? "multipla";
}

export const NIVEIS = ["fácil", "médio", "difícil"] as const;
export type Nivel = (typeof NIVEIS)[number];

export const QUANTIDADES = [5, 8, 10, 15] as const;

export const LIMITE_TEXTO = 60_000;

export const PedidoSchema = z.discriminatedUnion("modo", [
  z.object({ modo: z.literal("tema"), tema: z.string().trim().min(2).max(200) }),
  z.object({ modo: z.literal("texto"), texto: z.string().trim().min(40).max(LIMITE_TEXTO) }),
]).and(
  z.object({
    quantidade: z.number().int().min(3).max(20),
    nivel: z.enum(NIVEIS),
    tipos: z.array(z.enum(TIPOS)).min(1).max(TIPOS.length).default(["multipla"]),
    // Idade de quem vai estudar: ajusta vocabulário e explicações.
    idade: z.number().int().min(5).max(18).optional(),
    // Começa o quiz com flashcards que resumem o material.
    miniaula: z.boolean().optional(),
  }),
);

export type Pedido = z.input<typeof PedidoSchema>;

const REGRAS_TIPO: Record<Tipo, string> = {
  multipla: `"multipla": 4 alternativas plausíveis em "opcoes", só uma certa; "correta" é o índice (0 a 3) dela. Varie a posição da certa. "resposta" vazio.`,
  vf: `"vf": uma afirmação em "pergunta" (sem "verdadeiro ou falso:" no texto); "opcoes" = ["Verdadeiro", "Falso"]; "correta" 0 se for verdadeira, 1 se for falsa. Equilibre verdadeiras e falsas. "resposta" vazio.`,
  lacuna: `"lacuna": uma frase do conteúdo com UMA palavra ou expressão curta trocada por ${LACUNA} em "pergunta"; "resposta" é o que falta (1 a 3 palavras, sem artigo). "opcoes" tem 3 palavras erradas mas plausíveis (um banco de palavras para tocar) e "correta" -1.`,
  flashcard: `"flashcard": "pergunta" é a frente do cartão (um conceito, termo ou pergunta curta); "resposta" é o verso (1 ou 2 frases). "opcoes" vazio e "correta" -1.`,
  pares: `"pares": "pergunta" é uma instrução curta (ex.: "Ligue cada termo à sua definição"); "opcoes" tem 4 itens no formato "termo ${SEPARADOR_PAR} definição", cada lado com até 6 palavras e sem repetir termos. "resposta" vazio e "correta" -1.`,
  ordem: `"ordem": "pergunta" é uma instrução curta (ex.: "Coloque as etapas do ciclo da água em ordem"); "opcoes" tem de 3 a 5 etapas curtas JÁ NA ORDEM CORRETA (o app embaralha). "resposta" vazio e "correta" -1.`,
};

function anoEscolar(idade: number): string {
  if (idade >= 6 && idade <= 14) return ` (aproximadamente o ${idade - 5}º ano do ensino fundamental)`;
  if (idade >= 15) return " (ensino médio)";
  return "";
}

export function montarPrompt(pedido: Pedido): string {
  const tipos = pedido.tipos?.length ? pedido.tipos : ["multipla" as const];
  const regras = pedido.miniaula && !tipos.includes("flashcard") ? [...tipos, "flashcard" as const] : tipos;
  const publico = pedido.idade
    ? `\nO quiz é para um(a) estudante de ${pedido.idade} anos${anoEscolar(pedido.idade)}. Use frases curtas, vocabulário dessa idade, exemplos do dia a dia e explicações de no máximo 2 frases. Priorize as ideias principais do material, não detalhes de rodapé ou legenda.`
    : "";
  const miniaula = pedido.miniaula
    ? `\nAlém das ${pedido.quantidade} perguntas, comece o quiz com 4 flashcards ("flashcard") que resumem os conceitos-chave do material, do mais importante ao menos importante.`
    : "";
  const mistura =
    tipos.length === 1
      ? `Todas as perguntas são do tipo "${tipos[0]}".`
      : `Distribua as perguntas de forma equilibrada entre os tipos: ${tipos.map((t) => `"${t}"`).join(", ")}.`;
  const base = `Você é um professor criando um quiz de estudo em português do Brasil.
Crie exatamente ${pedido.quantidade} perguntas, nível ${pedido.nivel}. ${mistura}${miniaula}${publico}
Regras de cada tipo:
${regras.map((t) => `- ${REGRAS_TIPO[t]}`).join("\n")}
As alternativas erradas devem ser plausíveis para quem não estudou. Não repita perguntas nem cubra o mesmo fato duas vezes.
Na explicação, ensine: diga em 1 a 3 frases por que a resposta está certa.
"tema" é um título curto para o quiz.`;

  if (pedido.modo === "tema") {
    return `${base}\n"trecho" fica vazio.\n\nTema: ${pedido.tema}`;
  }
  return `${base}
Em "trecho", copie a frase do material (no máximo 300 caracteres) que sustenta a resposta.

Use SOMENTE as informações do material abaixo. Não invente fatos que não estejam nele.
<material>
${pedido.texto}
</material>`;
}

const LIMITE_TRECHO = 400;

function normalizarPergunta(p: z.infer<typeof QuizSchema>["perguntas"][number]): Pergunta | null {
  const pergunta = p.pergunta.trim();
  const explicacao = p.explicacao.trim();
  const trecho = p.trecho.trim().slice(0, LIMITE_TRECHO);
  const resposta = p.resposta.trim();
  if (!pergunta) return null;

  switch (p.tipo) {
    case "multipla": {
      const opcoes = p.opcoes.map((o) => o.trim()).filter(Boolean);
      if (opcoes.length < 2 || opcoes.length > 6 || p.correta < 0 || p.correta >= opcoes.length) return null;
      return { tipo: "multipla", pergunta, opcoes, correta: p.correta, explicacao, trecho };
    }
    case "vf":
      if (p.correta !== 0 && p.correta !== 1) return null;
      return { tipo: "vf", pergunta, opcoes: [...OPCOES_VF], correta: p.correta, explicacao, trecho };
    case "lacuna": {
      if (!resposta) return null;
      // A IA às vezes usa outra quantidade de sublinhados; padroniza ou põe a lacuna no fim.
      const comLacuna = /_{2,}/.test(pergunta) ? pergunta.replace(/_{2,}/, LACUNA) : `${pergunta} ${LACUNA}`;
      // Banco de palavras: as erradas que a IA sugeriu, sem repetir a certa nem entre si.
      const vistas = new Set([simplificar(resposta)]);
      const banco = p.opcoes
        .map((o) => o.trim())
        .filter((o) => {
          const k = simplificar(o);
          if (!o || !k || vistas.has(k)) return false;
          vistas.add(k);
          return true;
        })
        .slice(0, 3);
      return { tipo: "lacuna", pergunta: comLacuna, opcoes: banco, correta: -1, resposta, explicacao, trecho };
    }
    case "pares": {
      const itens = p.opcoes.map((o) => o.trim()).filter((o) => paresValidos(o));
      if (itens.length < 3 || itens.length > 6) return null;
      return { tipo: "pares", pergunta, opcoes: itens, correta: -1, explicacao, trecho };
    }
    case "ordem": {
      const etapas = p.opcoes.map((o) => o.trim()).filter(Boolean);
      if (etapas.length < 3 || etapas.length > 6) return null;
      return { tipo: "ordem", pergunta, opcoes: etapas, correta: -1, explicacao, trecho };
    }
    case "flashcard":
      if (!resposta) return null;
      return { tipo: "flashcard", pergunta, opcoes: [], correta: -1, resposta, explicacao, trecho };
    default:
      return null;
  }
}

// Descarta perguntas malformadas em vez de falhar o quiz inteiro.
export function normalizarQuiz(bruto: z.infer<typeof QuizSchema>): Quiz | null {
  const perguntas = bruto.perguntas.map(normalizarPergunta).filter((p): p is Pergunta => p !== null);
  if (perguntas.length === 0) return null;
  return { tema: bruto.tema.trim() || "Quiz", perguntas };
}

// Lacuna: aceita diferença de maiúsculas, acentos, pontuação, artigo inicial e um erro de digitação.
export function simplificar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/^\s*(o|a|os|as|um|uma|the)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = guardado;
    }
  }
  return linha[b.length];
}

export function conferirLacuna(digitada: string, esperada: string): boolean {
  const a = simplificar(digitada);
  const b = simplificar(esperada);
  if (!a) return false;
  if (a === b) return true;
  return b.length >= 5 && distancia(a, b) <= 1;
}

function paresValidos(o: string): boolean {
  const [termo, ...resto] = o.split(SEPARADOR_PAR);
  return !!termo?.trim() && !!resto.join(SEPARADOR_PAR).trim();
}

export interface Par {
  termo: string;
  definicao: string;
}

// Lê os pares de uma pergunta do tipo "pares", ignorando linhas sem os dois lados.
export function paresDe(p: Pergunta): Par[] {
  return p.opcoes.filter(paresValidos).map((o) => {
    const [termo, ...resto] = o.split(SEPARADOR_PAR);
    return { termo: termo.trim(), definicao: resto.join(SEPARADOR_PAR).trim() };
  });
}

// Palavras do banco de uma lacuna (a certa e as erradas), ou [] se a lacuna é só de digitar.
export function bancoDe(p: Pergunta): string[] {
  return p.opcoes.length >= 2 ? [p.resposta ?? "", ...p.opcoes] : [];
}

export function embaralhar<T>(itens: readonly T[], sorteio: () => number = Math.random): T[] {
  const r = [...itens];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// Ordem embaralhada que nunca sai igual à certa (quando há mais de um item).
export function embaralharOrdem(n: number, sorteio: () => number = Math.random): number[] {
  const certa = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return certa;
  let r = embaralhar(certa, sorteio);
  for (let t = 0; t < 10 && r.every((v, i) => v === i); t++) r = embaralhar(certa, sorteio);
  if (r.every((v, i) => v === i)) r = [...certa.slice(1), certa[0]];
  return r;
}

// Na segunda chance de uma múltipla escolha as alternativas trocam de lugar.
export function embaralharPergunta(p: Pergunta, sorteio: () => number = Math.random): Pergunta {
  if (tipoDe(p) !== "multipla") return p;
  const ordem = embaralhar(p.opcoes.map((_, i) => i), sorteio);
  return { ...p, opcoes: ordem.map((i) => p.opcoes[i]), correta: ordem.indexOf(p.correta) };
}

// Texto da resposta certa, para mostrar em qualquer tipo.
export function respostaCerta(p: Pergunta): string {
  const t = tipoDe(p);
  if (t === "lacuna" || t === "flashcard") return p.resposta ?? "";
  if (t === "pares") return paresDe(p).map((x) => `${x.termo} = ${x.definicao}`).join("; ");
  if (t === "ordem") return p.opcoes.join(" → ");
  return p.opcoes[p.correta] ?? "";
}

export type { Nota } from "./revisao.js";

export interface Resposta {
  indice: number;
  // Índice escolhido (múltipla e V/F); -1 nos tipos sem alternativas.
  escolhida: number;
  // Vale a primeira tentativa: é ela que alimenta o painel.
  certo: boolean;
  // O que o aluno digitou na lacuna (ou a ordem montada, na pergunta de ordem).
  digitada?: string;
  // Tentativas erradas dentro da pergunta (pares).
  erros?: number;
  nota?: Nota;
}

export function notaDe(r: Resposta): Nota {
  return r.nota ?? (r.certo ? "bom" : "erro");
}

export function respostaDoAluno(p: Pergunta, r: Resposta): string {
  const t = tipoDe(p);
  if (t === "lacuna") return r.digitada || "(em branco)";
  if (t === "flashcard") return r.certo ? "lembrei" : "não lembrei";
  if (t === "pares") return r.certo ? "todos os pares sem erro" : `${r.erros ?? 0} erro(s) ao ligar`;
  if (t === "ordem") return r.digitada || "(sem resposta)";
  return p.opcoes[r.escolhida] ?? "";
}

// Mini-aula: transforma as perguntas de um quiz em cartões para estudar antes de tentar de novo.
export function miniAulaDe(quiz: Quiz): Quiz {
  const perguntas: Pergunta[] = quiz.perguntas.map((p) => {
    const t = tipoDe(p);
    const frente = t === "lacuna" ? p.pergunta.replace(LACUNA, "…") : t === "vf" ? `Verdadeiro ou falso? ${p.pergunta}` : p.pergunta;
    return { tipo: "flashcard", pergunta: frente, opcoes: [], correta: -1, resposta: respostaCerta(p), explicacao: p.explicacao, trecho: p.trecho };
  });
  return { tema: `Mini-aula: ${quiz.tema}`, perguntas };
}

export function percentual(respostas: Resposta[]): number {
  if (respostas.length === 0) return 0;
  const acertos = respostas.filter((r) => r.certo).length;
  return Math.round((acertos / respostas.length) * 100);
}

export function mensagemResultado(pct: number): string {
  if (pct === 100) return "Gabaritou! Que tal subir o nível?";
  if (pct >= 70) return `${pct}% de acerto. Revise as erradas abaixo.`;
  return `${pct}% de acerto. Leia as explicações e tente as erradas de novo.`;
}
