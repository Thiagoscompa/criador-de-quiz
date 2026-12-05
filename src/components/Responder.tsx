import { useEffect, useMemo, useRef, useState } from "react";
import { formatarTempo } from "../lib/desafio";
import { falar, podeFalar, tocar } from "../lib/feedback";
import {
  bancoDe,
  conferirLacuna,
  embaralhar,
  embaralharOrdem,
  embaralharPergunta,
  LACUNA,
  NOMES_TIPO,
  paresDe,
  respostaCerta,
  tipoDe,
  type Nota,
  type Pergunta,
  type Quiz,
  type Resposta,
} from "../lib/quiz";
import { Tutor } from "./Tutor";

const LETRAS = "ABCDEF";
// Quantas vezes uma pergunta errada volta para o fim da fila.
const MAX_SEGUNDAS_CHANCES = 2;
const FRASES_ERRO = ["Quase! Olhe a explicação.", "Sem problema, ela volta no fim.", "Errar faz parte de aprender.", "Boa tentativa! Veja o que faltou."];

export interface ExtraFim {
  // Perguntas que erraram de primeira e acertaram na segunda chance.
  recuperadas: number;
}

interface Props {
  quiz: Quiz;
  fila: number[];
  // Quando definido, mostra um relógio contando desde esse momento.
  inicio?: number;
  // Pergunta errada volta no fim e a rodada só acaba quando tudo foi acertado (modo estudo).
  repetirErros: boolean;
  // Chefão: sem tutor durante a prova.
  semAjuda?: boolean;
  rotulo?: string;
  // Modo baú: a cada 3 acertos abre um baú e devolve o texto do prêmio.
  aoAbrirBau?: () => string;
  aoTerminar: (respostas: Resposta[], extra: ExtraFim) => void;
  aoSair: () => void;
}

interface Item {
  indice: number;
  tentativa: number;
  p: Pergunta;
}

export function Responder({ quiz, fila, inicio, repetirErros, semAjuda, rotulo, aoAbrirBau, aoTerminar, aoSair }: Props) {
  const [itens, setItens] = useState<Item[]>(() => fila.map((indice) => ({ indice, tentativa: 0, p: quiz.perguntas[indice] })));
  const [pos, setPos] = useState(0);
  const [respostas, setRespostas] = useState<Resposta[]>([]);
  const [combo, setCombo] = useState(0);
  const [bau, setBau] = useState<string | null>(null);
  const proxima = useRef<HTMLButtonElement>(null);

  const item = itens[pos];
  const p = item.p;
  const tipo = tipoDe(p);
  const atual = respostas[pos];
  const acertos = respostas.filter((r) => r.certo).length;
  const segundaChance = item.tentativa > 0;

  useEffect(() => {
    if (atual) proxima.current?.focus();
  }, [atual]);

  function registrar(r: Omit<Resposta, "indice">) {
    if (atual) return;
    setRespostas([...respostas, { indice: item.indice, ...r }]);
    if (r.certo) {
      const c = combo + 1;
      setCombo(c);
      tocar(c >= 3 ? "combo" : "acerto");
      if (aoAbrirBau && (acertos + 1) % 3 === 0) {
        setBau(aoAbrirBau());
        setTimeout(() => tocar("bau"), 350);
      }
    } else {
      setCombo(0);
      tocar("erro");
      if (repetirErros && item.tentativa < MAX_SEGUNDAS_CHANCES) {
        setItens([...itens, { indice: item.indice, tentativa: item.tentativa + 1, p: embaralharPergunta(quiz.perguntas[item.indice]) }]);
      }
    }
  }

  function terminar() {
    // Cada pergunta conta pela primeira tentativa; se foi recuperada depois, o SM-2 recebe "difícil".
    const recuperadas = new Set<number>();
    itens.forEach((it, i) => {
      if (it.tentativa > 0 && respostas[i]?.certo) recuperadas.add(it.indice);
    });
    const finais = itens.flatMap((it, i) => {
      if (it.tentativa > 0) return [];
      const r = respostas[i];
      return [recuperadas.has(it.indice) && !r.certo ? { ...r, nota: "dificil" as Nota } : r];
    });
    aoTerminar(finais, { recuperadas: finais.filter((r) => r.nota === "dificil").length });
  }

  function avancar() {
    setBau(null);
    if (pos + 1 < itens.length) setPos(pos + 1);
    else terminar();
  }

  const textoLeitura = tipo === "lacuna" ? p.pergunta.replace(LACUNA, "…") : p.pergunta;

  return (
    <section className="folha jogo">
      <div className="progresso">
        <span>{pos + 1}/{itens.length}</span>
        <div className="barra"><i style={{ width: `${(pos / itens.length) * 100}%` }} /></div>
        <span>{acertos} acerto{acertos === 1 ? "" : "s"}</span>
        {inicio !== undefined && <Relogio inicio={inicio} />}
      </div>
      <div className="tema-linha">
        <span className="tema">
          {rotulo && <b className="selo">{rotulo}</b>}
          {quiz.tema}{tipo !== "multipla" && ` · ${NOMES_TIPO[tipo]}`}
          {segundaChance && <b className="selo segunda">Segunda chance</b>}
        </span>
        {combo >= 3 && <span className="combo" aria-live="polite">🔥 {combo} seguidas!</span>}
        {podeFalar() && (
          <button className="btn mini" onClick={() => falar(textoLeitura, quiz.tema)} aria-label="Ouvir a pergunta">🔊 Ouvir</button>
        )}
      </div>

      {bau && (
        <p className="bau" role="status">🎁 Baú aberto! Você ganhou {bau}.</p>
      )}

      {/* key: cada pergunta começa com o próprio estado (lacuna digitada, cartão virado). */}
      {(tipo === "multipla" || tipo === "vf") && (
        <Alternativas key={pos} p={p} atual={atual} aoEscolher={(i) => registrar({ escolhida: i, certo: i === p.correta })} />
      )}
      {tipo === "lacuna" && (
        <Lacuna key={pos} p={p} atual={atual} aoResponder={(d) => registrar({ escolhida: -1, digitada: d, certo: conferirLacuna(d, p.resposta ?? "") })} />
      )}
      {tipo === "flashcard" && (
        <Cartao key={pos} p={p} atual={atual} aoAvaliar={(nota) => registrar({ escolhida: -1, certo: nota !== "erro", nota })} />
      )}
      {tipo === "pares" && (
        <Pares key={pos} p={p} atual={atual} aoConcluir={(erros) => registrar({ escolhida: -1, certo: erros === 0, erros })} />
      )}
      {tipo === "ordem" && (
        <Ordem key={pos} p={p} atual={atual} aoConferir={(montada, certo) => registrar({ escolhida: -1, certo, digitada: montada })} />
      )}

      {atual && (
        <div className="explicacao">
          <strong className={atual.certo ? "ok" : "ruim"}>{veredito(p, atual, segundaChance, pos)}</strong>
          {p.explicacao && <span>{p.explicacao}</span>}
          {!semAjuda && <Tutor key={pos} tema={quiz.tema} pergunta={p} resposta={atual} />}
        </div>
      )}
      <div className="acoes">
        {atual && (
          <button ref={proxima} className="btn primario grande" onClick={avancar}>
            {pos + 1 < itens.length ? "Próxima" : "Ver resultado"}
          </button>
        )}
        <button className="btn" onClick={aoSair}>Sair do quiz</button>
      </div>
    </section>
  );
}

function Relogio({ inicio }: { inicio: number }) {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="relogio" aria-label="Tempo">{formatarTempo(agora - inicio)}</span>;
}

function veredito(p: Pergunta, r: Resposta, segundaChance: boolean, pos: number): string {
  const tipo = tipoDe(p);
  if (tipo === "flashcard") return r.certo ? "Boa! Esse cartão volta mais tarde." : "Sem problema: esse cartão volta logo na revisão.";
  if (r.certo) {
    if (segundaChance) return "Agora sim! Você aprendeu com o erro.";
    if (tipo === "lacuna" && r.digitada && r.digitada.trim().toLowerCase() !== respostaCerta(p).toLowerCase()) {
      return `Certo! A forma esperada é "${respostaCerta(p)}".`;
    }
    return "Certo!";
  }
  const incentivo = FRASES_ERRO[pos % FRASES_ERRO.length];
  if (tipo === "multipla") return `${incentivo} A resposta é ${LETRAS[p.correta]}.`;
  if (tipo === "pares") return `${incentivo} Foram ${r.erros ?? 0} ligações erradas.`;
  if (tipo === "ordem") return `${incentivo} A ordem certa: ${respostaCerta(p)}.`;
  return `${incentivo} A resposta é "${respostaCerta(p)}".`;
}

interface PropsTipo {
  p: Pergunta;
  atual: Resposta | undefined;
}

function Alternativas({ p, atual, aoEscolher }: PropsTipo & { aoEscolher: (i: number) => void }) {
  const vf = tipoDe(p) === "vf";
  return (
    <>
      <h2>{p.pergunta}</h2>
      <ul className={vf ? "opcoes vf" : "opcoes"}>
        {p.opcoes.map((texto, i) => {
          let classe = "opcao";
          if (atual && i === p.correta) classe += " certa";
          else if (atual && i === atual.escolhida) classe += " errada";
          return (
            <li key={i}>
              <button className={classe} disabled={!!atual} onClick={() => aoEscolher(i)}>
                {!vf && <span className="letra">{LETRAS[i]}</span>}
                <span>{texto}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Lacuna({ p, atual, aoResponder }: PropsTipo & { aoResponder: (digitada: string) => void }) {
  const [digitada, setDigitada] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const banco = useMemo(() => embaralhar(bancoDe(p)), [p]);
  // Com banco de palavras, tocar é o padrão; digitar fica a um toque de distância.
  const [digitando, setDigitando] = useState(banco.length === 0);
  const [antes, depois] = p.pergunta.split(LACUNA);

  // No celular o teclado cobriria a frase: lá o aluno toca no campo quando quiser.
  useEffect(() => {
    if (digitando && !window.matchMedia("(pointer: coarse)").matches) campo.current?.focus();
  }, [digitando]);

  function conferir() {
    if (digitada.trim()) aoResponder(digitada.trim());
  }

  return (
    <>
      <h2>
        {antes}
        <span className={atual ? (atual.certo ? "lacuna ok" : "lacuna ruim") : "lacuna"}>{atual ? atual.digitada || "…" : "____"}</span>
        {depois}
      </h2>
      {!atual && !digitando && (
        <>
          <ul className="banco" aria-label="Palavras para completar">
            {banco.map((palavra) => (
              <li key={palavra}><button className="opcao palavra" onClick={() => aoResponder(palavra)}>{palavra}</button></li>
            ))}
          </ul>
          <div className="acoes">
            <button className="btn mini" onClick={() => setDigitando(true)}>Prefiro digitar</button>
            <button className="btn mini" onClick={() => aoResponder("")}>Não sei</button>
          </div>
        </>
      )}
      {!atual && digitando && (
        <div className="tutor-entrada">
          <input
            ref={campo}
            type="text"
            aria-label="Palavra que completa a frase"
            value={digitada}
            onChange={(e) => setDigitada(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && conferir()}
            placeholder="Escreva a palavra que falta"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
          />
          <button className="btn" onClick={conferir} disabled={!digitada.trim()}>Conferir</button>
          {banco.length > 0 && <button className="btn" onClick={() => setDigitando(false)}>Ver palavras</button>}
          <button className="btn" onClick={() => aoResponder("")}>Não sei</button>
        </div>
      )}
    </>
  );
}

function Cartao({ p, atual, aoAvaliar }: PropsTipo & { aoAvaliar: (nota: Nota) => void }) {
  const [virado, setVirado] = useState(false);
  return (
    <>
      <div className="cartao">
        <span className="etiqueta">Frente</span>
        <h2>{p.pergunta}</h2>
        {virado && (
          <>
            <span className="etiqueta">Verso</span>
            <p className="verso">{p.resposta}</p>
          </>
        )}
      </div>
      {!virado && <button className="btn primario grande" onClick={() => setVirado(true)}>Mostrar resposta</button>}
      {virado && !atual && (
        <div className="acoes">
          <span className="pequeno">Você lembrou?</span>
          <button className="btn" onClick={() => aoAvaliar("facil")}>Fácil</button>
          <button className="btn" onClick={() => aoAvaliar("bom")}>Lembrei</button>
          <button className="btn" onClick={() => aoAvaliar("erro")}>Não lembrei</button>
        </div>
      )}
    </>
  );
}

// Toque num termo e depois na definição; acerto trava o par, erro treme e conta.
function Pares({ p, atual, aoConcluir }: PropsTipo & { aoConcluir: (erros: number) => void }) {
  const pares = paresDe(p);
  const [direita] = useState(() => embaralhar(pares.map((_, i) => i)));
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const [ligados, setLigados] = useState<number[]>([]);
  const [erros, setErros] = useState(0);
  const [falha, setFalha] = useState<number | null>(null);

  function tocarDefinicao(j: number) {
    if (escolhido === null || atual) return;
    if (j === escolhido) {
      const novos = [...ligados, j];
      setLigados(novos);
      setEscolhido(null);
      tocar("acerto");
      if (novos.length === pares.length) aoConcluir(erros);
    } else {
      setErros(erros + 1);
      setFalha(j);
      tocar("erro");
      setTimeout(() => setFalha(null), 500);
    }
  }

  return (
    <>
      <h2>{p.pergunta}</h2>
      <div className="pares">
        <ul>
          {pares.map((par, i) => (
            <li key={i}>
              <button
                className={`opcao${ligados.includes(i) ? " certa" : escolhido === i ? " marcada" : ""}`}
                disabled={ligados.includes(i) || !!atual}
                onClick={() => setEscolhido(i)}
                aria-pressed={escolhido === i}
              >
                {par.termo}
              </button>
            </li>
          ))}
        </ul>
        <ul>
          {direita.map((j) => (
            <li key={j}>
              <button
                className={`opcao${ligados.includes(j) ? " certa" : falha === j ? " errada tremer" : ""}`}
                disabled={ligados.includes(j) || !!atual || escolhido === null}
                onClick={() => tocarDefinicao(j)}
              >
                {pares[j].definicao}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {!atual && <p className="dica">Toque num termo e depois na definição dele.{erros > 0 && ` Erros: ${erros}.`}</p>}
    </>
  );
}

// Toque nas etapas na ordem certa; toque numa etapa já escolhida para tirar.
function Ordem({ p, atual, aoConferir }: PropsTipo & { aoConferir: (montada: string, certo: boolean) => void }) {
  const embaralhada = useMemo(() => embaralharOrdem(p.opcoes.length), [p]);
  const [escolhidos, setEscolhidos] = useState<number[]>([]);
  const restantes = embaralhada.filter((i) => !escolhidos.includes(i));

  function conferir() {
    aoConferir(escolhidos.map((i) => p.opcoes[i]).join(" → "), escolhidos.every((v, i) => v === i));
  }

  return (
    <>
      <h2>{p.pergunta}</h2>
      <ol className="ordem montada" aria-label="Sua ordem">
        {escolhidos.map((i, n) => (
          <li key={i}>
            <button
              className={`opcao${atual ? (i === n ? " certa" : " errada") : ""}`}
              disabled={!!atual}
              onClick={() => setEscolhidos(escolhidos.filter((x) => x !== i))}
            >
              <span className="letra">{n + 1}</span>
              <span>{p.opcoes[i]}</span>
            </button>
          </li>
        ))}
        {escolhidos.length === 0 && <li className="dica">Toque nas etapas abaixo na ordem certa.</li>}
      </ol>
      {!atual && (
        <ul className="ordem" aria-label="Etapas para escolher">
          {restantes.map((i) => (
            <li key={i}><button className="opcao" onClick={() => setEscolhidos([...escolhidos, i])}>{p.opcoes[i]}</button></li>
          ))}
        </ul>
      )}
      {!atual && (
        <div className="acoes">
          <button className="btn primario" onClick={conferir} disabled={restantes.length > 0}>Conferir</button>
          {escolhidos.length > 0 && <button className="btn" onClick={() => setEscolhidos([])}>Recomeçar</button>}
        </div>
      )}
    </>
  );
}
