"use client";

import { useRouter } from "next/navigation";
import { Alert, Empty, Spin, Typography } from "antd";
import { BookOutlined } from "@ant-design/icons";
import type { Course } from "@unidesk/core";
import Aggiornato from "@/lib/Aggiornato";
import { DURATA, useCached } from "@/lib/cache";
import RowCard from "@/lib/RowCard";
import SortableGrid from "@/lib/SortableGrid";

interface Risposta {
  courses: Course[];
  failed: string[];
}

export default function CorsiPage() {
  const router = useRouter();
  const corsiQ = useCached<Risposta>(
    "/api/elly/courses?withStatus=1",
    DURATA.corsi,
    (r) => r.failed.length > 0,
  );
  const courses = corsiQ.data?.courses ?? [];
  const failed = corsiQ.data?.failed ?? [];
  const error = corsiQ.data ? null : (corsiQ.error?.message ?? null);
  const loading = !corsiQ.data && !error;

  if (loading)
    return <Spin size="large" style={{ display: "block", marginTop: 80 }} />;

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Impossibile leggere Elly"
        description={`${error} Elly a volte è instabile: prova a ricaricare la pagina.`}
      />
    );
  }

  if (courses.length === 0) return <Empty description="Nessun corso" />;

  return (
    <div>
      <div className="u-title-row">
        <Typography.Title level={3}>Corsi su Elly</Typography.Title>
        <Aggiornato fonti={[corsiQ]} />
      </div>
      {failed.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Elenco incompleto"
          description={`Non ho potuto leggere ${failed.join(", ")}. I corsi di quegli anni non sono in elenco.`}
        />
      )}
      <SortableGrid
        items={courses}
        getId={(c) => `${c.base}:${c.id}`}
        storageKey="unidesk:order:corsi"
        renderItem={(c) => {
          const title = c.fullname ?? c.shortname;
          const description = c.year
            ? `${c.shortname} · ${c.year}/${String(c.year + 1).slice(2)}`
            : c.shortname;
          return (
            <RowCard
              icon={<BookOutlined />}
              title={title}
              meta={<Typography.Text type="secondary">{description}</Typography.Text>}
              onClick={() =>
                router.push(
                  `/corsi/${c.id}?n=${encodeURIComponent(title)}&base=${encodeURIComponent(c.base)}`,
                )
              }
            />
          );
        }}
      />
    </div>
  );
}
