import { useState } from "react";
import type { RigaLibretto } from "@unidesk/core";

// Ordine in cui l'utente vuole dare gli esami e attività che esami non sono
// (tirocinio, prova finale). Vale per Home e simulatore, su questo dispositivo.
const KEY = "unidesk:scaletta";

// Riconosciute dal nome; l'utente può correggere la scelta.
const NON_ESAME = /\b(tirocini\w*|stage|tesi|prova finale)\b/i;

interface Scaletta {
  ordine: string[];
  esame: Record<string, boolean>;
}

const VUOTA: Scaletta = { ordine: [], esame: {} };

function leggi(): Scaletta {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...VUOTA, ...(JSON.parse(raw) as Partial<Scaletta>) } : VUOTA;
  } catch {
    return VUOTA;
  }
}

export const idEsame = (r: RigaLibretto) => String(r.chiaveADContestualizzata.adId);

export function useScaletta() {
  const [scaletta, setScaletta] = useState<Scaletta>(leggi);

  const salva = (next: Scaletta) => {
    setScaletta(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };

  const isEsame = (r: RigaLibretto) =>
    scaletta.esame[idEsame(r)] ?? !NON_ESAME.test(r.adDes);

  // Chi non è ancora in scaletta resta in fondo, nell'ordine di Esse3.
  const ordina = <T extends RigaLibretto>(righe: T[]): T[] => {
    const posto = (r: T) => {
      const i = scaletta.ordine.indexOf(idEsame(r));
      return i < 0 ? Infinity : i;
    };
    return [...righe].sort((a, b) => {
      const [x, y] = [posto(a), posto(b)];
      return x === y ? 0 : x - y;
    });
  };

  // Mette l'esame alla posizione scelta (da 1) e fa scalare gli altri. Le altre
  // carriere hanno i loro esami nello stesso elenco e non vanno toccate.
  const sposta = (esami: RigaLibretto[], id: string, posizione: number) => {
    const ids = ordina(esami).map(idEsame);
    const altri = ids.filter((x) => x !== id);
    altri.splice(posizione - 1, 0, id);
    salva({
      ...scaletta,
      ordine: [...altri, ...scaletta.ordine.filter((x) => !ids.includes(x))],
    });
  };

  const segnaEsame = (id: string, esame: boolean) =>
    salva({ ...scaletta, esame: { ...scaletta.esame, [id]: esame } });

  const azzera = (righe: RigaLibretto[]) => {
    const ids = righe.map(idEsame);
    salva({
      ordine: scaletta.ordine.filter((x) => !ids.includes(x)),
      esame: Object.fromEntries(
        Object.entries(scaletta.esame).filter(([id]) => !ids.includes(id)),
      ),
    });
  };

  const haOrdine = (righe: RigaLibretto[]) =>
    righe.some((r) => scaletta.ordine.includes(idEsame(r)));

  return { isEsame, ordina, sposta, segnaEsame, azzera, haOrdine };
}
