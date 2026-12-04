import { calcularSequencia, type Estudo } from "./meta";
import { somarDias, type Agenda } from "./revisao";

// Tudo o que o aluno ganha jogando: XP, nível, medalhas por assunto, figurinhas e proteção de sequência.

export type Medalha = "nenhuma" | "bronze" | "prata" | "ouro";
export const ORDEM_MEDALHA: Medalha[] = ["nenhuma", "bronze", "prata", "ouro"];
export const EMOJI_MEDALHA: Record<Medalha, string> = { nenhuma: "", bronze: "🥉", prata: "🥈", ouro: "🥇" };

export interface Recorde {
  ms: number;
  acertos: number;
  total: number;
}

export interface Progresso {
  xp: number;
  figurinhas: string[];
  mascote: string;
  protetores: number;
  // Dias em que um protetor segurou a sequência.
  protegidos: string[];
  // Maior sequência (em múltiplos de 3) que já rendeu protetor.
  marcoProtetor: number;
  medalhas: Record<string, Medalha>;
  // Quizzes cujo chefão já foi vencido (id → dia), requisito da medalha de ouro.
  chefoes: Record<string, string>;
  recordes: Record<string, Recorde>;
}

export interface Figurinha {
  id: string;
  emoji: string;
  nome: string;
}

export const FIGURINHAS: Figurinha[] = [
  { id: "raposa", emoji: "🦊", nome: "Raposa Esperta" },
  { id: "coruja", emoji: "🦉", nome: "Coruja Sábia" },
  { id: "panda", emoji: "🐼", nome: "Panda Calmo" },
  { id: "polvo", emoji: "🐙", nome: "Polvo Estudioso" },
  { id: "unicornio", emoji: "🦄", nome: "Unicórnio" },
  { id: "dragao", emoji: "🐲", nome: "Dragão Gentil" },
  { id: "golfinho", emoji: "🐬", nome: "Golfinho Veloz" },
  { id: "dino", emoji: "🦖", nome: "Dino Curioso" },
  { id: "foguete", emoji: "🚀", nome: "Foguete" },
  { id: "satelite", emoji: "🛰️", nome: "Satélite" },
  { id: "telescopio", emoji: "🔭", nome: "Telescópio" },
  { id: "experimento", emoji: "🧪", nome: "Experimento" },
  { id: "livro", emoji: "📚", nome: "Pilha de Livros" },
  { id: "arte", emoji: "🎨", nome: "Paleta de Artista" },
  { id: "violao", emoji: "🎸", nome: "Guitarra" },
  { id: "bola", emoji: "⚽", nome: "Bola de Ouro" },
  { id: "vulcao", emoji: "🌋", nome: "Vulcão" },
  { id: "arco-iris", emoji: "🌈", nome: "Arco-íris" },
  { id: "quebra-cabeca", emoji: "🧩", nome: "Quebra-cabeça" },
  { id: "diamante", emoji: "💎", nome: "Diamante" },
  { id: "chama", emoji: "🔥", nome: "Chama da Sequência" },
  { id: "estrela", emoji: "🌟", nome: "Estrela Cadente" },
  { id: "trevo", emoji: "🍀", nome: "Trevo da Sorte" },
  { id: "trofeu", emoji: "🏆", nome: "Troféu" },
];

export const PROGRESSO_INICIAL: Progresso = {
  xp: 0,
  figurinhas: ["raposa"],
  mascote: "raposa",
  protetores: 0,
  protegidos: [],
  marcoProtetor: 0,
  medalhas: {},
  chefoes: {},
  recordes: {},
};

export const XP_ACERTO = 10;
export const XP_SEGUNDA_CHANCE = 5;
export const XP_REVISAO_EM_DIA = 5;
export const XP_MISSAO = 20;
export const XP_CHEFAO = 50;
export const XP_RECORDE = 20;
export const MAX_PROTETORES = 2;
export const DIAS_POR_PROTETOR = 3;

export function emojiDe(id: string): string {
  return FIGURINHAS.find((f) => f.id === id)?.emoji ?? "🦊";
}

const NOMES_NIVEL = ["Faísca", "Curiosidade", "Detetive", "Cientista", "Estrategista", "Gênio", "Lenda"];

export interface InfoNivel {
  nivel: number;
  nome: string;
  // Fração (0 a 1) do caminho até o próximo nível.
  fracao: number;
  xpNoNivel: number;
  xpDoNivel: number;
}

// Nível 2 com 40 XP, 3 com 160, 4 com 360…: sobe rápido no começo e devagar depois.
export const xpDoNivel = (nivel: number) => 40 * (nivel - 1) ** 2;

export function nivelDe(xp: number): InfoNivel {
  const nivel = Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1;
  const base = xpDoNivel(nivel);
  const topo = xpDoNivel(nivel + 1);
  return {
    nivel,
    nome: NOMES_NIVEL[Math.min(nivel, NOMES_NIVEL.length) - 1],
    fracao: (xp - base) / (topo - base),
    xpNoNivel: xp - base,
    xpDoNivel: topo - base,
  };
}

export interface ItemXp {
  certo: boolean;
  // Errou de primeira e acertou na segunda chance.
  recuperada: boolean;
  // A pergunta estava com a revisão vencida.
  emDia: boolean;
}

export function calcularXp(itens: ItemXp[]): number {
  let xp = 0;
  for (const i of itens) {
    if (i.certo) xp += XP_ACERTO + (i.emDia ? XP_REVISAO_EM_DIA : 0);
    else if (i.recuperada) xp += XP_SEGUNDA_CHANCE;
  }
  return xp;
}

// Medalha por domínio real: quantas perguntas já estão com revisão espaçada longa.
// Bronze: acertou ao menos uma vez. Prata: 6 dias ou mais. Ouro: 21 dias ou mais e chefão vencido.
export const MIN_PERGUNTAS_MEDALHA = 3;
const FRACAO_DOMINIO = 0.7;

export function calcularMedalha(chaves: string[], agendas: Record<string, Agenda>, chefaoVencido: boolean): Medalha {
  if (chaves.length < MIN_PERGUNTAS_MEDALHA) return "nenhuma";
  const parte = (ok: (a: Agenda) => boolean) => chaves.filter((c) => agendas[c] && ok(agendas[c])).length / chaves.length;
  if (chefaoVencido && parte((a) => a.intervalo >= 21) >= FRACAO_DOMINIO) return "ouro";
  if (parte((a) => a.intervalo >= 6) >= FRACAO_DOMINIO) return "prata";
  if (parte((a) => a.repeticoes >= 1) >= FRACAO_DOMINIO) return "bronze";
  return "nenhuma";
}

export const maiorMedalha = (a: Medalha, b: Medalha): Medalha => (ORDEM_MEDALHA.indexOf(a) >= ORDEM_MEDALHA.indexOf(b) ? a : b);

export type Recompensa = { tipo: "xp"; xp: number } | { tipo: "figurinha"; id: string };

export function descreverRecompensa(r: Recompensa): string {
  if (r.tipo === "xp") return `+${r.xp} XP`;
  const f = FIGURINHAS.find((x) => x.id === r.id);
  return `figurinha nova: ${f?.emoji ?? ""} ${f?.nome ?? ""}`;
}

export function figurinhaNova(p: Progresso, sorteio: () => number = Math.random): Recompensa | null {
  const faltam = FIGURINHAS.filter((f) => !p.figurinhas.includes(f.id));
  if (!faltam.length) return null;
  return { tipo: "figurinha", id: faltam[Math.floor(sorteio() * faltam.length)].id };
}

// Baú surpresa: metade das vezes uma figurinha nova, senão XP extra.
export function sortearBau(p: Progresso, sorteio: () => number = Math.random): Recompensa {
  const figurinha = sorteio() < 0.5 ? figurinhaNova(p, sorteio) : null;
  return figurinha ?? { tipo: "xp", xp: 15 + Math.floor(sorteio() * 16) };
}

export function aplicarRecompensas(p: Progresso, recompensas: Recompensa[]): Progresso {
  let r = p;
  for (const rec of recompensas) {
    r = rec.tipo === "xp" ? { ...r, xp: r.xp + rec.xp } : r.figurinhas.includes(rec.id) ? r : { ...r, figurinhas: [...r.figurinhas, rec.id] };
  }
  return r;
}

export const darXp = (p: Progresso, xp: number): Progresso => (xp ? { ...p, xp: p.xp + xp } : p);

// O protetor segura a sequência quando um dia passa sem a meta, e um novo vem a cada 3 dias seguidos.
// Devolve o mesmo objeto quando nada mudou.
export function aplicarProtetor(estudo: Estudo, p: Progresso, dia: string): Progresso {
  let r = p;
  const ontem = somarDias(dia, -1);
  const faltou = (estudo.dias[ontem] ?? 0) < estudo.meta && !r.protegidos.includes(ontem);
  if (faltou && r.protetores > 0 && calcularSequencia(estudo, ontem, r.protegidos).dias > 0) {
    r = { ...r, protetores: r.protetores - 1, protegidos: [...r.protegidos, ontem].slice(-60) };
  }
  const seq = calcularSequencia(estudo, dia, r.protegidos).dias;
  const marco = seq - (seq % DIAS_POR_PROTETOR);
  if (marco < r.marcoProtetor) r = { ...r, marcoProtetor: marco };
  else if (marco > r.marcoProtetor) r = { ...r, marcoProtetor: marco, protetores: Math.min(MAX_PROTETORES, r.protetores + 1) };
  return r;
}

const objeto = <T>(v: unknown): Record<string, T> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, T>) : {});
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

export function completarProgresso(bruto: unknown): Progresso {
  const b = objeto<unknown>(bruto);
  const figurinhas = [...new Set([...PROGRESSO_INICIAL.figurinhas, ...lista(b.figurinhas)])].filter((id) => FIGURINHAS.some((f) => f.id === id));
  const mascote = typeof b.mascote === "string" && figurinhas.includes(b.mascote) ? b.mascote : PROGRESSO_INICIAL.mascote;
  return {
    xp: numero(b.xp),
    figurinhas,
    mascote,
    protetores: Math.min(MAX_PROTETORES, Math.floor(numero(b.protetores))),
    protegidos: lista(b.protegidos),
    marcoProtetor: Math.floor(numero(b.marcoProtetor)),
    medalhas: objeto<Medalha>(b.medalhas),
    chefoes: objeto<string>(b.chefoes),
    recordes: objeto<Recorde>(b.recordes),
  };
}

const melhor = (a: Recorde, b: Recorde) => (a.acertos !== b.acertos ? (a.acertos > b.acertos ? a : b) : a.ms <= b.ms ? a : b);

// Junta o progresso de dois aparelhos sem perder nada: o maior valor e a união vencem.
export function mesclarProgresso(a: Progresso, b: Progresso): Progresso {
  const medalhas: Record<string, Medalha> = { ...b.medalhas };
  for (const [id, m] of Object.entries(a.medalhas)) medalhas[id] = maiorMedalha(m, medalhas[id] ?? "nenhuma");
  const recordes: Record<string, Recorde> = { ...b.recordes };
  for (const [id, r] of Object.entries(a.recordes)) recordes[id] = recordes[id] ? melhor(r, recordes[id]) : r;
  const figurinhas = [...new Set([...a.figurinhas, ...b.figurinhas])];
  return {
    xp: Math.max(a.xp, b.xp),
    figurinhas,
    mascote: a.mascote,
    protetores: Math.max(a.protetores, b.protetores),
    protegidos: [...new Set([...a.protegidos, ...b.protegidos])].slice(-60),
    marcoProtetor: Math.max(a.marcoProtetor, b.marcoProtetor),
    medalhas,
    chefoes: { ...b.chefoes, ...a.chefoes },
    recordes,
  };
}
