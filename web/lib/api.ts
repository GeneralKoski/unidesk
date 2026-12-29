// Client helper per le fetch verso le API: su 401 (sessione scaduta) notifica
// l'app, che riporta al login.
export function notifyUnauthorized(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("unidesk:unauthorized"));
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly esse3Url: string | null = null,
  ) {
    super(message);
  }
}

export async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (res.status === 401) {
    notifyUnauthorized();
    throw new Error("Sessione scaduta");
  }
  const data = await res.json();
  if (!res.ok) throw new ApiError(data?.error ?? `HTTP ${res.status}`, data?.esse3Url ?? null);
  return data as T;
}
