// Indirizzi delle API usati sia dalle pagine sia dallo scaricamento iniziale:
// sono anche la chiave della copia salvata, quindi devono coincidere.
type Id = string | number | null;

export const URL_CARRIERE = "/api/esse3/carriere";
export const URL_CORSI = "/api/elly/courses?withStatus=1";

export const urlLibretto = (matId: Id) => `/api/esse3/libretto?matId=${matId}`;

export const urlDaSostenere = (matId: Id) => `/api/esse3/da-sostenere?matId=${matId}`;

export const urlAppelli = (matId: Id, cdsId: Id, adId: Id) =>
  `/api/esse3/appelli?matId=${matId}&cdsId=${cdsId}&adId=${adId}`;

export const urlMateriali = (courseId: Id, base: string) =>
  `/api/elly/contents?courseid=${courseId}${base ? `&base=${encodeURIComponent(base)}` : ""}`;
