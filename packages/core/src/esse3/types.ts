export interface TrattoCarriera {
  matId: number;
  matricola: string;
  cdsDes: string;
  staStuCod: string; // "A" = attivo, "X" = cessato
  staStuDes: string;
  dettaglioTratto: { annoCorso: number; cdsId: number; tipoCorsoCod: string };
}

export interface LoginResp {
  user: {
    firstName: string;
    lastName: string;
    trattiCarriera: TrattoCarriera[];
  };
}

export interface RigaLibretto {
  adDes: string;
  peso: number; // CFU
  tipoInsDes: string; // Obbligatorio / Opzionale
  stato: { value: string }; // "S" superata, "F" frequentata
  esito: { voto: number | null; dataEsa: string; lode?: boolean; dataVerb?: string; dataPubb?: string };
  numAppelliPrenotabili: number;
  numPrenotazioni: number;
  adsceId: number; // id AD-scelta dello studente, serve per la prenotazione
  stuId: number; // id studente, serve per la disiscrizione
  chiaveADContestualizzata: { adId: number; afId: number; cdsId: number };
  dataIns?: string; // data inserimento a libretto
}

export interface LibrettoStats {
  esamiSuperati: number;
  cfuFatti: number;
  mediaPonderata: number;
  esamiDaFare: number;
  cfuRimasti: number;
}

export interface Libretto {
  righe: RigaLibretto[];
  superate: RigaLibretto[];
  daFare: RigaLibretto[];
  stats: LibrettoStats;
}

// --- calesa: appelli e prenotazioni ---
// NB: forma dei campi best-guess, da confermare live con e3rest reale.

export interface Appello {
  appId: number;
  adId: number;
  cdsId: number;
  desApp: string; // descrizione appello
  dataInizioApp: string; // data dell'esame
  oraEsa?: string | null; // ora del primo turno, con data fittizia: "01/01/1900 10:00:00"
  dataInizioIscr: string; // apertura iscrizioni
  dataFineIscr: string; // chiusura iscrizioni
  numIscritti: number;
  note: string | null;
  stato: string; // "P" = Prenotazioni Aperte (prenotabile ora)
}

export interface Presa {
  appId: number;
  adId: number;
  cdsId: number;
  dataIns: string; // data della prenotazione
  dataEsa: string | null; // data dell'esame prenotato
  dataOraTurno?: string | null; // turno assegnato: "dd/MM/yyyy HH:mm:ss"
}

export interface PrenotazioneInfo {
  // "esterno" = prenotabile ma appelli non accessibili via API (gestione su Esse3)
  stato: "prenotato" | "prenotabile" | "esterno" | "nessuno";
  prenotabili: number; // numero di appelli realmente prenotabili ora (stato "P")
  dataPrenotazione: string | null; // valorizzata se prenotato
  dataAppello: string | null; // esame prenotato, o primo appello prenotabile
  oraAppello: string | null; // "HH:mm", null se Esse3 non la indica
}

export interface RigaDaSostenere extends RigaLibretto {
  prenotazione: PrenotazioneInfo;
}

export interface AppelloConStato extends Appello {
  ora: string | null; // "HH:mm" del proprio turno se prenotato, altrimenti del primo
  prenotato: boolean; // l'utente è iscritto a questo appello
  prenotabile: boolean; // finestra di iscrizione aperta ora
  disiscrivibile: boolean; // disiscrizione consentita ora (finestra ancora aperta)
  iscrizioni: "futura" | "aperta" | "chiusa"; // stato della finestra
}
