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
  appelli: 30 * MINUTO,
  // Aprendo un corso si vogliono i materiali recenti; in sottofondo, dove si
  // riscaricano tutti i corsi, basta molto meno.
  materiali: 60 * MINUTO,
  materialiSfondo: 12 * 60 * MINUTO,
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

// Ultimo tentativo in sottofondo, per non insistere su ciò che fallisce.
const tentativi = new Map<string, number>();
const ATTESA_TENTATIVI = 30 * MINUTO;

// Avvisa le pagine aperte che una copia è stata aggiornata.
const EVENTO = "unidesk:cache";

export function svuota(prefisso = ""): void {
  generazione++;
  inCorso.clear();
  tentativi.clear();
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

// Richiede il dato e ne salva la copia, a meno che nel frattempo si sia usciti o
// sia cambiato utente, anche da un'altra scheda. `parziale` riconosce le
// risposte incomplete: non sostituiscono una copia completa e, se sono tutto
// quello che c'è, vengono richieste di nuovo.
async function rinfresca<T>(
  url: string,
  parziale?: (data: T) => boolean,
): Promise<{ data: T; at: number }> {
  const gen = generazione;
  const user = leggiUtente()?.user;
  const data = await scarica<T>(url);
  if (gen !== generazione || user !== leggiUtente()?.user) {
    throw new Error("Aggiornamento interrotto");
  }
  const incompleta = parziale?.(data) ?? false;
  if (incompleta && leggi(url)) throw new Error("Risposta incompleta");
  const at = Date.now();
  if (user) scrivi(url, { user, data, at: incompleta ? 0 : at });
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { url, data, at } }));
  return { data, at };
}

// Per lo scaricamento in sottofondo: la copia se è recente, altrimenti il dato
// aggiornato. Se è già stato chiesto da poco si accontenta di quello che c'è.
export async function ottieni<T>(
  url: string,
  durata: number,
  parziale?: (data: T) => boolean,
): Promise<T | null> {
  const voce = leggi<T>(url);
  if (voce && Date.now() - voce.at < durata) return voce.data;
  if (Date.now() - (tentativi.get(url) ?? 0) < ATTESA_TENTATIVI) return voce?.data ?? null;
  tentativi.set(url, Date.now());
  return (await rinfresca<T>(url, parziale)).data;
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

export function useCached<T>(
  url: string | null,
  durata: number,
  parziale?: (data: T) => boolean,
) {
  const [stato, setStato] = useState<Stato<T>>(() => iniziale(url));
  if (stato.url !== url) setStato(iniziale(url));

  const aggiorna = useCallback(async () => {
    if (!url) return;
    const set = (patch: Partial<Stato<T>>) =>
      setStato((s) => (s.url === url ? { ...s, ...patch } : s));
    set({ loading: true });
    try {
      set({ ...(await rinfresca<T>(url, parziale)), error: null, loading: false });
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

  // Copia aggiornata dallo scaricamento in sottofondo mentre la pagina è aperta.
  useEffect(() => {
    const onCopia = (e: Event) => {
      const { url: quale, data, at } = (e as CustomEvent).detail;
      if (quale === url) setStato((s) => (s.url === url ? { ...s, data, at, error: null } : s));
    };
    window.addEventListener(EVENTO, onCopia);
    return () => window.removeEventListener(EVENTO, onCopia);
  }, [url]);

  return { ...stato, aggiorna };
}
