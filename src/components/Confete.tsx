import { useMemo } from "react";

const CORES = ["#ffe45c", "#ff6b6b", "#4dd599", "#5b8cff", "#c77dff", "#ff9f43"];

// Chuva de confete só em CSS; some sozinha e fica parada quando o aparelho pede menos movimento.
export function Confete({ quantidade = 36 }: { quantidade?: number }) {
  const pecas = useMemo(
    () =>
      Array.from({ length: quantidade }, (_, i) => ({
        i,
        // Espalhamento fixo por índice: sem sorteio durante a renderização.
        esquerda: (i * 37 + 11) % 100,
        atraso: ((i * 13) % 6) / 10,
        duracao: 1.8 + ((i * 7) % 14) / 10,
        cor: CORES[i % CORES.length],
        giro: (i * 47) % 360,
      })),
    [quantidade],
  );
  return (
    <div className="confete" aria-hidden="true">
      {pecas.map((p) => (
        <i
          key={p.i}
          style={{ left: `${p.esquerda}%`, background: p.cor, animationDelay: `${p.atraso}s`, animationDuration: `${p.duracao}s`, rotate: `${p.giro}deg` }}
        />
      ))}
    </div>
  );
}
