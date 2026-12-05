import { lerPrefs } from "./prefs";

// Sons e vibração curtos, gerados no aparelho (sem arquivos de áudio).

export type Efeito = "acerto" | "erro" | "combo" | "fim" | "bau" | "nivel";

let contexto: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    contexto ??= new AudioContext();
    if (contexto.state === "suspended") void contexto.resume();
    return contexto;
  } catch {
    return null;
  }
}

function nota(ctx: AudioContext, freq: number, inicio: number, duracao: number, tipo: OscillatorType = "sine", volume = 0.12) {
  const osc = ctx.createOscillator();
  const ganho = ctx.createGain();
  osc.type = tipo;
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + inicio;
  ganho.gain.setValueAtTime(0.0001, t0);
  ganho.gain.exponentialRampToValueAtTime(volume, t0 + 0.02);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao);
  osc.connect(ganho).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duracao + 0.05);
}

// Notas (Hz) de cada efeito: [frequência, início, duração].
const MELODIAS: Record<Efeito, [number, number, number][]> = {
  acerto: [[660, 0, 0.12], [880, 0.1, 0.18]],
  erro: [[220, 0, 0.18], [175, 0.14, 0.24]],
  combo: [[660, 0, 0.08], [880, 0.08, 0.08], [1100, 0.16, 0.2]],
  fim: [[523, 0, 0.14], [659, 0.14, 0.14], [784, 0.28, 0.14], [1047, 0.42, 0.34]],
  bau: [[392, 0, 0.1], [523, 0.1, 0.1], [659, 0.2, 0.1], [784, 0.3, 0.1], [1047, 0.4, 0.3]],
  nivel: [[523, 0, 0.12], [784, 0.12, 0.12], [1047, 0.24, 0.12], [1319, 0.36, 0.4]],
};

const VIBRACAO: Record<Efeito, number | number[]> = { acerto: 25, erro: [40, 40, 40], combo: [20, 30, 20], fim: [30, 40, 60], bau: [30, 30, 30, 30, 60], nivel: [40, 40, 80] };

export function tocar(efeito: Efeito): void {
  if (!lerPrefs().som) return;
  try {
    navigator.vibrate?.(VIBRACAO[efeito]);
  } catch {
    // Alguns navegadores bloqueiam a vibração fora de um toque.
  }
  const ctx = audio();
  if (!ctx) return;
  for (const [freq, inicio, duracao] of MELODIAS[efeito]) nota(ctx, freq, inicio, duracao, efeito === "erro" ? "triangle" : "sine");
}

export const podeFalar = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Lê um texto em voz alta; inglês quando o tema parece de inglês.
export function falar(texto: string, tema = ""): void {
  if (!podeFalar()) return;
  window.speechSynthesis.cancel();
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = /ingl[eê]s|english/i.test(tema) ? "en-US" : "pt-BR";
  fala.rate = 0.95;
  window.speechSynthesis.speak(fala);
}
