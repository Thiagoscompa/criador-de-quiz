import { EMOJI_MEDALHA, FIGURINHAS, nivelDe, type Progresso } from "../lib/progresso";
import type { QuizSalvo } from "../lib/dados";

interface Props {
  progresso: Progresso;
  salvos: QuizSalvo[];
  aoEscolherMascote: (id: string) => void;
  aoVoltar: () => void;
}

export function Album({ progresso, salvos, aoEscolherMascote, aoVoltar }: Props) {
  const nivel = nivelDe(progresso.xp);
  const medalhas = salvos.filter((s) => progresso.medalhas[s.id] && progresso.medalhas[s.id] !== "nenhuma");
  return (
    <>
      <section className="folha">
        <div className="editor-topo">
          <h2>Meu álbum</h2>
          <button className="btn mini" onClick={aoVoltar}>Voltar</button>
        </div>
        <p className="pequeno">
          {progresso.figurinhas.length} de {FIGURINHAS.length} figurinhas · Nível {nivel.nivel} ({nivel.nome}). Ganhe figurinhas com medalhas, novos níveis e baús. Toque numa figurinha para ela virar seu mascote.
        </p>
        <ul className="album">
          {FIGURINHAS.map((f) => {
            const tem = progresso.figurinhas.includes(f.id);
            return (
              <li key={f.id}>
                <button
                  className={`figurinha${tem ? "" : " bloqueada"}${progresso.mascote === f.id ? " escolhida" : ""}`}
                  disabled={!tem}
                  onClick={() => aoEscolherMascote(f.id)}
                  aria-label={tem ? `${f.nome}${progresso.mascote === f.id ? " (mascote)" : ""}` : "Figurinha ainda não conquistada"}
                  aria-pressed={progresso.mascote === f.id}
                >
                  <span className="emoji" aria-hidden="true">{tem ? f.emoji : "❓"}</span>
                  <span className="pequeno">{tem ? f.nome : "???"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="folha">
        <span className="rotulo">Medalhas por assunto</span>
        {medalhas.length ? (
          <ul className="lista">
            {medalhas.map((s) => (
              <li key={s.id}><span>{EMOJI_MEDALHA[progresso.medalhas[s.id]]} {s.quiz.tema}</span></li>
            ))}
          </ul>
        ) : (
          <p className="pequeno">
            A medalha vem de aprender de verdade: bronze quando você acerta o assunto, prata quando ele fica firme na memória por uma semana, ouro quando fica por três semanas e você vence o chefão.
          </p>
        )}
      </section>
    </>
  );
}
