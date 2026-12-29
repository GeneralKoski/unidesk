import { Button, Drawer, Select, Switch } from "antd";
import type { RigaLibretto } from "@unidesk/core";
import { idEsame, type useScaletta } from "./scaletta";

export default function ScalettaDrawer({
  open,
  onClose,
  isMobile,
  esami,
  altre,
  scaletta,
}: {
  open: boolean;
  onClose: () => void;
  isMobile: boolean;
  esami: RigaLibretto[];
  altre: RigaLibretto[];
  scaletta: ReturnType<typeof useScaletta>;
}) {
  const posizioni = esami.map((_, i) => ({ value: i + 1, label: String(i + 1) }));

  const riga = (r: RigaLibretto, posizione?: number) => (
    <div key={idEsame(r)} className="u-scaletta-riga">
      {posizione !== undefined && (
        <Select
          value={posizione}
          options={posizioni}
          onChange={(p) => scaletta.sposta(esami, idEsame(r), p)}
          aria-label={`Posizione di ${r.adDes}`}
          style={{ width: 68 }}
        />
      )}
      <div className="u-exam-main">
        <div className="u-exam-name">{r.adDes}</div>
        <div className="u-exam-info">{r.peso} CFU</div>
      </div>
      <Switch
        checked={posizione !== undefined}
        onChange={(v) => scaletta.segnaEsame(idEsame(r), v)}
        aria-label={`${r.adDes} è un esame`}
      />
    </div>
  );

  return (
    <Drawer
      title="La tua scaletta"
      open={open}
      onClose={onClose}
      placement={isMobile ? "bottom" : "right"}
      height="85vh"
      width={440}
      extra={
        <Button type="link" onClick={() => scaletta.azzera([...esami, ...altre])}>
          Ripristina
        </Button>
      }
    >
      <p className="u-exam-info" style={{ marginTop: 0 }}>
        Scegli il numero di ogni esame: gli altri scalano da soli. Spegni
        l&apos;interruttore per ciò che non è un esame.
      </p>
      {esami.map((r, i) => riga(r, i + 1))}
      {altre.length > 0 && <div className="u-list-label">Non sono esami</div>}
      {altre.map((r) => riga(r))}
    </Drawer>
  );
}
