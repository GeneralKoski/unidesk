"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Dropdown,
  Grid,
  Input,
  Row,
  Segmented,
  Select,
  Slider,
  Space,
  Spin,
  Statistic,
  Timeline,
  Tooltip,
  Typography,
} from "antd";
import type { MenuProps } from "antd";
import {
  AppstoreOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalculatorOutlined,
  CheckOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  HistoryOutlined,
  LineOutlined,
  OrderedListOutlined,
  PlusOutlined,
  PrinterOutlined,
  RightOutlined,
} from "@ant-design/icons";
import type {
  Libretto,
  RigaDaSostenere,
  RigaLibretto,
  TrattoCarriera,
} from "@unidesk/core";
import Aggiornato from "@/lib/Aggiornato";
import { DURATA, useCached } from "@/lib/cache";
import { URL_CARRIERE, urlDaSostenere, urlLibretto } from "@/lib/indirizzi";
import Chip, { StatoChip } from "@/lib/Chip";
import { idEsame, useScaletta } from "@/lib/scaletta";
import ScalettaDrawer from "@/lib/ScalettaDrawer";

const VISTE = [
  { value: "dashboard", label: "Dashboard", icon: <AppstoreOutlined /> },
  { value: "storia", label: "Storia", icon: <HistoryOutlined /> },
  { value: "simulatore", label: "Simulatore", icon: <CalculatorOutlined /> },
] as const;

// Codici CINECA del tipo di corso; per gli altri si mostra solo lo stato.
const TIPO_CORSO: Record<string, string> = {
  L1: "Triennale",
  L2: "Triennale",
  LS: "Magistrale",
  LM: "Magistrale",
};

function carrieraInfo(t: TrattoCarriera): string {
  return [TIPO_CORSO[t.dettaglioTratto?.tipoCorsoCod], t.staStuDes].filter(Boolean).join(" · ");
}

const { useBreakpoint } = Grid;

const VOTI = [...Array.from({ length: 13 }, (_, i) => String(18 + i)), "30L", "Idoneo"];

export default function CarrieraPage() {
  const screens = useBreakpoint();
  const isMobile = !screens.lg;
  const carriereQ = useCached<TrattoCarriera[]>(URL_CARRIERE, DURATA.carriere);
  const carriere = carriereQ.data ?? [];
  // Di default la carriera attiva (staStuCod "A"), altrimenti la prima.
  const [scelta, setMatId] = useState<number | null>(null);
  const matId =
    scelta ?? (carriere.find((t) => t.staStuCod === "A") ?? carriere[0])?.matId ?? null;

  const librettoQ = useCached<Libretto>(
    matId === null ? null : urlLibretto(matId),
    DURATA.esami,
  );
  // Arricchimento prenotazioni: best-effort, non blocca il resto.
  const daSostenereQ = useCached<RigaDaSostenere[]>(
    matId === null ? null : urlDaSostenere(matId),
    DURATA.esami,
  );
  const libretto = librettoQ.data;
  const daSostenere = daSostenereQ.data;
  const librettoLoading = !libretto && librettoQ.loading;
  const dsLoading = !daSostenere && daSostenereQ.loading;
  const loading = !carriereQ.data && carriereQ.loading;
  const error =
    (!carriereQ.data && carriereQ.error?.message) ||
    (!libretto && librettoQ.error?.message) ||
    null;

  const scaletta = useScaletta();
  const [scalettaOpen, setScalettaOpen] = useState(false);

  // Stati per la visualizzazione dello storico
  const [viewMode, setViewMode] = useState<"dashboard" | "storia" | "simulatore">("dashboard");
  const [sortBy, setSortBy] = useState<"dataRicezione" | "dataEsa">("dataRicezione");
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState<number | null>(null);

  // Stati per il simulatore della media e proiezioni
  const [mockExams, setMockExams] = useState<Array<{ id: string; adDes: string; peso: number; voto: number | null; lode: boolean }>>([]);
  const [targetGraduationScore, setTargetGraduationScore] = useState<number>(110);
  const [bonusInCorso, setBonusInCorso] = useState<number>(0);
  const [bonusTesi, setBonusTesi] = useState<number>(0);
  const [newExamName, setNewExamName] = useState<string | null>(null);
  const [newExamGrade, setNewExamGrade] = useState<string | null>(null);

  // Cambiando carriera, storico e simulatore ripartono da zero.
  useEffect(() => {
    setSelectedHistoryIndex(null);
    setViewMode("dashboard");
    setMockExams([]);
    setBonusInCorso(0);
    setBonusTesi(0);
  }, [matId]);

  // Helper per estrarre la data dell'esame in base al criterio
  const getExamDate = (r: RigaLibretto, type: "dataRicezione" | "dataEsa") => {
    if (type === "dataRicezione") {
      // Usa dataVerb, dataIns, dataPubb in quest'ordine di preferenza, con fallback su dataEsa
      const esito = r.esito as any;
      return esito.dataVerb || r.dataIns || esito.dataPubb || esito.dataEsa || "";
    }
    return r.esito.dataEsa || "";
  };

  // Helper per fare il parsing della data
  const parseDateString = (dStr: string | undefined): number => {
    if (!dStr) return 0;
    if (/^\d{2}\/\d{2}\/\d{4}/.test(dStr)) {
      const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(dStr);
      return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0;
    }
    const parsed = Date.parse(dStr);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Cronologia esami superati ordinata
  const sortedHistory = useMemo(() => {
    if (!libretto?.superate) return [];
    return [...libretto.superate].sort((a, b) => {
      const dateA = parseDateString(getExamDate(a, sortBy));
      const dateB = parseDateString(getExamDate(b, sortBy));
      if (dateA !== dateB) return dateA - dateB;
      return a.adDes.localeCompare(b.adDes);
    });
  }, [libretto?.superate, sortBy]);

  // Calcolo delle statistiche storiche cumulative
  const historyStats = useMemo(() => {
    const statsList: Array<{
      exam: RigaLibretto;
      date: string;
      mediaPonderata: number;
      votoPartenza: number;
      cfuAcquisiti: number;
      esamiSuperati: number;
      impattoMedia: number;
    }> = [];

    let totalVotiPesati = 0;
    let totalCFUConVoto = 0;
    let totalCFU = 0;

    for (let i = 0; i < sortedHistory.length; i++) {
      const exam = sortedHistory[i];
      totalCFU += exam.peso;
      
      const haVoto = exam.esito.voto != null;
      if (haVoto) {
        totalVotiPesati += (exam.esito.voto as number) * exam.peso;
        totalCFUConVoto += exam.peso;
      }

      const mediaPonderata = totalCFUConVoto > 0 ? totalVotiPesati / totalCFUConVoto : 0;
      const votoPartenza = (mediaPonderata / 30) * 110;
      const impattoMedia = i > 0 && haVoto && statsList[i - 1].mediaPonderata > 0
        ? mediaPonderata - statsList[i - 1].mediaPonderata
        : 0;

      statsList.push({
        exam,
        date: getExamDate(exam, sortBy)?.slice(0, 10) || "N/D",
        mediaPonderata,
        votoPartenza,
        cfuAcquisiti: totalCFU,
        esamiSuperati: i + 1,
        impattoMedia,
      });
    }

    return statsList;
  }, [sortedHistory, sortBy]);

  // Calcolo delle statistiche simulate (esami reali superati + esami mock)
  const simulatedStats = useMemo(() => {
    const superateReali = libretto?.superate ?? [];
    const tuttiEsami = [
      ...superateReali.map(r => ({ peso: r.peso, voto: r.esito.voto, lode: r.esito.lode })),
      ...mockExams.map(m => ({ peso: m.peso, voto: m.voto, lode: m.lode }))
    ];
    
    const cfuFatti = tuttiEsami.reduce((sum, r) => sum + r.peso, 0);
    const conVoto = tuttiEsami.filter((r) => r.voto != null);
    const sommaPesata = conVoto.reduce(
      (sum, r) => sum + (r.voto as number) * r.peso,
      0,
    );
    const pesoTot = conVoto.reduce((sum, r) => sum + r.peso, 0);
    const mediaPonderata = pesoTot ? sommaPesata / pesoTot : 0;
    const votoPartenza = (mediaPonderata / 30) * 110;
    
    return {
      cfuFatti,
      mediaPonderata,
      votoPartenza,
      esamiSuperati: tuttiEsami.length,
    };
  }, [libretto?.superate, mockExams]);

  // Proiezioni di laurea
  const targetProjections = useMemo(() => {
    if (!libretto?.stats) return null;
    
    // Nella media contano solo i CFU con un voto: fuori idoneità, tirocinio e
    // prova finale. Gli esami simulati valgono come già dati.
    const effectiveRealCfu =
      libretto.superate.reduce((sum, r) => sum + (r.esito.voto != null ? r.peso : 0), 0) +
      mockExams.reduce((sum, m) => sum + (m.voto != null ? m.peso : 0), 0);
    const effectiveRemainingCfu = libretto.daFare
      .filter((r) => scaletta.isEsame(r) && !mockExams.some((m) => m.adDes === r.adDes))
      .reduce((sum, r) => sum + r.peso, 0);
    const effectiveRealMedia = simulatedStats.mediaPonderata;

    // Punti bonus della commissione: si sommano al voto di partenza
    const bonusPoints = bonusInCorso + bonusTesi;
    const bonusLabel = bonusPoints > 0 ? ` (con ${bonusPoints} punti bonus)` : "";
    
    if (effectiveRemainingCfu <= 0) {
      const votoFinale = (effectiveRealMedia / 30) * 110 + bonusPoints;
      return { achievable: votoFinale >= targetGraduationScore, message: `Hai simulato il completamento di tutti gli esami rimanenti. Voto di laurea proiettato: ${votoFinale.toFixed(2)}${bonusLabel}.` };
    }
    
    // Il target da raggiungere con la media è al netto dei punti bonus
    const targetAvg = ((targetGraduationScore - bonusPoints) * 30) / 110;
    const totalCfu = effectiveRealCfu + effectiveRemainingCfu;
    
    // Formula per la media necessaria
    const neededAvg = ((targetAvg * totalCfu) - (effectiveRealMedia * effectiveRealCfu)) / effectiveRemainingCfu;
    
    if (neededAvg <= 18) {
      return { 
        achievable: true, 
        neededAvg, 
        message: `Obiettivo garantito${bonusLabel}! Ti basta mantenere una media ponderata di 18.00 (o idoneità) nei restanti ${effectiveRemainingCfu} CFU di esami.`
      };
    }
    if (neededAvg > 30) {
      return { 
        achievable: false, 
        neededAvg, 
        message: `Obiettivo non raggiungibile matematicamente${bonusLabel}. Richiederebbe una media ponderata di ${neededAvg.toFixed(2)} nei restanti ${effectiveRemainingCfu} CFU di esami.`
      };
    }
    return {
      achievable: true,
      neededAvg,
      message: `Raggiungibile${bonusLabel} mantenendo una media ponderata di ${neededAvg.toFixed(2)} nei restanti ${effectiveRemainingCfu} CFU di esami.`
    };
  }, [libretto, scaletta, targetGraduationScore, bonusInCorso, bonusTesi, mockExams, simulatedStats]);

  // Distribuzione dei voti reali
  const gradeDistribution = useMemo(() => {
    if (!libretto?.superate) return { data: [], maxCount: 0 };
    
    const distribution: Record<string, number> = {};
    for (let g = 18; g <= 30; g++) {
      distribution[String(g)] = 0;
    }
    distribution["30L"] = 0;
    
    let maxCount = 0;
    libretto.superate.forEach(r => {
      if (r.esito.voto != null) {
        let key = String(r.esito.voto);
        if (r.esito.voto === 30 && r.esito.lode) {
          key = "30L";
        }
        distribution[key] = (distribution[key] || 0) + 1;
        if (distribution[key] > maxCount) {
          maxCount = distribution[key];
        }
      }
    });
    
    return {
      data: Object.entries(distribution).map(([grade, count]) => ({ grade, count })),
      maxCount
    };
  }, [libretto?.superate]);

  if (loading)
    return <Spin size="large" style={{ display: "block", marginTop: 80 }} />;

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Impossibile leggere Esse3"
        description={`${error}. Prova a ricaricare la pagina o a rifare il login.`}
      />
    );
  }

  const s = libretto?.stats;
  // Tirocinio e prova finale danno CFU ma non sono esami: fuori dal conteggio.
  const superate = libretto?.superate ?? [];
  const nonEsamiSuperati = superate.filter((r) => !scaletta.isEsame(r)).length;
  const totEsami = [...superate, ...(libretto?.daFare ?? [])].filter(scaletta.isEsame).length;

  const handleAddMockExam = () => {
    const esame = availableDaSostenere.find((d) => d.adDes === newExamName);
    if (!esame || !newExamGrade) return;
    setMockExams([
      ...mockExams,
      {
        id: esame.adDes,
        adDes: esame.adDes,
        peso: esame.peso,
        voto: newExamGrade === "Idoneo" ? null : parseInt(newExamGrade, 10),
        lode: newExamGrade === "30L",
      },
    ]);
    setNewExamName(null);
    setNewExamGrade(null);
  };

  const handleRemoveMockExam = (id: string) => {
    setMockExams(mockExams.filter(exam => exam.id !== id));
  };



  // Statistiche correnti, storiche o simulate
  const isHistoryActive = viewMode === "storia" && selectedHistoryIndex !== null;
  const isSimulatoreActive = viewMode === "simulatore";
  const currentStats = isHistoryActive && historyStats[selectedHistoryIndex ?? 0]
    ? {
        mediaPonderata: historyStats[selectedHistoryIndex ?? 0].mediaPonderata,
        votoPartenza: historyStats[selectedHistoryIndex ?? 0].votoPartenza,
        cfuFatti: historyStats[selectedHistoryIndex ?? 0].cfuAcquisiti,
        esamiSuperati: historyStats
          .slice(0, (selectedHistoryIndex ?? 0) + 1)
          .filter((h) => scaletta.isEsame(h.exam)).length,
      }
    : isSimulatoreActive
    ? {
        mediaPonderata: simulatedStats.mediaPonderata,
        votoPartenza: simulatedStats.votoPartenza,
        cfuFatti: simulatedStats.cfuFatti,
        esamiSuperati: simulatedStats.esamiSuperati - nonEsamiSuperati,
      }
    : {
        mediaPonderata: s?.mediaPonderata ?? 0,
        votoPartenza: s?.mediaPonderata ? (s.mediaPonderata / 30) * 110 : 0,
        cfuFatti: s?.cfuFatti ?? 0,
        esamiSuperati: (s?.esamiSuperati ?? 0) - nonEsamiSuperati,
      };

  const deltaMedia = simulatedStats.mediaPonderata - (s?.mediaPonderata ?? 0);

  const dsRows: RigaDaSostenere[] =
    daSostenere ??
    ((libretto?.daFare ?? []).map((r) => ({
      ...r,
      prenotazione: {
        stato: "nessuno",
        prenotabili: 0,
        dataPrenotazione: null,
        dataAppello: null,
        oraAppello: null,
      },
    })) as RigaDaSostenere[]);

  const esamiRows = scaletta.ordina(dsRows.filter(scaletta.isEsame));
  const altreRows = dsRows.filter((r) => !scaletta.isEsame(r));
  const conNumeri = scaletta.haOrdine(esamiRows);

  const availableDaSostenere = esamiRows.filter(
    (ds) => !mockExams.some((me) => me.adDes === ds.adDes)
  );

  const esameHref = (r: RigaDaSostenere) => {
    const k = r.chiaveADContestualizzata;
    const q = new URLSearchParams({
      matId: String(matId),
      cdsId: String(k.cdsId),
      adsceId: String(r.adsceId),
      stuId: String(r.stuId),
      n: r.adDes,
    });
    return `/esami/${k.adId}?${q.toString()}`;
  };

  const votoTone = (voto: number | null) =>
    voto == null ? "purple" : voto >= 28 ? "green" : voto >= 24 ? "blue" : "orange";

  const votoBox = (voto: number | null, lode?: boolean) => (
    <div className="u-voto" data-tone={votoTone(voto)}>
      {voto != null ? (
        `${voto}${lode ? "L" : ""}`
      ) : (
        <span title="Idoneo" aria-label="Idoneo">
          <CheckOutlined />
        </span>
      )}
    </div>
  );

  const infoEsame = (r: RigaLibretto, data?: string) =>
    [`${r.peso} CFU`, /opzion/i.test(r.tipoInsDes) && "A scelta", data?.slice(0, 10)]
      .filter(Boolean)
      .join(" · ");

  // Render grafico SVG dell'andamento della media
  const renderSVGChart = () => {
    if (historyStats.length < 2) {
      return (
        <div style={{ padding: 24, textAlign: "center", color: "rgba(0, 0, 0, 0.45)" }}>
          Dati insufficienti per generare il grafico dell'andamento della media.
        </div>
      );
    }

    const paddingX = 45;
    const paddingY = 40; // Spazio per le date sull'asse X
    const chartHeight = 220;
    const chartWidth = isMobile ? 340 : 500;

    const maxVal = 30;
    const minVal = 18;

    const points = historyStats.map((item, idx) => {
      const x = paddingX + (idx / (historyStats.length - 1)) * (chartWidth - paddingX - 20);
      const y = chartHeight - paddingY - ((item.mediaPonderata - minVal) / (maxVal - minVal)) * (chartHeight - paddingY - 15);
      return { x, y, val: item.mediaPonderata, name: item.exam.adDes, idx };
    });

    const selectedIdx = selectedHistoryIndex !== null ? selectedHistoryIndex : points.length - 1;

    // Linea attiva (fino all'esame selezionato)
    let activePathD = "";
    if (points.length > 0) {
      activePathD = `M ${points[0].x} ${points[0].y} `;
      for (let i = 1; i <= selectedIdx; i++) {
        activePathD += `L ${points[i].x} ${points[i].y} `;
      }
    }

    // Linea inattiva/futura (dopo l'esame selezionato)
    let inactivePathD = "";
    if (selectedHistoryIndex !== null && selectedHistoryIndex < points.length - 1) {
      inactivePathD = `M ${points[selectedHistoryIndex].x} ${points[selectedHistoryIndex].y} `;
      for (let i = selectedHistoryIndex + 1; i < points.length; i++) {
        inactivePathD += `L ${points[i].x} ${points[i].y} `;
      }
    }

    // Area attiva sfumata sotto la linea
    const activeAreaD = activePathD 
      ? `${activePathD} L ${points[selectedIdx].x} ${chartHeight - paddingY} L ${points[0].x} ${chartHeight - paddingY} Z`
      : "";

    // Calcolo degli indici per visualizzare le date sull'asse X (inizio, metà, fine)
    const labelIndices: number[] = [];
    if (points.length >= 1) labelIndices.push(0);
    if (points.length >= 3) {
      const mid = Math.floor(points.length / 2);
      if (mid !== 0 && mid !== points.length - 1) {
        labelIndices.push(mid);
      }
    }
    if (points.length >= 2) labelIndices.push(points.length - 1);

    return (
      <div style={{ position: 'relative', width: '100%' }}>
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} style={{ width: "100%", height: "auto", display: "block" }}>
          <defs>
            <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#005eb8" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#005eb8" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#005eb8" />
              <stop offset="100%" stopColor="#52c41a" />
            </linearGradient>
          </defs>

          {/* Griglia orizzontale e Label Y */}
          {[18, 20, 22, 24, 26, 28, 30].map((val) => {
            const y = chartHeight - paddingY - ((val - minVal) / (maxVal - minVal)) * (chartHeight - paddingY - 15);
            return (
              <g key={val}>
                <line 
                  x1={paddingX} 
                  y1={y} 
                  x2={chartWidth - 20} 
                  y2={y} 
                  stroke="#f0f0f0" 
                  strokeDasharray="4 4" 
                />
                <text 
                  x={paddingX - 8} 
                  y={y + 4} 
                  textAnchor="end" 
                  fontSize="10" 
                  fill="rgba(0,0,0,0.45)"
                  fontFamily="sans-serif"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Area sfumata sotto la linea attiva */}
          {activeAreaD && <path d={activeAreaD} fill="url(#chartGrad)" />}

          {/* Linea attiva (passata) */}
          {activePathD && (
            <path 
              d={activePathD} 
              fill="none" 
              stroke="url(#lineGrad)" 
              strokeWidth="2.5" 
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Linea inattiva (futura) */}
          {inactivePathD && (
            <path 
              d={inactivePathD} 
              fill="none" 
              stroke="#bfbfbf" 
              strokeWidth="1.5" 
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Date sull'asse X */}
          {labelIndices.map((idx) => {
            const pt = points[idx];
            const dateStr = historyStats[idx].date;
            return (
              <g key={`lbl-x-${idx}`}>
                <line 
                  x1={pt.x} 
                  y1={chartHeight - paddingY} 
                  x2={pt.x} 
                  y2={chartHeight - paddingY + 4} 
                  stroke="#bfbfbf" 
                  strokeWidth="1" 
                />
                <text
                  x={pt.x}
                  y={chartHeight - paddingY + 16}
                  textAnchor={idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle"}
                  fontSize="9"
                  fill="rgba(0,0,0,0.45)"
                  fontFamily="sans-serif"
                >
                  {dateStr}
                </text>
              </g>
            );
          })}

          {/* Punti interattivi */}
          {points.map((pt) => {
            const isSelected = selectedHistoryIndex === pt.idx;
            const isPast = selectedHistoryIndex === null || pt.idx <= selectedIdx;
            
            return (
              <g key={pt.idx} style={{ cursor: "pointer" }} onClick={() => setSelectedHistoryIndex(pt.idx)}>
                <Tooltip title={`${pt.name}: ${pt.val.toFixed(2)} (${historyStats[pt.idx].date})`}>
                  <circle 
                    cx={pt.x} 
                    cy={pt.y} 
                    r={isSelected ? 6 : 4} 
                    fill={isSelected ? "#fff" : isPast ? "#005eb8" : "#f0f0f0"} 
                    stroke={isSelected ? "#005eb8" : isPast ? "#fff" : "#bfbfbf"}
                    strokeWidth={isSelected ? 3 : 1.5}
                    style={{ transition: "all 0.2s" }}
                  />
                  {/* Cerchio invisibile più grande per facilitare il click */}
                  <circle 
                    cx={pt.x} 
                    cy={pt.y} 
                    r={12} 
                    fill="transparent" 
                  />
                </Tooltip>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  // Render grafico SVG dell'istogramma di distribuzione voti
  const renderSVGHistogram = () => {
    const { data, maxCount } = gradeDistribution;
    if (data.length === 0 || maxCount === 0) {
      return (
        <div style={{ padding: 24, textAlign: "center", color: "rgba(0, 0, 0, 0.45)" }}>
          Nessun esame superato con voto per calcolare la distribuzione.
        </div>
      );
    }
    
    const paddingX = 30;
    const paddingY = 20;
    const chartHeight = 150;
    const chartWidth = isMobile ? 340 : 500;
    
    const barWidth = (chartWidth - paddingX - 10) / data.length;
    
    return (
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} style={{ display: "block", width: "100%", maxWidth: 720, height: "auto", marginInline: "auto" }}>
        {/* Griglia orizzontale e assi */}
        <line x1={paddingX} y1={chartHeight - paddingY} x2={chartWidth - 10} y2={chartHeight - paddingY} stroke="#bfbfbf" strokeWidth="1" />
        
        {/* Barre */}
        {data.map((item, idx) => {
          const barHeight = maxCount > 0 ? (item.count / maxCount) * (chartHeight - paddingY - 15) : 0;
          const x = paddingX + idx * barWidth + 2;
          const y = chartHeight - paddingY - barHeight;
          const w = barWidth - 4;
          
          return (
            <g key={item.grade}>
              <Tooltip title={`${item.count} ${item.count === 1 ? "esame" : "esami"} con ${item.grade}`}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={barHeight}
                  fill={parseInt(item.grade, 10) >= 28 ? "#3fa866" : parseInt(item.grade, 10) >= 24 ? "#005eb8" : "#e07b45"}
                  rx="2"
                  style={{ transition: "all 0.3s" }}
                />
              </Tooltip>
              {item.count > 0 && (
                <text
                  x={x + w / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize="9"
                  fill="rgba(0,0,0,0.65)"
                  fontFamily="sans-serif"
                >
                  {item.count}
                </text>
              )}
              <text
                x={x + w / 2}
                y={chartHeight - paddingY + 12}
                textAnchor="middle"
                fontSize="9"
                fill="rgba(0,0,0,0.45)"
                fontFamily="sans-serif"
              >
                {item.grade}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const rigaDaSostenere = (r: RigaDaSostenere, numero?: number) => (
    <Link key={idEsame(r)} href={esameHref(r)} className="u-exam">
      {numero !== undefined && <span className="u-ordine">{numero}</span>}
      <div className="u-exam-main">
        <div className="u-exam-name">{r.adDes}</div>
        <div className="u-exam-info">{infoEsame(r)}</div>
      </div>
      <div className="u-exam-side">
        {!scaletta.isEsame(r) && <Chip tone="purple">Non esame</Chip>}
        {(scaletta.isEsame(r) || r.prenotazione.stato !== "nessuno") && <StatoChip riga={r} />}
        {r.prenotazione?.dataAppello && (
          <span className="u-exam-info">
            {r.prenotazione.dataAppello.slice(0, 10)}
            {r.prenotazione.oraAppello && ` · ${r.prenotazione.oraAppello}`}
          </span>
        )}
      </div>
      <RightOutlined className="u-exam-arrow" />
    </Link>
  );

  return (
    <div>
      <div className="u-home-head no-print">
        <div className="u-careers" role="group" aria-label="Corso di laurea">
          {carriere.map((c) => (
            <button
              key={c.matId}
              type="button"
              className="u-career"
              aria-pressed={c.matId === matId}
              onClick={() => setMatId(c.matId)}
            >
              <span className="u-career-name">{c.cdsDes}</span>
              <span className="u-career-info">
                <i data-attiva={c.staStuCod === "A"} />
                {carrieraInfo(c)}
              </span>
            </button>
          ))}
        </div>
        <div className="u-tabs" role="group" aria-label="Vista">
          {VISTE.map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={viewMode === v.value}
              onClick={() => {
                setViewMode(v.value);
                if (v.value === "dashboard") setSelectedHistoryIndex(null);
              }}
            >
              {v.icon}
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {isHistoryActive && historyStats[selectedHistoryIndex ?? 0] && (
        <Alert
          type="info"
          showIcon
          icon={<HistoryOutlined />}
          message={
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span>
                Visualizzazione dello storico dopo l'esame <strong>{historyStats[selectedHistoryIndex ?? 0].exam.adDes}</strong> del {historyStats[selectedHistoryIndex ?? 0].date}.
              </span>
              <Button size="small" type="primary" onClick={() => setSelectedHistoryIndex(null)}>
                Ripristina stato attuale
              </Button>
            </div>
          }
          style={{ marginBottom: 24 }}
          className="no-print"
        />
      )}

      <section className="u-hero">
        <div>
          <div className="u-hero-label">
            Media ponderata
            {isSimulatoreActive && (
              <Chip>
                {mockExams.length > 0 && s?.mediaPonderata
                  ? `${deltaMedia >= 0 ? "+" : ""}${deltaMedia.toFixed(2)}`
                  : "Simulata"}
              </Chip>
            )}
            {isHistoryActive && <Chip>Storico</Chip>}
          </div>
          <div className="u-hero-main">{currentStats.mediaPonderata.toFixed(2)}</div>
        </div>
        <div className="u-hero-side">
          <div className="u-hero-label">Voto di partenza</div>
          <div className="u-hero-value">{currentStats.votoPartenza.toFixed(2)}</div>
        </div>
        <div className="u-hero-progress">
          <div className="u-hero-track">
            <div
              style={{
                width: `${totEsami ? Math.min(100, (currentStats.esamiSuperati / totEsami) * 100) : 0}%`,
              }}
            />
          </div>
          <div className="u-hero-counts">
            <span>
              {currentStats.esamiSuperati} di {totEsami} esami superati
            </span>
            <span>{currentStats.cfuFatti} CFU</span>
          </div>
        </div>
      </section>

      <div className="u-home-refresh no-print">
        <Aggiornato fonti={[librettoQ, daSostenereQ]} />
      </div>

      {viewMode === "simulatore" ? (
        <div className="u-sim">
          <Card
            title="Esami simulati"
            extra={
              mockExams.length > 0 && (
                <Button type="link" size="small" onClick={() => setMockExams([])}>
                  Svuota
                </Button>
              )
            }
          >
            <Select
              style={{ width: "100%" }}
              size="large"
              placeholder="Scegli un esame da sostenere"
              value={newExamName}
              onChange={setNewExamName}
              notFoundContent="Nessun altro esame da simulare"
              options={availableDaSostenere.map((d) => ({
                value: d.adDes,
                label: `${conNumeri ? `${esamiRows.indexOf(d) + 1}. ` : ""}${d.adDes} (${d.peso} CFU)`,
              }))}
            />
            <div className="u-field-label">Voto</div>
            <div className="u-grades">
              {VOTI.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={newExamGrade === v}
                  onClick={() => setNewExamGrade(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <Button
              type="primary"
              size="large"
              block
              icon={<PlusOutlined />}
              onClick={handleAddMockExam}
              disabled={!newExamName || !newExamGrade}
            >
              Aggiungi alla simulazione
            </Button>

            {mockExams.length > 0 && (
              <div style={{ marginTop: 16 }}>
                {mockExams.map((m) => (
                  <div key={m.id} className="u-exam">
                    <div className="u-exam-main">
                      <div className="u-exam-name">{m.adDes}</div>
                      <div className="u-exam-info">{m.peso} CFU</div>
                    </div>
                    {votoBox(m.voto, m.lode)}
                    <Button
                      type="text"
                      aria-label={`Rimuovi ${m.adDes}`}
                      icon={<DeleteOutlined />}
                      onClick={() => handleRemoveMockExam(m.id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Obiettivo di laurea">
            <div className="u-target">
              <span>Voto desiderato</span>
              <strong>{targetGraduationScore}</strong>
            </div>
            <Slider
              min={66}
              max={110}
              value={targetGraduationScore}
              onChange={setTargetGraduationScore}
              ariaLabelForHandle="Voto di laurea desiderato"
            />
            <div className="u-field-label">Punti per laurea in corso</div>
            <Segmented
              block
              value={bonusInCorso}
              onChange={setBonusInCorso}
              options={[0, 1, 2, 3].map((v) => ({ value: v, label: String(v) }))}
            />
            <div className="u-field-label">Punti per la tesi</div>
            <Segmented
              block
              value={bonusTesi}
              onChange={setBonusTesi}
              options={[0, 1, 2, 3, 4, 5, 6, 7].map((v) => ({ value: v, label: String(v) }))}
            />
            {targetProjections && (
              <div className="u-result" data-ok={targetProjections.achievable}>
                {targetProjections.neededAvg != null &&
                  targetProjections.neededAvg > 18 &&
                  targetProjections.neededAvg <= 30 && (
                    <div className="u-result-value">
                      {targetProjections.neededAvg.toFixed(2)}
                      <span>media necessaria</span>
                    </div>
                  )}
                {targetProjections.message}
              </div>
            )}
          </Card>

          <Card title="Distribuzione dei voti superati" className="u-sim-wide">
            {renderSVGHistogram()}
          </Card>
        </div>
      ) : viewMode === "storia" ? (
        <Row gutter={[24, 24]}>
          <Col xs={{ span: 24, order: 2 }} lg={{ span: 10, order: 1 }}>
            <Card 
              title="Linea Temporale Esami" 
            >
              {historyStats.length === 0 ? (
                <div style={{ textAlign: "center", color: "rgba(0, 0, 0, 0.45)", padding: 24 }}>
                  Nessun esame superato registrato.
                </div>
              ) : (
                <div style={{ maxHeight: isMobile ? undefined : "65vh", overflowY: "auto", paddingRight: 8, paddingLeft: 8, paddingTop: 8 }}>
                  <Timeline
                    mode="left"
                    items={historyStats
                      .map((item, idx) => ({ ...item, originalIdx: idx }))
                      .reverse()
                      .map((item) => {
                        const idx = item.originalIdx;
                        const isSelected = selectedHistoryIndex === idx;
                      const voto = item.exam.esito.voto;
                      const lode = item.exam.esito.lode;
                      
                      let color = "#d9d9d9";
                      if (voto !== null) {
                        if (voto >= 28) color = "#52c41a";
                        else if (voto >= 24) color = "#005eb8";
                        else color = "#fa8c16";
                      } else {
                        color = "#722ed1";
                      }

                      const dotStyle: React.CSSProperties = isSelected
                        ? {
                            background: color,
                            border: `3px solid ${color}`,
                            boxShadow: `0 0 0 4px ${color}40`,
                            width: 14,
                            height: 14,
                            marginLeft: -1,
                            transform: "scale(1.2)",
                            cursor: "pointer",
                            transition: "all 0.2s"
                          }
                        : {
                            background: "#fff",
                            border: `3px solid ${color}`,
                            width: 10,
                            height: 10,
                            cursor: "pointer",
                            transition: "all 0.2s"
                          };

                      const labelContent = (
                        <div 
                          onClick={() => setSelectedHistoryIndex(idx)}
                          style={{ 
                            cursor: "pointer", 
                            padding: "8px 12px", 
                            borderRadius: 8, 
                            background: isSelected ? "#f0f5ff" : "transparent",
                            border: isSelected ? "1px solid #adc6ff" : "1px solid transparent",
                            transition: "all 0.2s",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                            <Typography.Text strong style={{ color: isSelected ? "#1d39c4" : "inherit" }}>
                              {item.exam.adDes}
                            </Typography.Text>
                            <Chip tone={voto != null ? (voto >= 28 ? "green" : voto >= 24 ? "blue" : "orange") : "purple"}>
                              {voto != null ? `${voto}${lode ? "L" : ""}` : "Idoneo"}
                            </Chip>
                          </div>
                          <div style={{ display: "flex", gap: 12, marginTop: 4, fontSize: 12, color: "rgba(0, 0, 0, 0.45)" }}>
                            <span>{item.exam.peso} CFU</span>
                            <span>•</span>
                            <span>{item.date}</span>
                          </div>
                        </div>
                      );

                      return {
                        dot: <div style={dotStyle} onClick={() => setSelectedHistoryIndex(idx)} />,
                        children: labelContent,
                      };
                    })}
                  />
                </div>
              )}
            </Card>
          </Col>
          
          <Col xs={{ span: 24, order: 1 }} lg={{ span: 14, order: 2 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24}>
                <Card title="Andamento Media Ponderata">
                  {renderSVGChart()}
                </Card>
              </Col>
              
              <Col xs={24}>
                <Card title="Dettaglio Impatto Storico">
                  {selectedHistoryIndex !== null && historyStats[selectedHistoryIndex] ? (
                    (() => {
                      const item = historyStats[selectedHistoryIndex];
                      const impact = item.impattoMedia;
                      const hasImpact = item.exam.esito.voto != null && selectedHistoryIndex > 0;
                      
                      return (
                        <div>
                          <Typography.Title level={4} style={{ marginTop: 0 }}>
                            {item.exam.adDes}
                          </Typography.Title>
                          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                            <Col xs={12} sm={6}>
                              <Statistic title="Voto" value={item.exam.esito.voto != null ? `${item.exam.esito.voto}${item.exam.esito.lode ? "L" : ""}` : "Idoneo"} />
                            </Col>
                            <Col xs={12} sm={6}>
                              <Statistic title="CFU" value={item.exam.peso} />
                            </Col>
                            <Col xs={12} sm={6}>
                              <Statistic 
                                title="Nuova Media" 
                                value={item.mediaPonderata} 
                                precision={2} 
                              />
                            </Col>
                            <Col xs={12} sm={6}>
                              {hasImpact ? (
                                <Statistic 
                                  title="Impatto sulla Media" 
                                  value={impact} 
                                  precision={2}
                                  valueStyle={{ color: impact > 0 ? '#3f8600' : impact < 0 ? '#cf1322' : 'inherit' }}
                                  prefix={impact > 0 ? <ArrowUpOutlined /> : impact < 0 ? <ArrowDownOutlined /> : <LineOutlined />}
                                />
                              ) : (
                                <Statistic title="Impatto sulla Media" value="N/D" />
                              )}
                            </Col>
                          </Row>
                          <Divider style={{ margin: "16px 0" }} />
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <Typography.Text type="secondary">
                              Registrato il: {item.date}
                            </Typography.Text>
                            <Button type="link" size="small" onClick={() => setSelectedHistoryIndex(null)}>
                              Torna a stato attuale
                            </Button>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div style={{ textAlign: "center", color: "rgba(0, 0, 0, 0.45)", padding: 24 }}>
                      Seleziona un esame nella timeline o nel grafico per visualizzare l'impatto dettagliato sulla tua carriera.
                    </div>
                  )}
                </Card>
              </Col>
            </Row>
          </Col>
        </Row>
      ) : (
        <div className="u-home-lists">
          <Card
            title="Da sostenere"
            extra={
              <Space size={8}>
                {dsRows.length > 0 && (
                  <Button
                    size="small"
                    className="no-print"
                    icon={<OrderedListOutlined />}
                    onClick={() => setScalettaOpen(true)}
                  >
                    Scaletta
                  </Button>
                )}
                <Chip>{esamiRows.length}</Chip>
              </Space>
            }
          >
            <Spin spinning={librettoLoading || dsLoading}>
              {esamiRows.length === 0 && <Empty description="Nessun esame da sostenere" />}
              {esamiRows.map((r, i) => rigaDaSostenere(r, conNumeri ? i + 1 : undefined))}
              {altreRows.length > 0 && (
                <>
                  <div className="u-list-label">
                    Altre attività <Chip>{altreRows.length}</Chip>
                  </div>
                  {altreRows.map((r) => rigaDaSostenere(r))}
                </>
              )}
            </Spin>
          </Card>

          <Card title="Esami superati" extra={<Chip>{libretto?.superate.length ?? 0}</Chip>}>
            <Spin spinning={librettoLoading}>
              {libretto?.superate.length === 0 && (
                <Empty description="Nessun esame superato" />
              )}
              {libretto?.superate.map((r) => (
                <div key={r.chiaveADContestualizzata.adId} className="u-exam">
                  <div className="u-exam-main">
                    <div className="u-exam-name">{r.adDes}</div>
                    <div className="u-exam-info">{infoEsame(r, r.esito.dataEsa)}</div>
                  </div>
                  {votoBox(r.esito.voto, r.esito.lode)}
                </div>
              ))}
            </Spin>
          </Card>
        </div>
      )}

      <ScalettaDrawer
        open={scalettaOpen}
        onClose={() => setScalettaOpen(false)}
        isMobile={isMobile}
        esami={esamiRows}
        altre={altreRows}
        scaletta={scaletta}
      />
    </div>
  );
}
