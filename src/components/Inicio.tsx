import { formatarTempo } from "../lib/desafio";
import { tocar } from "../lib/feedback";
import { EMOJI_MEDALHA, emojiDe, nivelDe, type Progresso } from "../lib/progresso";
import type { Sequencia } from "../lib/meta";
import type { QuizSalvo } from "../lib/dados";
import type { Missao } from "../lib/missao";

export type ModoQuiz = "estudo" | "relogio" | "bau" | "chefao";

interface Props {
  sequencia: Sequencia;
  progresso: Progresso;
  missao: Missao;
  salvos: QuizSalvo[];
  som: boolean;
  aoAlternarSom: () => void;
  aoMissao: () => void;
  aoJogar: (id: string, modo: ModoQuiz) => void;
  // Ausente quando o compartilhamento não está configurado.
  aoDesafiar?: (id: string) => void;
  aoAlbum: () => void;
  aoDesempenho: () => void;
  aoResponsavel: () => void;
}

// A tela da aluna: um toque para jogar a missão do dia, sem nada para configurar.
export function Inicio({ sequencia, progresso, missao, salvos, som, aoAlternarSom, aoMissao, aoJogar, aoDesafiar, aoAlbum, aoDesempenho, aoResponsavel }: Props) {
  const nivel = nivelDe(progresso.xp);
  const { dias, hoje, meta, bateuHoje } = sequencia;
  const liberados = salvos.filter((s) => s.liberado !== false);
  const total = missao.chaves.length;

  return (
    <>
      <section className="folha heroi">
        <button className="mascote" onClick={aoAlbum} aria-label="Abrir meu álbum de figurinhas" title="Meu álbum">
          <span aria-hidden="true">{emojiDe(progresso.mascote)}</span>
        </button>
        <div className="heroi-texto">
          <b className="heroi-nivel">Nível {nivel.nivel} · {nivel.nome}</b>
          <div className="barra" role="progressbar" aria-label="Progresso até o próximo nível" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(nivel.fracao * 100)}>
            <i style={{ width: `${Math.round(nivel.fracao * 100)}%` }} />
          </div>
          <span className="pequeno">{progresso.xp} XP · faltam {nivel.xpDoNivel - nivel.xpNoNivel} para o próximo nível</span>
        </div>
        <button className="btn mini" onClick={aoAlternarSom} aria-pressed={som} aria-label={som ? "Desligar o som" : "Ligar o som"}>
          {som ? "🔊" : "🔇"}
        </button>
      </section>

      <section className="folha sequencia-cartao">
        <div className="sequencia-linha">
          {dias > 0 ? (
            <b className="chama">🔥 {dias} dia{dias === 1 ? "" : "s"} seguido{dias === 1 ? "" : "s"}</b>
          ) : (
            <b className="chama">🔥 Comece sua sequência hoje</b>
          )}
          {progresso.protetores > 0 && (
            <span className="chip-protetor" title="Protege a sequência se você faltar um dia">
              🛡️ {progresso.protetores} protetor{progresso.protetores === 1 ? "" : "es"}
            </span>
          )}
        </div>
        <div className="barra" role="progressbar" aria-label="Meta de hoje" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={Math.min(hoje, meta)}>
          <i style={{ width: `${Math.min(100, (hoje / meta) * 100)}%` }} />
        </div>
        <span className="pequeno">
          {bateuHoje ? `Meta batida: ${hoje} perguntas hoje. Mandou bem!` : `${hoje} de ${meta} perguntas hoje.`}
        </span>
      </section>

      <section className="folha missao">
        <span className="rotulo">Missão de hoje</span>
        {total > 0 ? (
          <>
            <p className="pequeno">
              {total} pergunta{total === 1 ? "" : "s"}
              {missao.vencidas > 0 && ` · ${missao.vencidas} para revisar`}
              {missao.novas > 0 && ` · ${missao.novas} nova${missao.novas === 1 ? "" : "s"}`}
              {missao.reforco > 0 && ` · ${missao.reforco} para reforçar`}
            </p>
            <button className="btn primario enorme" onClick={() => { tocar("acerto"); aoMissao(); }}>Jogar missão de hoje</button>
          </>
        ) : (
          <>
            <p className="pequeno">
              {liberados.length === 0
                ? "Ainda não há quizzes liberados. Peça para o responsável criar um com fotos do livro."
                : "Nada para a missão agora. Você pode jogar um quiz abaixo."}
            </p>
            {liberados.length === 0 && <button className="btn primario" onClick={aoResponsavel}>Criar um quiz</button>}
          </>
        )}
      </section>

      {liberados.length > 0 && (
        <section className="folha">
          <span className="rotulo">Meus quizzes</span>
          <ul className="quizzes">
            {liberados.map((s) => {
              const medalha = progresso.medalhas[s.id] ?? "nenhuma";
              const recorde = progresso.recordes[s.id];
              return (
                <li key={s.id}>
                  <div className="quiz-titulo">
                    <b>{EMOJI_MEDALHA[medalha]} {s.quiz.tema}</b>
                    <span className="pequeno">
                      {s.quiz.perguntas.length} perguntas
                      {recorde && ` · recorde ${recorde.acertos}/${recorde.total} em ${formatarTempo(recorde.ms)}`}
                      {progresso.chefoes[s.id] && " · 👹 chefão vencido"}
                    </span>
                  </div>
                  <div className="quiz-botoes">
                    <button className="btn primario mini" onClick={() => aoJogar(s.id, "estudo")}>Jogar</button>
                    <button className="btn mini" onClick={() => aoJogar(s.id, "relogio")} title="Contra o relógio: bata seu recorde">⏱ Relógio</button>
                    <button className="btn mini" onClick={() => aoJogar(s.id, "bau")} title="A cada 3 acertos abre um baú surpresa">🎁 Baú</button>
                    <button className="btn mini" onClick={() => aoJogar(s.id, "chefao")} title="Prova final com as perguntas mais difíceis">👹 Chefão</button>
                    {aoDesafiar && <button className="btn mini" onClick={() => aoDesafiar(s.id)}>⚔️ Desafiar</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="rodape-links">
        <button className="link" onClick={aoAlbum}>Meu álbum</button>
        <button className="link" onClick={aoDesempenho}>Meu desempenho</button>
        <button className="link" onClick={aoResponsavel}>Área do responsável</button>
      </div>
    </>
  );
}
