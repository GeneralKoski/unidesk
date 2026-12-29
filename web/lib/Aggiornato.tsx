import { useEffect, useState } from "react";
import { ReloadOutlined, WarningOutlined } from "@ant-design/icons";

interface Fonte {
  at: number;
  data: unknown;
  error: Error | null;
  loading: boolean;
  aggiorna: () => void;
}

function quantoFa(at: number): string {
  const min = Math.floor((Date.now() - at) / 60_000);
  if (min < 1) return "Aggiornato ora";
  if (min < 60) return `Aggiornato ${min} min fa`;
  const ore = Math.floor(min / 60);
  if (ore < 24) return `Aggiornato ${ore} ${ore === 1 ? "ora" : "ore"} fa`;
  const giorni = Math.floor(ore / 24);
  return `Aggiornato ${giorni} ${giorni === 1 ? "giorno" : "giorni"} fa`;
}

export default function Aggiornato({ fonti }: { fonti: Fonte[] }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const loading = fonti.some((f) => f.loading);
  const errore = fonti.some((f) => f.error);
  const date = fonti.filter((f) => f.data !== null).map((f) => f.at);
  const testo = loading
    ? "Aggiornamento…"
    : date.length
      ? quantoFa(Math.min(...date))
      : "Riprova";

  return (
    <button
      type="button"
      className="u-refresh"
      disabled={loading}
      onClick={() => fonti.forEach((f) => f.aggiorna())}
      title={errore ? "Ultimo aggiornamento non riuscito: tocca per riprovare" : "Aggiorna adesso"}
    >
      {errore && !loading ? <WarningOutlined /> : <ReloadOutlined spin={loading} />}
      {testo}
    </button>
  );
}
