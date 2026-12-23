import { CSSProperties, ReactNode } from "react";
import type { RigaDaSostenere } from "@unidesk/core";

type Tone = "neutral" | "blue" | "green" | "gold" | "orange" | "purple";

export default function Chip({
  tone = "neutral",
  style,
  children,
}: {
  tone?: Tone;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <span className="u-chip" data-tone={tone} style={style}>
      {children}
    </span>
  );
}

export function StatoChip({ riga }: { riga: RigaDaSostenere }) {
  if (riga.numPrenotazioni > 0) return <Chip tone="blue">Prenotato</Chip>;
  if (riga.prenotazione?.stato === "esterno") return <Chip tone="orange">Su Esse3</Chip>;
  const n = riga.prenotazione?.prenotabili ?? 0;
  if (n > 0) return <Chip tone="gold">{n === 1 ? "1 prenotabile" : `${n} prenotabili`}</Chip>;
  return <Chip>Nessun appello</Chip>;
}
