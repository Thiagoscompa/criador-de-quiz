import type { QuizSalvo } from "./dados";
import { chave, hoje, type Agenda } from "./revisao";

export const TAMANHO_MISSAO = 10;

export interface Missao {
  chaves: string[];
  vencidas: number;
  novas: number;
  reforco: number;
}

// Monta a missão do dia: primeiro as revisões vencidas, depois perguntas ainda não vistas e, se
// sobrar espaço, as que a aluna tem mais dificuldade. Rascunhos (liberado: false) ficam de fora.
export function escolherMissao(salvos: QuizSalvo[], agendas: Record<string, Agenda>, dia = hoje(), tamanho = TAMANHO_MISSAO): Missao {
  const todas = salvos.filter((s) => s.liberado !== false).flatMap((s) => s.quiz.perguntas.map((p) => chave(s.id, p.id)));
  const vencidas = todas
    .filter((c) => agendas[c] && agendas[c].proxima <= dia)
    .sort((a, b) => agendas[a].proxima.localeCompare(agendas[b].proxima))
    .slice(0, tamanho);
  const novas = todas.filter((c) => !agendas[c]).slice(0, tamanho - vencidas.length);
  const faltam = tamanho - vencidas.length - novas.length;
  const reforco = faltam > 0
    ? todas
        .filter((c) => agendas[c] && agendas[c].proxima > dia)
        .sort((a, b) => agendas[a].facilidade - agendas[b].facilidade)
        .slice(0, faltam)
    : [];
  return { chaves: [...vencidas, ...novas, ...reforco], vencidas: vencidas.length, novas: novas.length, reforco: reforco.length };
}

// Chefão de um quiz: as perguntas que a aluna mais erra, as de menor facilidade primeiro.
export function escolherChefao(salvo: QuizSalvo, agendas: Record<string, Agenda>, tamanho = TAMANHO_MISSAO): number[] {
  const peso = (i: number) => agendas[chave(salvo.id, salvo.quiz.perguntas[i].id)]?.facilidade ?? 2.5;
  return salvo.quiz.perguntas
    .map((_, i) => i)
    .sort((a, b) => peso(a) - peso(b))
    .slice(0, tamanho);
}
