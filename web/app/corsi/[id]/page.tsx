"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Alert, Button, Card, Empty, Spin, Typography } from "antd";
import {
  ArrowLeftOutlined,
  DownOutlined,
  ExportOutlined,
  RightOutlined,
} from "@ant-design/icons";
import type { Module, Section } from "@unidesk/core";
import { getJSON } from "@/lib/api";
import Chip from "@/lib/Chip";
import { MaterialeRiga, tipoAttivita, tipoFile } from "@/lib/Materiale";

// Ogni chiamata porta con se' l'istanza Elly del corso: gli id e gli URL dei
// moduli sono per-istanza, e senza "base" si finirebbe a chiedere all'anno
// corrente contenuti che stanno su quello precedente.
const fileHref = (url: string, base: string, modname?: string) =>
  `/api/elly/file?url=${encodeURIComponent(url)}&base=${encodeURIComponent(base)}` +
  (modname ? `&modname=${encodeURIComponent(modname)}` : "");

// Nella PWA installata su Android una nuova finestra non ha una pagina
// precedente e "indietro" chiude l'app: lì si resta nella stessa finestra. Su
// iOS invece la nuova finestra ha il suo pulsante per tornare.
function linkProps() {
  const stessaFinestra =
    /Android/i.test(navigator.userAgent) &&
    window.matchMedia("(display-mode: standalone)").matches;
  return stessaFinestra ? {} : { target: "_blank", rel: "noreferrer" };
}

function FolderItem({ m, base }: { m: Module; base: string }) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<{ name: string; url: string }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    setOpen((o) => !o);
    if (files || !m.url) return;
    setLoading(true);
    setError(null);
    try {
      setFiles(
        await getJSON(
          `/api/elly/folder?url=${encodeURIComponent(m.url)}&base=${encodeURIComponent(base)}`,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="u-folder">
      <button type="button" className="u-exam" aria-expanded={open} onClick={toggle}>
        <MaterialeRiga
          nome={m.name}
          tipo={tipoAttivita("folder")}
          azione={open ? <DownOutlined /> : <RightOutlined />}
        />
      </button>
      {open && (
        <div className="u-folder-files">
          {loading && <Spin size="small" style={{ margin: 12 }} />}
          {error && <Alert type="error" showIcon message={error} />}
          {files?.length === 0 && <div className="u-exam-info">Cartella vuota</div>}
          {files?.map((f) => (
            <a
              key={f.url}
              className="u-exam"
              href={fileHref(f.url, base)}
              {...linkProps()}
            >
              <MaterialeRiga nome={f.name} tipo={tipoFile(f.name)} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function ModuleItem({ m, base }: { m: Module; base: string }) {
  if (m.modname === "folder") return <FolderItem m={m} base={base} />;
  if (!m.url) return <div className="u-file-text">{m.name}</div>;
  const isFile = m.modname === "resource";
  return (
    <a
      className="u-exam"
      href={fileHref(m.url, base, m.modname)}
      {...linkProps()}
    >
      <MaterialeRiga
        nome={m.name}
        tipo={isFile ? tipoFile(m.filename ?? m.name, m.mimetype) : tipoAttivita(m.modname)}
        azione={!isFile && <ExportOutlined />}
      />
    </a>
  );
}

export default function CorsoDettaglioPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const nome = params.get("n") ?? "Corso";
  const base = params.get("base") ?? "";
  const [sections, setSections] = useState<Section[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = base ? `&base=${encodeURIComponent(base)}` : "";
    getJSON<Section[]>(`/api/elly/contents?courseid=${id}${q}`)
      .then(setSections)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [id, base]);

  return (
    <div>
      <Link href="/corsi">
        <Button type="text" icon={<ArrowLeftOutlined />} style={{ marginBottom: 8, paddingInline: 0 }}>
          Corsi
        </Button>
      </Link>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        {nome}
      </Typography.Title>

      {error && <Alert type="error" showIcon message={error} />}
      {!error && !sections && <Spin />}
      {!error && sections && sections.length === 0 && (
        <Empty description="Nessun contenuto" />
      )}
      {!error &&
        sections?.map((s) => (
          <Card
            key={s.id}
            title={s.name || `Sezione ${s.section}`}
            extra={<Chip>{s.modules.length}</Chip>}
            style={{ marginBottom: 16 }}
          >
            {s.modules.map((m) => (
              <ModuleItem key={m.id} m={m} base={base} />
            ))}
          </Card>
        ))}
    </div>
  );
}
