"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Drawer, Empty, Grid, Space, Spin, Switch, Typography } from "antd";
import { SettingOutlined } from "@ant-design/icons";
import type { RigaDaSostenere, TrattoCarriera } from "@unidesk/core";
import { getJSON } from "@/lib/api";
import { StatoChip } from "@/lib/Chip";
import RowCard from "@/lib/RowCard";
import SortableGrid from "@/lib/SortableGrid";

// Esami nascosti (es. prova finale, tirocinio: si convalidano, non hanno appelli).
const HIDDEN_KEY = "unidesk:hidden:esami";

function readHidden(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function EsamiPage() {
  const router = useRouter();
  const isMobile = !Grid.useBreakpoint().lg;
  const [matId, setMatId] = useState<number | null>(null);
  const [righe, setRighe] = useState<RigaDaSostenere[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    setHidden(readHidden());
  }, []);

  const setVisible = (id: string, visible: boolean) => {
    const next = visible ? hidden.filter((h) => h !== id) : [...hidden, id];
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {}
  };

  useEffect(() => {
    (async () => {
      try {
        const carriere = await getJSON<TrattoCarriera[]>("/api/esse3/carriere");
        const attiva = carriere.find((t) => t.staStuCod === "A") ?? carriere[0];
        if (!attiva) throw new Error("Nessuna carriera trovata");
        setMatId(attiva.matId);
        setRighe(
          await getJSON<RigaDaSostenere[]>(`/api/esse3/da-sostenere?matId=${attiva.matId}`),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading)
    return <Spin size="large" style={{ display: "block", marginTop: 80 }} />;

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Impossibile leggere Esse3"
        description={`${error}. Controlla le credenziali ESSE3_* nel file .env.`}
      />
    );
  }

  const idOf = (r: RigaDaSostenere) => String(r.chiaveADContestualizzata.adId);
  const visibili = righe.filter((r) => !hidden.includes(idOf(r)));
  const nascosti = righe.length - visibili.length;

  return (
    <div>
      <div className="u-title-row">
        <Typography.Title level={3}>Esami da sostenere</Typography.Title>
        {righe.length > 0 && (
          <Button
            icon={<SettingOutlined />}
            aria-label="Impostazioni esami"
            onClick={() => setSettingsOpen(true)}
          >
            {!isMobile && "Impostazioni"}
          </Button>
        )}
      </div>

      {visibili.length === 0 && (
        <Empty
          description={
            nascosti > 0 ? "Hai nascosto tutti gli esami" : "Nessun esame da sostenere"
          }
        />
      )}

      <SortableGrid
        items={visibili}
        getId={idOf}
        storageKey="unidesk:order:esami"
        renderItem={(r) => {
          const k = r.chiaveADContestualizzata;
          const q = new URLSearchParams({
            matId: String(matId),
            cdsId: String(k.cdsId),
            adsceId: String(r.adsceId),
            stuId: String(r.stuId),
            n: r.adDes,
          });
          const data = r.prenotazione?.dataAppello?.slice(0, 10);
          const ora = r.prenotazione?.oraAppello;
          return (
            <RowCard
              title={r.adDes}
              onClick={() => router.push(`/esami/${k.adId}?${q.toString()}`)}
              meta={
                <>
                  <Space size={8} wrap>
                    <Typography.Text type="secondary">{r.peso} CFU</Typography.Text>
                    <StatoChip riga={r} />
                  </Space>
                  {data && (
                    <div>
                      <Typography.Text type="secondary">
                        {r.numPrenotazioni > 0 ? "Il tuo appello:" : "Primo appello:"} {data}
                        {ora && `, ore ${ora}`}
                      </Typography.Text>
                    </div>
                  )}
                </>
              }
            />
          );
        }}
      />

      <Drawer
        title="Esami da mostrare"
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        placement={isMobile ? "bottom" : "right"}
        height="75vh"
      >
        {righe.map((r) => (
          <label key={idOf(r)} className="u-setting">
            <span>{r.adDes}</span>
            <Switch
              checked={!hidden.includes(idOf(r))}
              onChange={(visible) => setVisible(idOf(r), visible)}
            />
          </label>
        ))}
      </Drawer>
    </div>
  );
}
