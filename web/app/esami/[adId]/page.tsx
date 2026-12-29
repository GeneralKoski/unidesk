"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Alert,
  App,
  Button,
  Empty,
  Popconfirm,
  Spin,
  Tooltip,
  Typography,
} from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import type { AppelloConStato } from "@unidesk/core";
import Aggiornato from "@/lib/Aggiornato";
import { ApiError, notifyUnauthorized } from "@/lib/api";
import { DURATA, svuota, useCached } from "@/lib/cache";
import { urlAppelli } from "@/lib/indirizzi";
import Chip from "@/lib/Chip";

const fmt = (d: string | undefined) => (d ? d.slice(0, 10) : "-");

// Le date di Esse3 arrivano come "dd/MM/yyyy".
function parseData(d: string | undefined): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d ?? "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
}

function traQuanto(data: Date): string {
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const giorni = Math.round((data.getTime() - oggi.getTime()) / 86_400_000);
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  return `tra ${giorni} giorni`;
}

function infoIscrizioni(a: AppelloConStato): string {
  if (a.iscrizioni === "aperta") return `Iscrizioni aperte fino al ${fmt(a.dataFineIscr)}`;
  if (a.iscrizioni === "futura")
    return `Iscrizioni dal ${fmt(a.dataInizioIscr)} al ${fmt(a.dataFineIscr)}`;
  return `Iscrizioni chiuse il ${fmt(a.dataFineIscr)}`;
}

export default function EsameDettaglioPage() {
  const { adId } = useParams<{ adId: string }>();
  const sp = useSearchParams();
  const matId = sp.get("matId");
  const cdsId = sp.get("cdsId");
  const adsceId = sp.get("adsceId");
  const stuId = sp.get("stuId");
  const nome = sp.get("n") ?? "Esame";

  const { message, modal } = App.useApp();
  const appelliQ = useCached<AppelloConStato[]>(
    urlAppelli(matId, cdsId, adId),
    DURATA.appelli,
  );
  const appelli = appelliQ.data;
  const error = appelli ? null : (appelliQ.error?.message ?? null);
  const esse3Url = appelliQ.error instanceof ApiError ? appelliQ.error.esse3Url : null;
  const [busy, setBusy] = useState<number | null>(null);

  const act = async (a: AppelloConStato, kind: "prenota" | "disiscrivi") => {
    setBusy(a.appId);
    try {
      const res = await fetch(`/api/esse3/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cdsId: Number(cdsId),
          adId: Number(adId),
          appId: a.appId,
          adsceId: Number(adsceId),
          stuId: Number(stuId),
        }),
      });
      if (res.status === 401) {
        notifyUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        if (data.questionarioUrl) {
          modal.confirm({
            title: "Questionario da compilare",
            content: `${data.error}. Compilalo su Esse3, poi torna qui e riprova la prenotazione.`,
            okText: "Vai al questionario",
            cancelText: "Chiudi",
            onOk: () => window.open(data.questionarioUrl, "_blank", "noopener"),
          });
        } else {
          message.error(data.error ?? `HTTP ${res.status}`);
        }
        return;
      }
      message.success(
        kind === "prenota" ? "Prenotazione effettuata" : "Disiscrizione effettuata",
      );
      // Lo stato delle prenotazioni è cambiato: le copie di Home ed Esami non
      // valgono più.
      svuota("/api/esse3/da-sostenere");
      svuota("/api/esse3/libretto");
      await appelliQ.aggiorna();
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const renderAzione = (a: AppelloConStato) => {
    const quando = `Appello del ${fmt(a.dataInizioApp)}${a.ora ? `, ore ${a.ora}` : ""}`;
    if (a.prenotato) {
      return a.disiscrivibile ? (
        <Popconfirm
          title="Disiscriverti da questo appello?"
          description={quando}
          okText="Disiscriviti"
          okButtonProps={{ danger: true }}
          cancelText="Annulla"
          onConfirm={() => act(a, "disiscrivi")}
        >
          <Button danger loading={busy === a.appId}>
            Disiscriviti
          </Button>
        </Popconfirm>
      ) : (
        <Tooltip title="Iscrizioni chiuse: non è più possibile disiscriversi. Se necessario, gestisci la prenotazione su Esse3.">
          <span>
            <Chip>Disiscrizione chiusa</Chip>
          </span>
        </Tooltip>
      );
    }
    if (a.prenotabile) {
      return (
        <Popconfirm
          title="Confermi la prenotazione a questo appello?"
          description={quando}
          okText="Prenota"
          cancelText="Annulla"
          onConfirm={() => act(a, "prenota")}
        >
          <Button type="primary" loading={busy === a.appId}>
            Prenota
          </Button>
        </Popconfirm>
      );
    }
    return <Chip>{a.iscrizioni === "futura" ? "Non ancora aperto" : "Prenotazioni chiuse"}</Chip>;
  };

  return (
    <div>
      <Link href="/esami">
        <Button type="text" icon={<ArrowLeftOutlined />} style={{ marginBottom: 8, paddingInline: 0 }}>
          Esami
        </Button>
      </Link>
      <div className="u-title-row">
        <Typography.Title level={3}>{nome}</Typography.Title>
        <Aggiornato fonti={[appelliQ]} />
      </div>

      {error &&
        (esse3Url ? (
          <Alert
            type="warning"
            showIcon
            message="Appelli non disponibili via app per questo insegnamento"
            description="Esse3 limita l'accesso agli appelli di questo insegnamento (es. esame mutuato). Gestisci la prenotazione direttamente su Esse3."
            action={
              <Button
                size="small"
                onClick={() => window.open(esse3Url, "_blank", "noopener")}
              >
                Apri su Esse3
              </Button>
            }
          />
        ) : (
          <Alert type="error" showIcon message={error} />
        ))}
      {!error && !appelli && <Spin />}
      {!error && appelli && appelli.length === 0 && (
        <Empty description="Nessun appello disponibile" />
      )}
      {!error &&
        appelli?.map((a) => {
          const data = parseData(a.dataInizioApp);
          return (
            <article key={a.appId} className="u-appello" data-prenotato={a.prenotato}>
              <div className="u-date">
                {data ? (
                  <>
                    <strong>{data.getDate()}</strong>
                    <span>{data.toLocaleDateString("it-IT", { month: "short" })}</span>
                    <small>{data.getFullYear()}</small>
                  </>
                ) : (
                  <span>{fmt(a.dataInizioApp)}</span>
                )}
              </div>
              <div className="u-appello-main">
                <div className="u-appello-when">
                  {data && (
                    <span>
                      {data.toLocaleDateString("it-IT", { weekday: "long" })}
                      {a.ora && ` ore ${a.ora}`}, {traQuanto(data)}
                    </span>
                  )}
                  {a.prenotato && <Chip tone="blue">Prenotato</Chip>}
                </div>
                <div>{a.desApp}</div>
                <div className="u-exam-info">
                  {infoIscrizioni(a)} · {a.numIscritti}{" "}
                  {a.numIscritti === 1 ? "iscritto" : "iscritti"}
                </div>
              </div>
              <div className="u-appello-action">{renderAzione(a)}</div>
            </article>
          );
        })}
    </div>
  );
}
