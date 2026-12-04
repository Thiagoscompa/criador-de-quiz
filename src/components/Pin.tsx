import { useState } from "react";

interface Props {
  pin: string;
  aoAcertar: () => void;
  aoCancelar: () => void;
}

export function Pin({ pin, aoAcertar, aoCancelar }: Props) {
  const [digitado, setDigitado] = useState("");
  const [erro, setErro] = useState(false);

  function mudar(valor: string) {
    const v = valor.replace(/\D/g, "").slice(0, 4);
    setDigitado(v);
    setErro(false);
    if (v.length === 4) {
      if (v === pin) aoAcertar();
      else {
        setErro(true);
        setDigitado("");
      }
    }
  }

  return (
    <section className="folha">
      <h2>Área do responsável</h2>
      <div>
        <label htmlFor="pin-entrada">Digite o PIN de 4 números</label>
        <input id="pin-entrada" type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={4} value={digitado} onChange={(e) => mudar(e.target.value)} />
        {erro && <p className="aviso erro" aria-live="polite">PIN errado. Tente de novo.</p>}
      </div>
      <div className="acoes"><button className="btn" onClick={aoCancelar}>Voltar</button></div>
    </section>
  );
}
