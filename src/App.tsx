import type { Session } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { Ajustes } from "./components/Ajustes";
import { Album } from "./components/Album";
import { Backup } from "./components/Backup";
import { Conta } from "./components/Conta";
import { Criar, type InfoRevisao } from "./components/Criar";
import { DesafioInicio, LinkDesafio, Placar } from "./components/Desafio";
import { Editor } from "./components/Editor";
import { Inicio, type ModoQuiz } from "./components/Inicio";
import { Meta } from "./components/Meta";
import { Painel } from "./components/Painel";
import { Pin } from "./components/Pin";
import { Responder, type ExtraFim } from "./components/Responder";
import { Resultado, type Ganhos } from "./components/Resultado";
import { desempenho, estudo, historico, progresso as armazenadoProgresso, revisao, salvos as armazenados, type QuizSalvo } from "./lib/armazenamento";
import { buscarDesafio, criarDesafio, entrarNoPlacar, formatarTempo, idDaUrl, PARAMETRO_URL } from "./lib/desafio";
import { pedirQuiz } from "./lib/api";
import { calcularSequencia } from "./lib/meta";
import { escolherChefao, escolherMissao } from "./lib/missao";
import { montarPainel, resumoSemanal } from "./lib/painel";
import { gravarPrefs, lerPrefs, type Prefs } from "./lib/prefs";
import {
  aplicarProtetor,
  aplicarRecompensas,
  calcularMedalha,
  calcularXp,
  descreverRecompensa,
  EMOJI_MEDALHA,
  figurinhaNova,
  nivelDe,
  ORDEM_MEDALHA,
  sortearBau,
  XP_CHEFAO,
  XP_MISSAO,
  XP_RECORDE,
  type Progresso,
  type Recompensa,
} from "./lib/progresso";
import { miniAulaDe, notaDe, percentual, respostaCerta, type Quiz, type Resposta } from "./lib/quiz";
import { chave, hoje, proximaData, separarChave, vencidas } from "./lib/revisao";
import { iniciarSincronizacao, statusSync, type EstadoSync } from "./lib/sincronizar";
import { supabase } from "./lib/supabase";

const MAX_POR_REVISAO = 20;
const MAX_POR_REFORCO = 10;

export type Modo = "estudo" | "missao" | "revisao" | "reforco" | "relogio" | "bau" | "chefao" | "desafio" | "mini" | "exemplo";

const ROTULOS: Partial<Record<Modo, string>> = { relogio: "Relógio", bau: "Baú", chefao: "Chefão", mini: "Mini-aula" };
// Nestes modos a pergunta errada volta no fim; nos outros vale a pontuação da primeira tentativa.
const REPETE_ERROS: Modo[] = ["estudo", "missao", "revisao", "reforco", "bau", "mini", "exemplo"];

// "chaves" liga cada pergunta à agenda de revisão; null = não entra na revisão (quiz de exemplo, desafio).
interface Sessao {
  quiz: Quiz;
  chaves: (string | null)[];
  salvoId: string | null;
  modo: Modo;
  // Presente quando é um desafio recebido por link: vale para o placar.
  desafio?: { id: string; nome: string };
}

interface ResultadoTela {
  ganhos: Ganhos;
  recuperadas: number;
  fila: number[];
  // A aluna dominou o assunto duas vezes seguidas: vale oferecer uma versão mais difícil.
  subirNivel: boolean;
}

type Tela =
  | { nome: "inicio" }
  | { nome: "criar" }
  | { nome: "responder"; sessao: Sessao; fila: number[]; rodada: number; inicio?: number }
  | ({ nome: "resultado"; sessao: Sessao; respostas: Resposta[]; noPlacar: boolean } & ResultadoTela)
  | { nome: "editar"; salvo: QuizSalvo; revisando?: boolean }
  | { nome: "painel" }
  | { nome: "album" }
  | { nome: "desafio"; id: string; quiz: Quiz | null; erro: string | null };

function sessaoDoSalvo(s: QuizSalvo, modo: Modo = "estudo"): Sessao {
  return { quiz: s.quiz, chaves: s.quiz.perguntas.map((p) => chave(s.id, p.id)), salvoId: s.id, modo };
}

function lerRevisao(): InfoRevisao {
  const agendas = revisao.agendas();
  return { vencidas: vencidas(agendas).length, agendadas: Object.keys(agendas).length, proxima: proximaData(agendas) };
}

function telaInicial(): Tela {
  const id = supabase ? idDaUrl() : null;
  return id ? { nome: "desafio", id, quiz: null, erro: null } : { nome: "inicio" };
}

export default function App() {
  const [tela, setTela] = useState<Tela>(telaInicial);
  const [salvos, setSalvos] = useState(() => armazenados.listar());
  const [tentativas, setTentativas] = useState(() => historico.listar());
  const [infoRevisao, setInfoRevisao] = useState(lerRevisao);
  // Ao abrir o app, um protetor segura a sequência se ontem passou sem a meta.
  const [prog, setProg] = useState<Progresso>(() => {
    const atual = armazenadoProgresso.ler();
    const novo = aplicarProtetor(estudo.ler(), atual, hoje());
    if (novo !== atual) armazenadoProgresso.gravar(novo);
    return novo;
  });
  const [sequencia, setSequencia] = useState(() => calcularSequencia(estudo.ler(), hoje(), prog.protegidos));
  const [prefs, setPrefs] = useState<Prefs>(lerPrefs);
  const [pedirPin, setPedirPin] = useState(false);
  const [sessaoLogin, setSessaoLogin] = useState<Session | null>(null);
  const [sync, setSync] = useState<EstadoSync>({ tipo: "desligado" });
  const [conta, setConta] = useState<{ motivo: string | null } | null>(null);
  const [linkCriado, setLinkCriado] = useState<{ tema: string; id: string } | null>(null);
  const [avisoTopo, setAvisoTopo] = useState<string | null>(null);
  const [envio, setEnvio] = useState<{ meuId: number | null; erro: string | null }>({ meuId: null, erro: null });
  const [ia, setIa] = useState<{ ocupado: boolean; erro: string | null }>({ ocupado: false, erro: null });
  // Prêmios dos baús abertos na partida em andamento; só entram no progresso quando ela termina.
  const baus = useRef<Recompensa[]>([]);

  function atualizarListas() {
    setSalvos(armazenados.listar());
    setInfoRevisao(lerRevisao());
  }

  function atualizarSequencia(p = armazenadoProgresso.ler()) {
    setSequencia(calcularSequencia(estudo.ler(), hoje(), p.protegidos));
  }

  function atualizarTudo() {
    atualizarListas();
    setTentativas(historico.listar());
    const p = armazenadoProgresso.ler();
    setProg(p);
    atualizarSequencia(p);
  }

  // Login: acompanha a sessão do Supabase (inclusive a volta do link do e-mail ou do Google).
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSessaoLogin(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => setSessaoLogin(sessao));
    return () => data.subscription.unsubscribe();
  }, []);

  const usuarioId = sessaoLogin?.user.id;
  // A sincronização recomeça só quando muda a pessoa, não a cada renovação do token.
  useEffect(() => {
    if (usuarioId) return iniciarSincronizacao(usuarioId, setSync, atualizarTudo);
  }, [usuarioId]);
  const estadoSync: EstadoSync = sessaoLogin ? sync : { tipo: "desligado" };

  // Desafio aberto por link: carrega o quiz compartilhado.
  const desafioCarregando = tela.nome === "desafio" && !tela.quiz && !tela.erro ? tela.id : null;
  useEffect(() => {
    if (!desafioCarregando) return;
    buscarDesafio(desafioCarregando)
      .then((quiz) =>
        setTela({ nome: "desafio", id: desafioCarregando, quiz, erro: quiz ? null : "Este desafio não existe mais ou o link está incompleto." }),
      )
      .catch((e: Error) => setTela({ nome: "desafio", id: desafioCarregando, quiz: null, erro: e.message }));
  }, [desafioCarregando]);

  function irPara(t: Tela) {
    setTela(t);
    setPedirPin(false);
    window.scrollTo({ top: 0 });
  }

  function irParaInicio() {
    // Tira o ?desafio= da barra de endereço para não reabrir o desafio ao recarregar.
    if (new URLSearchParams(window.location.search).has(PARAMETRO_URL)) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    irPara({ nome: "inicio" });
  }

  function aoResponsavel() {
    if (prefs.pin) {
      setPedirPin(true);
      window.scrollTo({ top: 0 });
    } else irPara({ nome: "criar" });
  }

  function comecar(sessao: Sessao, fila = sessao.quiz.perguntas.map((_, i) => i)) {
    baus.current = [];
    setIa({ ocupado: false, erro: null });
    // "rodada" força o Responder a recomeçar do zero ao refazer o mesmo quiz.
    const comRelogio = !!sessao.desafio || sessao.modo === "relogio";
    irPara({ nome: "responder", sessao, fila, rodada: Date.now(), inicio: comRelogio ? Date.now() : undefined });
  }

  // Criar um quiz gera um rascunho: o responsável confere antes de liberar para a missão.
  function aoComecar(quiz: Quiz, salvar: boolean) {
    if (!salvar) return comecar({ quiz, chaves: quiz.perguntas.map(() => null), salvoId: null, modo: "exemplo" });
    const salvo = armazenados.adicionar(quiz, false);
    atualizarListas();
    irPara({ nome: "editar", salvo, revisando: true });
  }

  function aoAbrirSalvo(id: string) {
    const salvo = armazenados.buscar(id);
    if (salvo) comecar(sessaoDoSalvo(salvo));
  }

  function aoJogar(id: string, modo: ModoQuiz) {
    const salvo = armazenados.buscar(id);
    if (!salvo) return;
    const sessao = sessaoDoSalvo(salvo, modo);
    comecar(sessao, modo === "chefao" ? escolherChefao(salvo, revisao.agendas()) : undefined);
  }

  function aoMissao() {
    const missao = escolherMissao(armazenados.listar(), revisao.agendas(), hoje());
    if (!missao.chaves.length) return atualizarListas();
    const { quiz, chaves } = revisao.montarSessao(missao.chaves);
    comecar({ quiz: { ...quiz, tema: "Missão de hoje" }, chaves, salvoId: null, modo: "missao" });
  }

  function aoRevisar() {
    const { quiz, chaves } = revisao.montarSessao(vencidas(revisao.agendas()).slice(0, MAX_POR_REVISAO));
    if (quiz.perguntas.length) comecar({ quiz, chaves, salvoId: null, modo: "revisao" });
    else atualizarListas();
  }

  // Reforço de um assunto fraco: as perguntas com menor facilidade (as mais erradas) primeiro.
  function aoReforcar(quizId: string) {
    const salvo = armazenados.buscar(quizId);
    if (!salvo) return;
    const sessao = sessaoDoSalvo(salvo, "reforco");
    const agendas = revisao.agendas();
    const peso = (i: number) => agendas[sessao.chaves[i]!]?.facilidade ?? 2.5;
    const fila = salvo.quiz.perguntas.map((_, i) => i).sort((a, b) => peso(a) - peso(b)).slice(0, MAX_POR_REFORCO);
    comecar(sessao, fila);
  }

  function aoAbrirBau(): string {
    const base = aplicarRecompensas(armazenadoProgresso.ler(), baus.current);
    const premio = sortearBau(base);
    baus.current.push(premio);
    return descreverRecompensa(premio);
  }

  function registrarDesempenho(sessao: Sessao, respostas: Resposta[]) {
    const nomes = new Map(salvos.map((s) => [s.id, s.quiz.tema]));
    const partes = new Map<string, { quizId: string | null; tema: string; acertos: number; total: number }>();
    for (const r of respostas) {
      const c = sessao.chaves[r.indice];
      const quizId = c ? separarChave(c).quizId : null;
      const k = quizId ?? "";
      const parte = partes.get(k) ?? { quizId, tema: (quizId && nomes.get(quizId)) || sessao.quiz.tema, acertos: 0, total: 0 };
      parte.total++;
      if (r.certo) parte.acertos++;
      partes.set(k, parte);
    }
    desempenho.registrar([...partes.values()]);
  }

  // Calcula o que a partida rendeu: XP, medalhas, recorde, chefão, figurinhas e protetor.
  function atribuirGanhos(sessao: Sessao, respostas: Resposta[], itensXp: Parameters<typeof calcularXp>[0], inicio?: number): Ganhos {
    let p = armazenadoProgresso.ler();
    const xpInicial = p.xp;
    const nivelAntes = nivelDe(p.xp);
    const avisos: string[] = [];
    let confete = false;
    const dia = hoje();
    const pct = percentual(respostas);
    const acertos = respostas.filter((r) => r.certo).length;
    let xp = calcularXp(itensXp);
    const premios: Recompensa[] = [...baus.current];
    const quizId = sessao.salvoId;

    if (sessao.modo === "missao" && respostas.length > 0) {
      xp += XP_MISSAO;
      avisos.push("🎯 Missão de hoje cumprida!");
      if (pct >= 70) {
        const bau = sortearBau(aplicarRecompensas(p, premios));
        premios.push(bau);
        avisos.push(`🎁 Baú da missão: ${descreverRecompensa(bau)}`);
      }
    }
    if (sessao.modo === "chefao" && quizId) {
      if (pct >= 80) {
        const primeira = !p.chefoes[quizId];
        p = { ...p, chefoes: { ...p.chefoes, [quizId]: dia } };
        xp += primeira ? XP_CHEFAO : 15;
        avisos.push(primeira ? "👹 Chefão derrotado pela primeira vez! A medalha de ouro está mais perto." : "👹 Chefão derrotado de novo!");
        confete = true;
      } else {
        avisos.push("👹 O chefão ainda está de pé. Estude as explicações e tente de novo!");
      }
    }
    if (sessao.modo === "relogio" && quizId && inicio !== undefined && respostas.length === sessao.quiz.perguntas.length) {
      const ms = Date.now() - inicio;
      const novo = { ms, acertos, total: respostas.length };
      const antigo = p.recordes[quizId];
      if (!antigo) {
        p = { ...p, recordes: { ...p.recordes, [quizId]: novo } };
        avisos.push(`⏱ Primeiro recorde guardado: ${acertos}/${respostas.length} em ${formatarTempo(ms)}.`);
      } else if (acertos > antigo.acertos || (acertos === antigo.acertos && ms < antigo.ms)) {
        p = { ...p, recordes: { ...p.recordes, [quizId]: novo } };
        xp += XP_RECORDE;
        avisos.push(`🏅 Novo recorde: ${acertos}/${respostas.length} em ${formatarTempo(ms)}!`);
        confete = true;
      } else {
        avisos.push(`⏱ Seu recorde continua ${antigo.acertos}/${antigo.total} em ${formatarTempo(antigo.ms)}.`);
      }
    }
    for (const premio of baus.current) avisos.push(`🎁 Baú: ${descreverRecompensa(premio)}`);

    p = aplicarRecompensas({ ...p, xp: p.xp + xp }, premios);

    // Medalhas por domínio real: calculadas a partir da agenda de revisão já atualizada.
    const agendas = revisao.agendas();
    const ids = [...new Set(sessao.chaves.flatMap((c) => (c ? [separarChave(c).quizId] : [])))];
    for (const id of ids) {
      const salvo = armazenados.buscar(id);
      if (!salvo) continue;
      const medalha = calcularMedalha(salvo.quiz.perguntas.map((q) => chave(id, q.id)), agendas, !!p.chefoes[id]);
      if (ORDEM_MEDALHA.indexOf(medalha) <= ORDEM_MEDALHA.indexOf(p.medalhas[id] ?? "nenhuma")) continue;
      p = { ...p, medalhas: { ...p.medalhas, [id]: medalha } };
      avisos.push(`${EMOJI_MEDALHA[medalha]} Medalha de ${medalha} em ${salvo.quiz.tema}!`);
      confete = true;
      const figurinha = figurinhaNova(p);
      if (figurinha) {
        p = aplicarRecompensas(p, [figurinha]);
        avisos.push(`🃏 ${descreverRecompensa(figurinha)}`);
      }
    }
    if (nivelDe(p.xp).nivel > nivelAntes.nivel) {
      const figurinha = figurinhaNova(p);
      if (figurinha) {
        p = aplicarRecompensas(p, [figurinha]);
        avisos.push(`🃏 Nível novo rende ${descreverRecompensa(figurinha)}`);
      }
    }
    p = aplicarProtetor(estudo.ler(), p, dia);
    armazenadoProgresso.gravar(p);
    setProg(p);
    atualizarSequencia(p);
    return { xp: p.xp - xpInicial, nivelAntes, nivelDepois: nivelDe(p.xp), avisos, confete };
  }

  function aoTerminar(sessao: Sessao, fila: number[], respostas: Resposta[], extra: ExtraFim, inicio?: number) {
    const agendas = revisao.agendas();
    const dia = hoje();
    const itensXp = respostas.map((r) => {
      const c = sessao.chaves[r.indice];
      const agenda = c ? agendas[c] : undefined;
      return { certo: r.certo, recuperada: r.nota === "dificil", emDia: !!agenda && agenda.proxima <= dia };
    });
    revisao.registrar(
      respostas.flatMap((r) => {
        const c = sessao.chaves[r.indice];
        return c ? [{ chave: c, certo: r.certo, nota: notaDe(r) }] : [];
      }),
    );
    const acertos = respostas.filter((r) => r.certo).length;
    const anterior = historico.listar().find((t) => t.tema === sessao.quiz.tema);
    const dominou = respostas.length > 0 && percentual(respostas) >= 90 && !!anterior && anterior.total > 0 && (anterior.acertos / anterior.total) * 100 >= 90;
    historico.adicionar({ tema: sessao.quiz.tema, acertos, total: respostas.length, quando: Date.now() });
    registrarDesempenho(sessao, respostas);
    estudo.registrar(respostas.length);
    setTentativas(historico.listar());
    setInfoRevisao(lerRevisao());

    const ganhos = atribuirGanhos(sessao, respostas, itensXp, inicio);

    // Só a rodada completa de um desafio, com relógio, entra no placar.
    const noPlacar = !!sessao.desafio && inicio !== undefined && respostas.length === sessao.quiz.perguntas.length;
    setEnvio({ meuId: null, erro: null });
    if (noPlacar) {
      entrarNoPlacar(sessao.desafio!.id, sessao.desafio!.nome, acertos, respostas.length, Date.now() - inicio)
        .then((meuId) => setEnvio({ meuId, erro: null }))
        .catch((e: Error) => setEnvio({ meuId: null, erro: e.message }));
    }
    irPara({ nome: "resultado", sessao, respostas, noPlacar, ganhos, recuperadas: extra.recuperadas, fila, subirNivel: dominou });
  }

  function aoEditarSalvo(id: string) {
    const salvo = armazenados.buscar(id);
    if (salvo) irPara({ nome: "editar", salvo });
  }

  async function aoDesafiar(id: string) {
    const salvo = armazenados.buscar(id);
    if (!salvo) return;
    if (!sessaoLogin) {
      setConta({ motivo: "Entre na sua conta para criar o link do desafio. Quem recebe o link não precisa de conta." });
      window.scrollTo({ top: 0 });
      return;
    }
    setAvisoTopo("Criando o link…");
    try {
      setLinkCriado({ tema: salvo.quiz.tema, id: await criarDesafio(salvo.quiz) });
      setAvisoTopo(null);
    } catch (e) {
      setAvisoTopo(e instanceof Error ? e.message : "Algo deu errado.");
    }
    window.scrollTo({ top: 0 });
  }

  function salvarDesafio(quiz: Quiz) {
    armazenados.adicionar({ tema: quiz.tema, perguntas: quiz.perguntas });
    atualizarListas();
    irParaInicio();
  }

  // Gera um quiz novo a partir de perguntas deste quiz e já começa a jogar.
  async function gerarDerivado(sessao: Sessao, perguntas: Quiz["perguntas"], opcoes: { prefixo: string; nivel: "médio" | "difícil"; quantidade: number }) {
    setIa({ ocupado: true, erro: null });
    try {
      const texto =
        `Assunto: ${sessao.quiz.tema}.\n` +
        perguntas.map((p) => `${p.pergunta} Resposta: ${respostaCerta(p)}. ${p.explicacao}`).join("\n");
      const quiz = await pedirQuiz({
        modo: "texto",
        texto,
        quantidade: opcoes.quantidade,
        nivel: opcoes.nivel,
        tipos: ["multipla", "vf", "lacuna"],
        idade: prefs.idade,
      });
      const salvo = armazenados.adicionar({ ...quiz, tema: `${opcoes.prefixo}: ${sessao.quiz.tema}`.slice(0, 60) });
      atualizarListas();
      setIa({ ocupado: false, erro: null });
      comecar(sessaoDoSalvo(salvo));
    } catch (e) {
      setIa({ ocupado: false, erro: e instanceof Error ? e.message : "Algo deu errado ao gerar." });
    }
  }

  const painelDados = tela.nome === "painel" ? montarPainel(desempenho.listar(), salvos, hoje()) : null;

  return (
    <div className="pagina">
      <header>
        <h1>Caderno de <span className="marca">Quiz</span></h1>
        {supabase ? (
          <div className="cabeca-acoes">
            {sessaoLogin && <span className="etiqueta" title={statusSync(estadoSync)}>{estadoSync.tipo === "erro" ? "sem sincronizar" : "sincronizado"}</span>}
            <button className="btn mini" onClick={() => setConta(conta ? null : { motivo: null })}>
              {sessaoLogin ? "Minha conta" : "Entrar"}
            </button>
          </div>
        ) : (
          <span className="etiqueta">estude · responda · revise</span>
        )}
      </header>

      {conta && <Conta sessao={sessaoLogin} sync={estadoSync} motivo={conta.motivo} aoFechar={() => setConta(null)} />}

      {pedirPin && (
        <Pin pin={prefs.pin} aoAcertar={() => irPara({ nome: "criar" })} aoCancelar={() => setPedirPin(false)} />
      )}

      {!pedirPin && (tela.nome === "criar" || tela.nome === "inicio") && linkCriado && (
        <LinkDesafio tema={linkCriado.tema} id={linkCriado.id} aoFechar={() => setLinkCriado(null)} />
      )}
      {!pedirPin && (tela.nome === "criar" || tela.nome === "inicio") && avisoTopo && <p className="aviso" aria-live="polite">{avisoTopo}</p>}

      {!pedirPin && tela.nome === "inicio" && (
        <Inicio
          sequencia={sequencia}
          progresso={prog}
          missao={escolherMissao(salvos, revisao.agendas(), hoje())}
          salvos={salvos}
          som={prefs.som}
          aoAlternarSom={() => setPrefs(gravarPrefs({ som: !prefs.som }))}
          aoMissao={aoMissao}
          aoJogar={aoJogar}
          aoDesafiar={supabase ? aoDesafiar : undefined}
          aoAlbum={() => irPara({ nome: "album" })}
          aoDesempenho={() => irPara({ nome: "painel" })}
          aoResponsavel={aoResponsavel}
        />
      )}

      {!pedirPin && tela.nome === "album" && (
        <Album
          progresso={prog}
          salvos={salvos}
          aoEscolherMascote={(id) => {
            const novo = { ...prog, mascote: id };
            armazenadoProgresso.gravar(novo);
            setProg(novo);
          }}
          aoVoltar={() => irPara({ nome: "inicio" })}
        />
      )}

      {tela.nome === "criar" && (
        <div className="acoes">
          <button className="link" onClick={() => irPara({ nome: "inicio" })}>← Voltar para a tela da aluna</button>
        </div>
      )}

      {tela.nome === "criar" && (
        <Meta
          sequencia={sequencia}
          aoMudarMeta={(meta) => {
            estudo.definirMeta(meta);
            atualizarSequencia();
          }}
          aoVerDesempenho={() => irPara({ nome: "painel" })}
        />
      )}

      {tela.nome === "criar" && (
        <Criar
          aoComecar={aoComecar}
          aoAbrirSalvo={aoAbrirSalvo}
          aoEditarSalvo={aoEditarSalvo}
          aoRevisar={aoRevisar}
          aoDesafiar={supabase ? aoDesafiar : undefined}
          salvos={salvos}
          tentativas={tentativas}
          revisao={infoRevisao}
        />
      )}

      {tela.nome === "criar" && <Ajustes prefs={prefs} aoMudar={setPrefs} />}
      {tela.nome === "criar" && <Backup aoImportar={atualizarTudo} logado={!!sessaoLogin} />}

      {!pedirPin && tela.nome === "painel" && painelDados && (
        <Painel
          painel={painelDados}
          resumo={resumoSemanal(painelDados, estudo.ler(), salvos, prog.medalhas, hoje())}
          aoReforcar={aoReforcar}
          aoVoltar={() => irPara({ nome: "inicio" })}
        />
      )}

      {tela.nome === "desafio" && !tela.quiz && (
        <section className="folha">
          <span className="etiqueta">Desafio</span>
          {tela.erro ? <p className="aviso erro">{tela.erro}</p> : <p className="pequeno">Carregando o desafio…</p>}
          {tela.erro && <div className="acoes"><button className="btn" onClick={irParaInicio}>Ir para o início</button></div>}
        </section>
      )}

      {tela.nome === "desafio" && tela.quiz && (
        <DesafioInicio
          quiz={tela.quiz}
          aoSair={irParaInicio}
          aoComecar={(nome) =>
            comecar({ quiz: tela.quiz!, chaves: tela.quiz!.perguntas.map(() => null), salvoId: null, modo: "desafio", desafio: { id: tela.id, nome } })
          }
        />
      )}

      {tela.nome === "responder" && (
        <Responder
          key={tela.rodada}
          quiz={tela.sessao.quiz}
          fila={tela.fila}
          inicio={tela.inicio}
          repetirErros={REPETE_ERROS.includes(tela.sessao.modo)}
          semAjuda={tela.sessao.modo === "chefao"}
          rotulo={ROTULOS[tela.sessao.modo]}
          aoAbrirBau={tela.sessao.modo === "bau" ? aoAbrirBau : undefined}
          aoTerminar={(r, extra) => aoTerminar(tela.sessao, tela.fila, r, extra, tela.inicio)}
          aoSair={irParaInicio}
        />
      )}

      {tela.nome === "resultado" && (
        <Resultado
          quiz={tela.sessao.quiz}
          respostas={tela.respostas}
          ganhos={tela.ganhos}
          repetiu={REPETE_ERROS.includes(tela.sessao.modo)}
          recuperadas={tela.recuperadas}
          aoRefazerErradas={() =>
            // Refazer as erradas é treino: fica fora do placar.
            comecar({ ...tela.sessao, desafio: undefined, modo: "estudo" }, tela.respostas.filter((r) => !r.certo).map((r) => r.indice))
          }
          aoRefazer={() => comecar(tela.sessao, tela.fila)}
          aoNovo={tela.sessao.desafio ? () => salvarDesafio(tela.sessao.quiz) : irParaInicio}
          rotuloNovo={tela.sessao.desafio ? "Salvar nos meus quizzes" : "Voltar ao início"}
          aoEditar={tela.sessao.salvoId ? () => aoEditarSalvo(tela.sessao.salvoId!) : undefined}
          aoMiniAula={
            percentual(tela.respostas) < 50 && tela.sessao.modo !== "mini" && tela.sessao.modo !== "desafio"
              ? () => comecar({ quiz: miniAulaDe(tela.sessao.quiz), chaves: tela.sessao.quiz.perguntas.map(() => null), salvoId: null, modo: "mini" })
              : undefined
          }
          aoMaisSobreErros={
            tela.sessao.modo !== "desafio" && tela.sessao.modo !== "mini"
              ? () =>
                  void gerarDerivado(tela.sessao, tela.respostas.filter((r) => !r.certo).map((r) => tela.sessao.quiz.perguntas[r.indice]), {
                    prefixo: "Reforço",
                    nivel: "médio",
                    quantidade: 5,
                  })
              : undefined
          }
          aoVersaoDesafio={
            tela.subirNivel
              ? () => void gerarDerivado(tela.sessao, tela.sessao.quiz.perguntas, { prefixo: "Desafio", nivel: "difícil", quantidade: 8 })
              : undefined
          }
          ocupado={ia.ocupado}
          erroIA={ia.erro}
        >
          {tela.noPlacar && tela.sessao.desafio && (
            <Placar desafioId={tela.sessao.desafio.id} meuId={envio.meuId} erroEnvio={envio.erro} />
          )}
        </Resultado>
      )}

      {tela.nome === "editar" && (
        <Editor
          key={tela.salvo.id}
          quiz={tela.salvo.quiz}
          revisando={tela.revisando}
          aoSalvar={(quiz) => {
            armazenados.atualizar(tela.salvo.id, quiz);
            atualizarListas();
            irPara({ nome: "criar" });
          }}
          aoLiberar={(quiz, jogar) => {
            armazenados.atualizar(tela.salvo.id, quiz, true);
            atualizarListas();
            const salvo = armazenados.buscar(tela.salvo.id);
            if (jogar && salvo) comecar(sessaoDoSalvo(salvo));
            else irPara({ nome: "criar" });
          }}
          aoCancelar={() => irPara({ nome: "criar" })}
          aoApagarQuiz={() => {
            armazenados.remover(tela.salvo.id);
            atualizarListas();
            irPara({ nome: "criar" });
          }}
        />
      )}
    </div>
  );
}
