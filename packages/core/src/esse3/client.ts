import type { Esse3Config } from "../config.js";
import type {
  Appello,
  AppelloConStato,
  Libretto,
  LibrettoStats,
  LoginResp,
  Presa,
  RigaDaSostenere,
  RigaLibretto,
  TrattoCarriera,
} from "./types.js";

// Le date calesa arrivano come "dd/MM/yyyy" (eventualmente con orario): non
// sono ISO, quindi Date.parse fallisce. Estraggo la parte data come ms UTC.
function parseEsse3Date(s: string | undefined): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s ?? "");
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
}

// "HH:mm" da un campo data/ora di Esse3. La mezzanotte vuol dire ora non
// impostata, non un esame a quell'ora.
function parseEsse3Ora(s: string | null | undefined): string | null {
  const ora = /\b(\d{2}:\d{2})(?::\d{2})?$/.exec(s ?? "")?.[1];
  return ora && ora !== "00:00" ? ora : null;
}

// Data e ora dell'esame. Un appello può avere più turni, anche in giorni
// diversi: chi è prenotato vede il proprio, gli altri il primo.
function quandoEsame(
  appello: Appello | undefined,
  presa?: Presa,
): { data: string | null; ora: string | null } {
  const inizio = appello?.dataInizioApp ?? presa?.dataEsa ?? null;
  const data = presa?.dataOraTurno || inizio;
  const stessoGiorno = data?.slice(0, 10) === inizio?.slice(0, 10);
  return {
    data,
    ora:
      parseEsse3Ora(presa?.dataOraTurno) ??
      (stessoGiorno ? parseEsse3Ora(appello?.oraEsa) : null),
  };
}

function startOfTodayUTC(): number {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

// e3rest accetta Basic Auth a ogni chiamata: è stateless, non serve gestire
// authToken né sessione (che scade in 15 min). La "login automatica" qui è
// semplicemente l'header Authorization ricalcolato dal client a ogni richiesta.
export class Esse3Client {
  private readonly auth: string;

  constructor(private readonly cfg: Esse3Config) {
    this.auth =
      "Basic " + Buffer.from(`${cfg.user}:${cfg.pass}`).toString("base64");
  }

  private async api<T>(
    path: string,
    init?: { method?: string; body?: unknown },
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: this.auth,
      Accept: "application/json",
    };
    if (init?.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(`${this.cfg.base}${path}`, {
      method: init?.method ?? "GET",
      headers,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    // Le scritture possono rispondere con corpo vuoto.
    const text = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status} ${res.statusText}`;
      try {
        const j = JSON.parse(text);
        msg = j?.retErrMsg ?? j?.errDetails?.[0]?.errorType ?? msg;
      } catch {
        /* corpo non JSON */
      }
      throw new Error(`Esse3 ${path} -> ${msg}`);
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  login(): Promise<LoginResp> {
    return this.api<LoginResp>("/login");
  }

  async getCarriere(): Promise<TrattoCarriera[]> {
    const { user } = await this.login();
    return user.trattiCarriera;
  }

  async getActiveCareer(): Promise<TrattoCarriera> {
    const carriere = await this.getCarriere();
    const attiva = carriere.find((t) => t.staStuCod === "A");
    if (!attiva) throw new Error("Nessuna carriera con stato attivo trovata.");
    return attiva;
  }

  // Le versioni dei service cambiano da ateneo ad ateneo: prova v2, ripiega v1.
  async getLibrettoRighe(matId: number): Promise<RigaLibretto[]> {
    for (const v of ["v2", "v1"] as const) {
      try {
        return await this.api<RigaLibretto[]>(
          `/libretto-service-${v}/libretti/${matId}/righe`,
        );
      } catch (err) {
        if (v === "v1") throw err;
      }
    }
    return [];
  }

  async getLibretto(matId: number): Promise<Libretto> {
    const righe = await this.getLibrettoRighe(matId);

    // La lode è un flag a parte nell'esito (non nel voto). Il nome del campo
    // varia tra atenei CINECA: si controllano i più comuni e si normalizza.
    for (const r of righe) {
      const e = r.esito as Record<string, unknown>;
      const flag = e.lodeFlg ?? e.lode ?? e.votoLode ?? e.lodeFl;
      r.esito.lode =
        flag === true || flag === 1 || flag === "1" || flag === "S" || flag === "L";
    }
    const superate = righe.filter((r) => r.stato.value === "S");
    const daFare = righe.filter((r) => r.stato.value !== "S");

    const cfuFatti = superate.reduce((s, r) => s + r.peso, 0);
    const conVoto = superate.filter((r) => r.esito.voto != null);
    const sommaPesata = conVoto.reduce(
      (s, r) => s + (r.esito.voto as number) * r.peso,
      0,
    );
    const pesoTot = conVoto.reduce((s, r) => s + r.peso, 0);

    const stats: LibrettoStats = {
      esamiSuperati: superate.length,
      cfuFatti,
      mediaPonderata: pesoTot ? sommaPesata / pesoTot : 0,
      esamiDaFare: daFare.length,
      cfuRimasti: daFare.reduce((s, r) => s + r.peso, 0),
    };

    return { righe, superate, daFare, stats };
  }

  // --- calesa: appelli e prenotazioni ---
  // Endpoint confermati su Unipr: calesa-service-v1 con path param.
  async getAppelli(cdsId: number, adId: number): Promise<Appello[]> {
    return this.api<Appello[]>(`/calesa-service-v1/appelli/${cdsId}/${adId}`);
  }

  // Prenotazioni dell'utente per la carriera (per sapere a cosa è iscritto).
  async getPrenotazioni(matId: number): Promise<Presa[]> {
    return this.api<Presa[]>(`/calesa-service-v1/prenotazioni/${matId}`);
  }

  // Appelli di un insegnamento arricchiti con lo stato dell'utente:
  // `prenotato` (è iscritto) e `prenotabile` (finestra iscrizioni aperta ora).
  async getAppelliConStato(
    matId: number,
    cdsId: number,
    adId: number,
  ): Promise<AppelloConStato[]> {
    const [appelli, prese] = await Promise.all([
      this.getAppelli(cdsId, adId),
      this.getPrenotazioni(matId).catch(() => [] as Presa[]),
    ]);
    const mie = new Map(
      prese.filter((p) => p.adId === adId).map((p) => [p.appId, p]),
    );
    const oggi = startOfTodayUTC();
    return appelli
      .map((a) => {
        const { data, ora } = quandoEsame(a, mie.get(a.appId));
        return { ...a, dataInizioApp: data ?? a.dataInizioApp, ora };
      })
      .filter((a) => {
        const esame = parseEsse3Date(a.dataInizioApp);
        return esame !== null && esame >= oggi; // solo date esame future
      })
      .sort(
        (a, b) =>
          (parseEsse3Date(a.dataInizioApp) ?? 0) -
          (parseEsse3Date(b.dataInizioApp) ?? 0),
      )
      .map((a) => {
        // Segnale autoritativo di Esse3: stato "P" = prenotazioni aperte.
        const prenotabile = a.stato === "P";
        const apertura = parseEsse3Date(a.dataInizioIscr);
        const iscrizioni: AppelloConStato["iscrizioni"] = prenotabile
          ? "aperta"
          : apertura !== null && oggi < apertura
            ? "futura"
            : "chiusa";
        // La disiscrizione è consentita solo finché la finestra è aperta
        // (stesso segnale "P" di Esse3): chiusa la finestra non si può più.
        return {
          ...a,
          prenotato: mie.has(a.appId),
          prenotabile,
          disiscrivibile: prenotabile,
          iscrizioni,
        };
      });
  }

  // Righe da sostenere arricchite con lo stato prenotazione, per la dashboard.
  // Per le righe prenotate la data è quella dell'appello a cui si è iscritti,
  // per quelle solo prenotabili è il primo appello con finestra aperta.
  async getDaSostenere(matId: number): Promise<RigaDaSostenere[]> {
    const [{ daFare }, prese] = await Promise.all([
      this.getLibretto(matId),
      this.getPrenotazioni(matId).catch(() => [] as Presa[]),
    ]);
    const oggi = startOfTodayUTC();

    return Promise.all(
      daFare.map(async (r): Promise<RigaDaSostenere> => {
        const { adId, cdsId } = r.chiaveADContestualizzata;
        const preseAd = prese.filter((p) => p.adId === adId);

        // Sia prenotato sia prenotabile servono la data esame dell'appello.
        if (r.numPrenotazioni > 0) {
          const appelli = await this.getAppelli(cdsId, adId).catch(
            () => [] as Appello[],
          );
          // Con più prenotazioni conta la prossima, non una già passata. Se
          // Esse3 non restituisce la prenotazione la data resta vuota: mostrare
          // il primo appello aperto farebbe credere di essere iscritti a quello.
          const conData = preseAd
            .map((p) => {
              const { data, ora } = quandoEsame(
                appelli.find((a) => a.appId === p.appId),
                p,
              );
              return { presa: p, data, ora, ms: parseEsse3Date(data ?? undefined) ?? 0 };
            })
            .sort((a, b) => a.ms - b.ms);
          const scelta = conData.find((p) => p.ms >= oggi) ?? conData.at(-1);
          return {
            ...r,
            prenotazione: {
              stato: "prenotato",
              prenotabili: 0,
              dataPrenotazione: scelta?.presa.dataIns ?? null,
              dataAppello: scelta?.data ?? null,
              oraAppello: scelta?.ora ?? null,
            },
          };
        }

        if (r.numAppelliPrenotabili > 0) {
          let appelli: Appello[] | null = null;
          try {
            appelli = await this.getAppelli(cdsId, adId);
          } catch {
            // Appelli non accessibili via API (restrizione Esse3, es. esami
            // mutuati): ci si fida del conteggio del libretto.
            appelli = null;
          }
          if (appelli === null) {
            return {
              ...r,
              prenotazione: {
                stato: "esterno",
                prenotabili: r.numAppelliPrenotabili,
                dataPrenotazione: null,
                dataAppello: null,
                oraAppello: null,
              },
            };
          }
          // Conteggio reale: appelli con stato "P" (prenotazioni aperte), non
          // il numAppelliPrenotabili del libretto che può sotto-contare.
          const aperti = appelli
            .filter((a) => a.stato === "P")
            .sort(
              (a, b) =>
                (parseEsse3Date(a.dataInizioApp) ?? Infinity) -
                (parseEsse3Date(b.dataInizioApp) ?? Infinity),
            );
          return {
            ...r,
            prenotazione: {
              stato: aperti.length > 0 ? "prenotabile" : "nessuno",
              prenotabili: aperti.length,
              dataPrenotazione: null,
              dataAppello: aperti[0]?.dataInizioApp ?? null,
              oraAppello: quandoEsame(aperti[0]).ora,
            },
          };
        }

        return {
          ...r,
          prenotazione: {
            stato: "nessuno",
            prenotabili: 0,
            dataPrenotazione: null,
            dataAppello: null,
            oraAppello: null,
          },
        };
      }),
    );
  }

  // SCRITTURA - richiede conferma esplicita lato chiamante (vedi README).
  // Iscrizione studente: POST sulla lista iscritti dell'appello, con l'adsceId
  // della riga di libretto (ParametriIscrizioneAppello).
  prenota(
    cdsId: number,
    adId: number,
    appId: number,
    adsceId: number,
  ): Promise<unknown> {
    return this.api(
      `/calesa-service-v1/appelli/${cdsId}/${adId}/${appId}/iscritti`,
      { method: "POST", body: { adsceId } },
    );
  }

  // SCRITTURA - richiede conferma esplicita lato chiamante (vedi README).
  // La cancellazione usa stuId nel path (non adsceId).
  disiscrivi(
    cdsId: number,
    adId: number,
    appId: number,
    stuId: number,
  ): Promise<unknown> {
    return this.api(
      `/calesa-service-v1/appelli/${cdsId}/${adId}/${appId}/iscritti/${stuId}`,
      { method: "DELETE" },
    );
  }
}
