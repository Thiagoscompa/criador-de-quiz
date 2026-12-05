import { useState } from "react";
import { gravarPrefs, IDADES, type Prefs } from "../lib/prefs";

interface Props {
  prefs: Prefs;
  aoMudar: (p: Prefs) => void;
}

// Ajustes do responsável: idade de quem estuda (afina o texto da IA) e PIN da área do responsável.
export function Ajustes({ prefs, aoMudar }: Props) {
  const [pin, setPin] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  function definirPin() {
    if (!/^\d{4}$/.test(pin)) return setAviso("O PIN tem 4 números.");
    aoMudar(gravarPrefs({ pin }));
    setPin("");
    setAviso("PIN definido. Ele só vale neste aparelho.");
  }

  return (
    <section className="folha">
      <span className="rotulo">Ajustes do responsável</span>
      <div className="linha">
        <div>
          <label htmlFor="idade">Idade de quem vai estudar</label>
          <select id="idade" value={prefs.idade} onChange={(e) => aoMudar(gravarPrefs({ idade: Number(e.target.value) }))}>
            {IDADES.map((i) => <option key={i} value={i}>{i} anos</option>)}
          </select>
          <p className="dica">As perguntas e explicações saem com linguagem dessa idade.</p>
        </div>
        <div>
          <label htmlFor="pin">PIN da área do responsável</label>
          {prefs.pin ? (
            <button className="btn" onClick={() => { aoMudar(gravarPrefs({ pin: "" })); setAviso("PIN removido."); }}>Remover PIN</button>
          ) : (
            <div className="tutor-entrada">
              <input id="pin" type="text" inputMode="numeric" maxLength={4} value={pin} placeholder="4 números" onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="off" />
              <button className="btn" onClick={definirPin} disabled={pin.length !== 4}>Definir PIN</button>
            </div>
          )}
          <p className="dica">Evita que a área de criar e editar quizzes abra sem querer.</p>
        </div>
      </div>
      {aviso && <p className="aviso" aria-live="polite">{aviso}</p>}
    </section>
  );
}
