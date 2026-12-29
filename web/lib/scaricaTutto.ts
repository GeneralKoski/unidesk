import type { Course, RigaDaSostenere, TrattoCarriera } from "@unidesk/core";
import { DURATA, leggiUtente, ottieni } from "./cache";
import {
  URL_CARRIERE,
  URL_CORSI,
  urlAppelli,
  urlDaSostenere,
  urlLibretto,
  urlMateriali,
} from "./indirizzi";

export interface RispostaCorsi {
  courses: Course[];
  failed: string[];
}

export const corsiParziali = (r: RispostaCorsi) => r.failed.length > 0;

type Compito = () => Promise<unknown>;

// Poche richieste alla volta, per non sovraccaricare Esse3 ed Elly. Dopo
// qualche errore si lascia perdere il gruppo: il servizio non sta rispondendo.
const INSIEME = 3;
const MAX_ERRORI = 3;

async function esegui(user: string, compiti: Compito[]): Promise<void> {
  const coda = [...compiti];
  let errori = 0;
  const lavora = async () => {
    while (coda.length > 0 && errori < MAX_ERRORI && leggiUtente()?.user === user) {
      try {
        await coda.shift()!();
      } catch {
        errori++;
      }
    }
  };
  await Promise.all(Array.from({ length: INSIEME }, lavora));
}

async function esse3(user: string): Promise<void> {
  const carriere = await ottieni<TrattoCarriera[]>(URL_CARRIERE, DURATA.carriere);
  if (!carriere) return;
  const attiva = carriere.find((t) => t.staStuCod === "A") ?? carriere[0];
  const ordinate = [...carriere].sort((a, b) => Number(b === attiva) - Number(a === attiva));

  let righe: RigaDaSostenere[] = [];
  await esegui(
    user,
    ordinate.flatMap(({ matId }) => [
      () => ottieni(urlLibretto(matId), DURATA.esami),
      async () => {
        const r = await ottieni<RigaDaSostenere[]>(urlDaSostenere(matId), DURATA.esami);
        if (matId === attiva.matId) righe = r ?? [];
      },
    ]),
  );
  // "esterno": Esse3 non dà gli appelli via API, la chiamata fallirebbe.
  await esegui(
    user,
    righe
      .filter((r) => r.prenotazione.stato !== "esterno")
      .map(({ chiaveADContestualizzata: k }) => () =>
        ottieni(urlAppelli(attiva.matId, k.cdsId, k.adId), DURATA.appelli),
      ),
  );
}

// Le cartelle restano a richiesta: aprirne la pagina su Elly può segnarle come
// viste dallo studente.
async function elly(user: string): Promise<void> {
  const corsi = await ottieni<RispostaCorsi>(URL_CORSI, DURATA.corsi, corsiParziali);
  if (!corsi) return;
  await esegui(
    user,
    corsi.courses.map((c) => () =>
      ottieni(urlMateriali(c.id, c.base), DURATA.materialiSfondo),
    ),
  );
}

let attivo: string | null = null;

// Scarica in sottofondo tutto quello che manca o è scaduto.
export async function scaricaTutto(): Promise<void> {
  const user = leggiUtente()?.user;
  if (!user || attivo === user || document.visibilityState !== "visible") return;
  attivo = user;
  await Promise.allSettled([esse3(user), elly(user)]);
  if (attivo === user) attivo = null;
}
