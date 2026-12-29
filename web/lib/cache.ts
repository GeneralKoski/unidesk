import { useCallback, useEffect, useState } from "react";
import { getJSON } from "./api";

// Dati già scaricati, salvati sul dispositivo: le pagine li mostrano subito e
// richiamano Esse3/Elly solo quando sono più vecchi della loro durata. Si
// svuota al logout e a sessione scaduta. Ogni voce porta il suo utente, perché
// il browser può essere condiviso e avere più schede aperte.
const PREFIX = "unidesk:cache:";
export const CHIAVE_UTENTE = PREFIX + "utente";

export interface Utente {
  user: string;
  matricola: string | null;
}

export function leggiUtente(): Utente | null {
  try {
    const raw = window.localStorage.getItem(CHIAVE_UTENTE);
    return raw ? ((JSON.parse(raw) as { data?: Utente }).data ?? null) : null;
  } catch {
    return null;
  }
}

export function scriviUtente(data: Utente): void {
  try {
    window.localStorage.setItem(CHIAVE_UTENTE, JSON.stringify({ data }));
  } catch {}
}

const MINUTO = 60_000;
export const DURATA = {
  carriere: 24 * 60 * MINUTO,
  esami: 30 * MINUTO,
  corsi: 12 * 60 * MINUTO,
  materiali: 60 * MINUTO,
  // Gli appelli si prenotano: si mostra la copia, ma si ricontrolla sempre.
  appelli: 0,
};

interface Voce<T> {
  user: string;
  data: T;
  at: number;
}

function leggi<T>(key: string): Voce<T> | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    const voce = raw ? (JSON.parse(raw) as Voce<T>) : null;
    return voce && voce.user === leggiUtente()?.user ? voce : null;
  } catch {
    return null;
  }
}

function scrivi<T>(key: string, voce: Voce<T>): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(voce));
  } catch {}
}

// Cresce a ogni svuotamento: una risposta partita prima non va più salvata.
let generazione = 0;
const inCorso = new Map<string, Promise<unknown>>();

export function svuota(prefisso = ""): void {
  generazione++;
  inCorso.clear();
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(PREFIX + prefisso)) window.localStorage.removeItem(k);
    }
  } catch {}
}

function scarica<T>(url: string): Promise<T> {
  let p = inCorso.get(url) as Promise<T> | undefined;
  if (!p) {
    p = getJSON<T>(url).finally(() => {
      if (inCorso.get(url) === p) inCorso.delete(url);
    });
    inCorso.set(url, p);
  }
  return p;
}

interface Stato<T> {
  url: string | null;
  data: T | null;
  at: number;
  error: Error | null;
  loading: boolean;
}

function iniziale<T>(url: string | null): Stato<T> {
  const voce = url ? leggi<T>(url) : null;
  return {
    url,
    data: voce?.data ?? null,
    at: voce?.at ?? 0,
    error: null,
    loading: url !== null && !voce,
  };
}

// `parziale` riconosce le risposte incomplete: non sostituiscono una copia
// completa e, se sono tutto quello che c'è, vengono richieste di nuovo.
export function useCached<T>(
  url: string | null,
  durata: number,
  parziale?: (data: T) => boolean,
) {
  const [stato, setStato] = useState<Stato<T>>(() => iniziale(url));
  if (stato.url !== url) setStato(iniziale(url));

  const aggiorna = useCallback(async () => {
    if (!url) return;
    const gen = generazione;
    const user = leggiUtente()?.user;
    // Vale anche se l'uscita o il cambio utente avvengono in un'altra scheda.
    const superata = () => gen !== generazione || user !== leggiUtente()?.user;
    const set = (patch: Partial<Stato<T>>) =>
      setStato((s) => {
        if (s.url !== url) return s;
        return superata()
          ? { ...s, loading: false, error: new Error("Aggiornamento interrotto") }
          : { ...s, ...patch };
      });
    set({ loading: true });
    try {
      const data = await scarica<T>(url);
      if (superata()) return set({});
      const incompleta = parziale?.(data) ?? false;
      if (incompleta && leggi(url)) {
        set({ loading: false, error: new Error("Risposta incompleta") });
        return;
      }
      const at = Date.now();
      if (user) scrivi(url, { user, data, at: incompleta ? 0 : at });
      set({ data, at, error: null, loading: false });
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err : new Error(String(err)) });
    }
    // `parziale` è una funzione pura: non deve far ripartire la richiesta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // All'apertura e quando si torna sull'app, che da installata resta aperta.
  useEffect(() => {
    if (!url) return;
    const seScaduta = () => {
      if (document.visibilityState !== "visible") return;
      const voce = leggi(url);
      if (!voce || Date.now() - voce.at >= durata) aggiorna();
    };
    seScaduta();
    document.addEventListener("visibilitychange", seScaduta);
    return () => document.removeEventListener("visibilitychange", seScaduta);
  }, [url, durata, aggiorna]);

  return { ...stato, aggiorna };
}
