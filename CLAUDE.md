# unidesk

Web app (Unipr, Scienze Informatiche) che integra Esse3 ed Elly in un'unica
interfaccia, con login per utente. Monorepo a workspace npm: `packages/core` +
`web`.

## Struttura

- `packages/core/` — client condivisi. **Unica fonte** per parlare con
  Esse3/Elly; non duplicare la logica HTTP altrove.
  - `esse3/client.ts` — Basic Auth stateless (header ricalcolato a ogni call).
    Libretto, media, appelli `calesa`, prenotazione/disiscrizione.
  - `elly/client.ts` — login **Shibboleth SSO** via fetch → sessione Moodle +
    sesskey, API AJAX interne; sessione **per-utente** con refresh automatico.
  - `config.ts` — solo base URL (`esse3Base`, `ellyBases`); nessuna credenziale.
    Unipr tiene **un'istanza Moodle per anno accademico** (`elly2025`,
    `elly2026`, …) e le iscrizioni **non migrano**: i corsi degli esami
    arretrati restano su quella del loro anno. `ellyBases()` ritorna tutte le
    istanze da leggere (`ELLY_BASES` separate da virgola, altrimenti anno
    corrente + precedente calcolati dalla data). Ogni `Course` porta la propria
    `base`, e contenuti/cartelle/file la richiedono come parametro: va
    **sempre** validata con `isKnownEllyBase` prima di costruire un client.
- `web/` — Next.js 15 + Ant Design.
  - `app/` — pagine (dashboard, esami, corsi) + login gate in `AppShell`.
  - `app/globals.css` — stile condiviso (classi `u-*`); tema Ant Design in
    `app/layout.tsx`. Sotto i 992px (`lg`) vale la UI mobile, stessi componenti.
  - `lib/` — pezzi riusabili: `Chip`, `RowCard`, `Materiale` (icone per tipo di
    file), `SortableGrid`.
  - È una **PWA**: è lei l'app mobile (`unidesk-mobile` è stata dismessa). Su
    Android installata, i file di Elly si aprono nella stessa finestra,
    altrimenti "indietro" chiude l'app.
  - `lib/cache.ts` — copia dei dati in `localStorage` (`useCached`, durate in
    `DURATA`): le pagine la mostrano subito e aggiornano quando è scaduta. Va
    svuotata a logout, 401 e cambio utente, e dopo ogni scrittura.
  - `lib/scaricaTutto.ts` — da loggati scarica in sottofondo ciò che manca o è
    scaduto, max 3 richieste insieme per servizio. Gli URL stanno in
    `lib/indirizzi.ts` perché sono anche la chiave della copia. Le cartelle Elly
    restano a richiesta: aprirle può segnarle come viste.
  - `lib/scaletta.ts` — ordine degli esami scelto dall'utente e attività che non
    sono esami (tirocinio, prova finale: riconosciute dal nome, correggibili).
    Vale per Home e simulatore; Esami e Corsi hanno il loro riordino.
  - `app/api/**` — route server-side che wrappano `@unidesk/core`.
  - `app/api/auth/**` + `lib/session.ts` — login/logout/me e sessione cifrata.
  - Le credenziali non lasciano il server.

## Comandi

- `npm install` (dalla root).
- `npm run web` — UI su http://localhost:3000.

## Credenziali e sessione

- Ogni utente fa **login** con le credenziali Unipr; validate su Esse3.
- Conservate **cifrate** in un cookie di sessione (`iron-session`, httpOnly).
- Nel `.env`: `SESSION_SECRET` (obbligatorio) + `ESSE3_BASE`/`ELLY_BASES` (default
  Unipr). Niente credenziali nel codice o nel `.env`.

## Regole

- Le **scritture** (prenotazione/disiscrizione appelli) richiedono conferma
  esplicita nell'interfaccia.
- Nessun dato personale (matId, matricola, CF) committato: si scopre a runtime.
- Repo pubblica; `.env` e `node_modules` in `.gitignore`. Servire in HTTPS in
  produzione (cookie `secure`).
