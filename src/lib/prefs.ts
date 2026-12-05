// Ajustes deste aparelho (não sincronizam): idade de quem estuda, PIN da área do responsável e som.

const CHAVE = "quiz:prefs";

export const IDADE_PADRAO = 10;
export const IDADES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;

export interface Prefs {
  idade: number;
  // 4 dígitos; vazio = área do responsável aberta.
  pin: string;
  som: boolean;
}

export const PREFS_PADRAO: Prefs = { idade: IDADE_PADRAO, pin: "", som: true };

export function lerPrefs(): Prefs {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Partial<Prefs> | null;
    return {
      idade: typeof bruto?.idade === "number" && bruto.idade >= 5 && bruto.idade <= 18 ? bruto.idade : PREFS_PADRAO.idade,
      pin: typeof bruto?.pin === "string" && /^\d{4}$/.test(bruto.pin) ? bruto.pin : "",
      som: bruto?.som !== false,
    };
  } catch {
    return PREFS_PADRAO;
  }
}

export function gravarPrefs(mudanca: Partial<Prefs>): Prefs {
  const novas = { ...lerPrefs(), ...mudanca };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(novas));
  } catch {
    // Sem armazenamento: vale só até recarregar.
  }
  return novas;
}
