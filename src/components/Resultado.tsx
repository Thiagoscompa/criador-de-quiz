import { useEffect, type ReactNode } from "react";
import { tocar } from "../lib/feedback";
import type { InfoNivel } from "../lib/progresso";
import { mensagemResultado, percentual, respostaCerta, respostaDoAluno, tipoDe, type Quiz, type Resposta } from "../lib/quiz";
import { Confete } from "./Confete";

export interface Ganhos {
  xp: number;
  nivelAntes: InfoNivel;
  nivelDepois: InfoNivel;
  // Conquistas da partida: medalha nova, recorde, figurinha, chefão…
  avisos: string[];
  confete: boolean;
}

interface Props {
  quiz: Quiz;
  respostas: Resposta[];
  ganhos: Ganhos | null;
  // Modo estudo: erros voltaram no fim, então toda pergunta terminou certa.
  repetiu: boolean;
  recuperadas: number;
  aoRefazerErradas: () => void;
  aoRefazer: () => void;
  aoNovo: () => void;
  aoEditar?: () => void;
  // Ações com IA e mini-aula; ausentes quando não fazem sentido para a partida.
  aoMaisSobreErros?: () => void;
  aoVersaoDesafio?: () => void;
  aoMiniAula?: () => void;
  ocupado?: boolean;
  erroIA?: string | null;
  // Conteúdo extra abaixo do placar (o ranking, num desafio).
  children?: ReactNode;
  rotuloNovo?: string;
}

export function Resultado(props: Props) {
  const { quiz, respostas, ganhos, repetiu, recuperadas, children, rotuloNovo = "Voltar ao início" } = props;
  const acertos = respostas.filter((r) => r.certo).length;
  const errou = acertos < respostas.length;
  const pct = percentual(respostas);
  const subiu = !!ganhos && ganhos.nivelDepois.nivel > ganhos.nivelAntes.nivel;
  const festa = !!ganhos?.confete || pct >= 80;

  useEffect(() => {
    tocar(subiu ? "nivel" : "fim");
  }, [subiu]);

  return (
    <section className="folha">
      {festa && <Confete />}
      <span className="etiqueta tema">{quiz.tema}</span>
      {repetiu ? (
        <div className="placar-aprendi">
          <h2>{respostas.length === 1 ? "Você dominou 1 pergunta!" : `Você dominou ${respostas.length} perguntas!`}</h2>
          <p className="pequeno">
            {acertos} de primeira
            {recuperadas > 0 && ` e ${recuperadas} na segunda chance, aprendendo com o erro`}.
          </p>
        </div>
      ) : (
        <div className="placar">
          <b>{acertos}/{respostas.length}</b>
          <span>{mensagemResultado(pct)}</span>
        </div>
      )}

      {ganhos && (
        <div className="ganhos">
          {ganhos.xp > 0 && <span className="chip-xp">+{ganhos.xp} XP</span>}
          <span className="pequeno">
            Nível {ganhos.nivelDepois.nivel} · {ganhos.nivelDepois.nome}
          </span>
          <div className="barra" role="progressbar" aria-label="Progresso até o próximo nível" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ganhos.nivelDepois.fracao * 100)}>
            <i style={{ width: `${Math.round(ganhos.nivelDepois.fracao * 100)}%` }} />
          </div>
          {subiu && <p className="conquista">🎉 Subiu para o nível {ganhos.nivelDepois.nivel}: {ganhos.nivelDepois.nome}!</p>}
          {ganhos.avisos.map((a) => <p key={a} className="conquista">{a}</p>)}
        </div>
      )}

      <div className="acoes">
        {errou && !repetiu && <button className="btn primario" onClick={props.aoRefazerErradas}>Refazer só as erradas</button>}
        <button className={errou && !repetiu ? "btn" : "btn primario"} onClick={props.aoRefazer}>Jogar de novo</button>
        <button className="btn" onClick={props.aoNovo}>{rotuloNovo}</button>
        {props.aoEditar && <button className="btn" onClick={props.aoEditar}>Corrigir perguntas</button>}
      </div>

      {(props.aoMaisSobreErros || props.aoVersaoDesafio || props.aoMiniAula) && (
        <div className="acoes">
          {props.aoMiniAula && <button className="btn" onClick={props.aoMiniAula}>Estudar em cartões primeiro</button>}
          {props.aoMaisSobreErros && errou && (
            <button className="btn" onClick={props.aoMaisSobreErros} disabled={props.ocupado}>
              {props.ocupado ? "Gerando…" : "Mais 5 sobre o que errei"}
            </button>
          )}
          {props.aoVersaoDesafio && (
            <button className="btn" onClick={props.aoVersaoDesafio} disabled={props.ocupado}>
              {props.ocupado ? "Gerando…" : "Versão desafio (mais difícil)"}
            </button>
          )}
        </div>
      )}
      {props.erroIA && <p className="aviso erro" aria-live="polite">{props.erroIA}</p>}

      {children}
      <span className="rotulo">Revisão</span>
      <ul className="revisao">
        {respostas.map((r) => {
          const p = quiz.perguntas[r.indice];
          const cartao = tipoDe(p) === "flashcard";
          const segunda = r.nota === "dificil";
          return (
            <li key={r.indice}>
              <span className={r.certo ? "chip ok" : segunda ? "chip" : "chip ruim"}>
                {cartao ? (r.certo ? "lembrou" : "não lembrou") : r.certo ? "acertou" : segunda ? "acertou na 2ª" : "errou"}
              </span>
              <b>{p.pergunta}</b>
              <span className="pequeno">
                {r.certo || cartao
                  ? `Resposta: ${respostaCerta(p)}`
                  : `Você respondeu: ${respostaDoAluno(p, r)} · Certa: ${respostaCerta(p)}`}
              </span>
              {p.explicacao && <span className="pequeno">{p.explicacao}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
