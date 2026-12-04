import { describe, expect, it } from "vitest";
import type { QuizSalvo } from "./dados";
import { problemaDaPergunta } from "./editar";
import { calcularSequencia } from "./meta";
import { escolherChefao, escolherMissao } from "./missao";
import { montarPainel, resumoSemanal } from "./painel";
import {
  aplicarProtetor,
  aplicarRecompensas,
  calcularMedalha,
  calcularXp,
  completarProgresso,
  mesclarProgresso,
  nivelDe,
  PROGRESSO_INICIAL,
  sortearBau,
  type Progresso,
} from "./progresso";
import {
  bancoDe,
  embaralhar,
  embaralharOrdem,
  embaralharPergunta,
  miniAulaDe,
  montarPrompt,
  normalizarQuiz,
  paresDe,
  respostaCerta,
  type Pergunta,
} from "./quiz";
import { proximaAgenda, type Agenda } from "./revisao";

const vazio = { opcoes: [] as string[], correta: -1, resposta: "", explicacao: "", trecho: "" };
const sorteioFixo = (valores: number[]) => {
  let i = 0;
  return () => valores[i++ % valores.length];
};

describe("novos tipos de pergunta", () => {
  it("normaliza pares e ordem e descarta os incompletos", () => {
    const quiz = normalizarQuiz({
      tema: "Ciclo",
      perguntas: [
        { ...vazio, tipo: "pares", pergunta: "Ligue", opcoes: ["Sol :: estrela", "Lua :: satélite", "Terra :: planeta", "sem separador"] },
        { ...vazio, tipo: "pares", pergunta: "Poucos", opcoes: ["a :: b", "c :: d"] },
        { ...vazio, tipo: "ordem", pergunta: "Ordene", opcoes: ["Evaporação", "Condensação", "Chuva"] },
        { ...vazio, tipo: "ordem", pergunta: "Curta", opcoes: ["só uma", "duas"] },
      ],
    });
    expect(quiz?.perguntas.map((p) => p.tipo)).toEqual(["pares", "ordem"]);
    expect(paresDe(quiz!.perguntas[0])).toEqual([
      { termo: "Sol", definicao: "estrela" },
      { termo: "Lua", definicao: "satélite" },
      { termo: "Terra", definicao: "planeta" },
    ]);
    expect(respostaCerta(quiz!.perguntas[1])).toBe("Evaporação → Condensação → Chuva");
  });

  it("lacuna guarda um banco sem repetir a resposta certa", () => {
    const quiz = normalizarQuiz({
      tema: "x",
      perguntas: [{ ...vazio, tipo: "lacuna", pergunta: "A ___ brilha.", resposta: "Lua", opcoes: ["lua", "Sol", "sol", "Estrela", "Cometa"] }],
    });
    const p = quiz!.perguntas[0];
    expect(p.opcoes).toEqual(["Sol", "Estrela", "Cometa"]);
    expect(bancoDe(p).sort()).toEqual(["Cometa", "Estrela", "Lua", "Sol"]);
    expect(bancoDe({ ...p, opcoes: [] })).toEqual([]);
  });

  it("embaralhar mantém os itens e a ordem embaralhada nunca sai igual à certa", () => {
    expect(embaralhar([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
    for (const n of [2, 3, 5]) {
      expect(embaralharOrdem(n, sorteioFixo([0.99]))).not.toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });

  it("na segunda chance a múltipla escolha troca de lugar sem perder a certa", () => {
    const p: Pergunta = { tipo: "multipla", pergunta: "?", opcoes: ["a", "b", "c", "d"], correta: 2, explicacao: "" };
    const e = embaralharPergunta(p, sorteioFixo([0.1, 0.9, 0.4]));
    expect(e.opcoes.sort()).toEqual(["a", "b", "c", "d"]);
    expect(embaralharPergunta(p).opcoes[embaralharPergunta(p).correta]).toBeDefined();
    const x = embaralharPergunta(p, sorteioFixo([0.3, 0.6, 0.1]));
    expect(x.opcoes[x.correta]).toBe("c");
  });

  it("o editor exige o mínimo de cada tipo", () => {
    const base = { id: "1", explicacao: "", correta: -1 };
    expect(problemaDaPergunta({ ...base, tipo: "pares", pergunta: "?", opcoes: ["a :: b", "sem"] })).toMatch(/2 pares/);
    expect(problemaDaPergunta({ ...base, tipo: "pares", pergunta: "?", opcoes: ["a :: b", "c :: d"] })).toBeNull();
    expect(problemaDaPergunta({ ...base, tipo: "ordem", pergunta: "?", opcoes: ["só", " "] })).toMatch(/2 etapas/);
    expect(problemaDaPergunta({ ...base, tipo: "ordem", pergunta: "?", opcoes: ["um", "dois"] })).toBeNull();
  });

  it("mini-aula vira cartões com a resposta certa no verso", () => {
    const quiz = miniAulaDe({
      tema: "Água",
      perguntas: [
        { tipo: "multipla", pergunta: "Quem evapora?", opcoes: ["Água", "Pedra"], correta: 0, explicacao: "Calor." },
        { tipo: "lacuna", pergunta: "A ____ evapora.", opcoes: [], correta: -1, resposta: "água", explicacao: "" },
      ],
    });
    expect(quiz.tema).toBe("Mini-aula: Água");
    expect(quiz.perguntas.map((p) => [p.tipo, p.resposta])).toEqual([["flashcard", "Água"], ["flashcard", "água"]]);
    expect(quiz.perguntas[1].pergunta).toBe("A … evapora.");
  });
});

describe("prompt para a idade e mini-aula", () => {
  it("inclui a idade, o ano escolar e as regras de flashcard da mini-aula", () => {
    const prompt = montarPrompt({ modo: "texto", texto: "x".repeat(50), quantidade: 8, nivel: "médio", tipos: ["multipla"], idade: 10, miniaula: true });
    expect(prompt).toContain("10 anos");
    expect(prompt).toContain("5º ano");
    expect(prompt).toContain("4 flashcards");
    expect(prompt).toContain('"flashcard"');
  });

  it("não fala de idade nem mini-aula quando não pedidas", () => {
    const prompt = montarPrompt({ modo: "tema", tema: "Frações", quantidade: 5, nivel: "fácil", tipos: ["multipla"] });
    expect(prompt).not.toContain("anos");
    expect(prompt).not.toContain("mini");
  });
});

describe("SM-2 com três notas", () => {
  const DIA = "2026-10-26";
  it("acertar na segunda chance cai mais devagar que acertar de primeira e mais rápido que o fácil", () => {
    const base = proximaAgenda(proximaAgenda(undefined, true, DIA), true, DIA);
    const facil = proximaAgenda(base, "facil", DIA);
    const bom = proximaAgenda(base, "bom", DIA);
    const dificil = proximaAgenda(base, "dificil", DIA);
    expect(facil.facilidade).toBeGreaterThan(bom.facilidade);
    expect(bom.facilidade).toBeGreaterThan(dificil.facilidade);
    expect(dificil.repeticoes).toBe(base.repeticoes + 1);
    expect(proximaAgenda(base, "erro", DIA).repeticoes).toBe(0);
  });
});

describe("progresso", () => {
  it("sobe de nível com o XP", () => {
    expect(nivelDe(0)).toMatchObject({ nivel: 1, nome: "Faísca" });
    expect(nivelDe(40).nivel).toBe(2);
    expect(nivelDe(159).nivel).toBe(2);
    expect(nivelDe(160).nivel).toBe(3);
    expect(nivelDe(60).fracao).toBeCloseTo((60 - 40) / (160 - 40));
  });

  it("calcula o XP: acerto, revisão em dia e segunda chance", () => {
    expect(
      calcularXp([
        { certo: true, recuperada: false, emDia: false },
        { certo: true, recuperada: false, emDia: true },
        { certo: false, recuperada: true, emDia: false },
        { certo: false, recuperada: false, emDia: false },
      ]),
    ).toBe(10 + 15 + 5);
  });

  const agenda = (intervalo: number, repeticoes = 3): Agenda => ({ repeticoes, intervalo, facilidade: 2.5, proxima: "2026-11-01" });
  const chaves = ["q/1", "q/2", "q/3", "q/4"];

  it("medalha vem do domínio real e o ouro exige o chefão", () => {
    expect(calcularMedalha(chaves, {}, false)).toBe("nenhuma");
    expect(calcularMedalha(chaves, Object.fromEntries(chaves.map((c) => [c, agenda(1, 1)])), false)).toBe("bronze");
    expect(calcularMedalha(chaves, Object.fromEntries(chaves.map((c) => [c, agenda(7)])), false)).toBe("prata");
    const longas = Object.fromEntries(chaves.map((c) => [c, agenda(30)]));
    expect(calcularMedalha(chaves, longas, false)).toBe("prata");
    expect(calcularMedalha(chaves, longas, true)).toBe("ouro");
    expect(calcularMedalha(["q/1", "q/2"], longas, true)).toBe("nenhuma");
  });

  it("protetor segura um dia perdido e um novo vem a cada 3 dias seguidos", () => {
    const meta = 10;
    const com1: Progresso = { ...PROGRESSO_INICIAL, protetores: 1 };
    // Bateu a meta de 22 e 23; faltou o dia 24; hoje é 25.
    const estudo = { meta, dias: { "2026-10-22": 12, "2026-10-23": 10 } };
    const salvo = aplicarProtetor(estudo, com1, "2026-10-25");
    expect(salvo.protetores).toBe(0);
    expect(salvo.protegidos).toEqual(["2026-10-24"]);
    expect(calcularSequencia(estudo, "2026-10-25", salvo.protegidos).dias).toBe(2);
    // Sem protetor, a sequência quebra.
    expect(aplicarProtetor(estudo, PROGRESSO_INICIAL, "2026-10-25")).toBe(PROGRESSO_INICIAL);
    // Três dias seguidos rendem um protetor, uma vez só.
    const tres = { meta, dias: { "2026-10-23": 10, "2026-10-24": 10, "2026-10-25": 10 } };
    const ganhou = aplicarProtetor(tres, PROGRESSO_INICIAL, "2026-10-25");
    expect(ganhou.protetores).toBe(1);
    expect(aplicarProtetor(tres, ganhou, "2026-10-25")).toBe(ganhou);
  });

  it("baú dá figurinha nova ou XP e o álbum nunca repete", () => {
    const xp = sortearBau(PROGRESSO_INICIAL, sorteioFixo([0.9, 0.5]));
    expect(xp.tipo).toBe("xp");
    const fig = sortearBau(PROGRESSO_INICIAL, sorteioFixo([0.1, 0.0]));
    expect(fig).toMatchObject({ tipo: "figurinha" });
    const p = aplicarRecompensas(PROGRESSO_INICIAL, [fig, fig, { tipo: "xp", xp: 20 }]);
    expect(p.figurinhas).toHaveLength(2);
    expect(p.xp).toBe(20);
  });

  it("junta o progresso de dois aparelhos sem perder nada", () => {
    const a: Progresso = { ...PROGRESSO_INICIAL, xp: 100, figurinhas: ["raposa", "coruja"], medalhas: { q: "bronze" }, recordes: { q: { ms: 5000, acertos: 8, total: 10 } } };
    const b: Progresso = { ...PROGRESSO_INICIAL, xp: 150, figurinhas: ["raposa", "panda"], medalhas: { q: "prata" }, recordes: { q: { ms: 4000, acertos: 8, total: 10 } } };
    const m = mesclarProgresso(a, b);
    expect(m.xp).toBe(150);
    expect([...m.figurinhas].sort()).toEqual(["coruja", "panda", "raposa"]);
    expect(m.medalhas.q).toBe("prata");
    expect(m.recordes.q.ms).toBe(4000);
  });

  it("completa dados estranhos sem quebrar", () => {
    expect(completarProgresso(null)).toEqual(PROGRESSO_INICIAL);
    const p = completarProgresso({ xp: "x", figurinhas: ["inexistente", "coruja"], mascote: "inexistente", protetores: 9 });
    expect(p.xp).toBe(0);
    expect(p.figurinhas).toEqual(["raposa", "coruja"]);
    expect(p.mascote).toBe("raposa");
    expect(p.protetores).toBe(2);
  });
});

describe("missão do dia", () => {
  const quiz = (id: string, n: number, liberado?: boolean): QuizSalvo => ({
    id,
    criadoEm: 0,
    ...(liberado === undefined ? {} : { liberado }),
    quiz: { tema: id, perguntas: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, pergunta: "?", opcoes: ["a", "b"], correta: 0, explicacao: "" })) },
  });
  const ag = (proxima: string, facilidade = 2.5): Agenda => ({ repeticoes: 1, intervalo: 1, facilidade, proxima });

  it("põe as revisões vencidas primeiro, depois novas, depois reforço", () => {
    const agendas = { "a/p0": ag("2026-10-20"), "a/p1": ag("2026-10-25"), "a/p2": ag("2026-12-01", 1.3), "a/p3": ag("2026-12-01", 2.5) };
    const m = escolherMissao([quiz("a", 4), quiz("b", 3)], agendas, "2026-10-26", 6);
    expect(m.chaves.slice(0, 2)).toEqual(["a/p0", "a/p1"]);
    expect(m.chaves.slice(2)).toEqual(["b/p0", "b/p1", "b/p2", "a/p2"]);
    expect(m).toMatchObject({ vencidas: 2, novas: 3, reforco: 1 });
  });

  it("deixa rascunhos de fora", () => {
    const m = escolherMissao([quiz("a", 3, false), quiz("b", 2)], {}, "2026-10-26");
    expect(m.chaves).toEqual(["b/p0", "b/p1"]);
  });

  it("chefão pega as perguntas mais difíceis", () => {
    const salvo = quiz("a", 4);
    const agendas = { "a/p0": ag("2026-12-01", 2.6), "a/p1": ag("2026-12-01", 1.3), "a/p2": ag("2026-12-01", 2.0) };
    expect(escolherChefao(salvo, agendas, 2)).toEqual([1, 2]);
  });
});

describe("sequência com dias protegidos e resumo semanal", () => {
  it("dia protegido não quebra nem soma", () => {
    const dias = { "2026-10-22": 10, "2026-10-23": 10 };
    expect(calcularSequencia({ meta: 10, dias }, "2026-10-25", ["2026-10-24"]).dias).toBe(2);
    expect(calcularSequencia({ meta: 10, dias }, "2026-10-25").dias).toBe(0);
  });

  it("resume a semana em texto", () => {
    const painel = montarPainel([{ id: "1", dia: "2026-10-26", quizId: "a", tema: "Frações", acertos: 3, total: 10 }], [{ id: "a", criadoEm: 0, quiz: { tema: "Frações", perguntas: [] } }], "2026-10-26");
    const texto = resumoSemanal(painel, { meta: 10, dias: { "2026-10-26": 10 } }, [{ id: "a", criadoEm: 0, quiz: { tema: "Frações", perguntas: [] } }], { a: "prata" }, "2026-10-26");
    expect(texto).toContain("10, com 30% de acerto");
    expect(texto).toContain("Dias com a meta batida: 1 de 7");
    expect(texto).toContain("🥈 Frações");
  });
});
