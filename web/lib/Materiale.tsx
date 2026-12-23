import { ReactNode } from "react";
import {
  CheckSquareOutlined,
  CodeOutlined,
  CommentOutlined,
  FileExcelOutlined,
  FileImageOutlined,
  FileOutlined,
  FilePdfOutlined,
  FilePptOutlined,
  FileTextOutlined,
  FileWordOutlined,
  FileZipOutlined,
  FolderOutlined,
  FormOutlined,
  LinkOutlined,
  PlayCircleOutlined,
  ReadOutlined,
} from "@ant-design/icons";

export interface Tipo {
  label: string;
  tone: string;
  icon: ReactNode;
}

const FILE = {
  pdf: { label: "PDF", tone: "red", icon: <FilePdfOutlined /> },
  word: { label: "Documento", tone: "blue", icon: <FileWordOutlined /> },
  excel: { label: "Foglio di calcolo", tone: "green", icon: <FileExcelOutlined /> },
  ppt: { label: "Presentazione", tone: "orange", icon: <FilePptOutlined /> },
  image: { label: "Immagine", tone: "purple", icon: <FileImageOutlined /> },
  video: { label: "Audio o video", tone: "purple", icon: <PlayCircleOutlined /> },
  zip: { label: "Archivio", tone: "gold", icon: <FileZipOutlined /> },
  code: { label: "Codice", tone: "green", icon: <CodeOutlined /> },
  text: { label: "Testo", tone: "neutral", icon: <FileTextOutlined /> },
  other: { label: "File", tone: "neutral", icon: <FileOutlined /> },
} satisfies Record<string, Tipo>;

const ESTENSIONI: [RegExp, keyof typeof FILE][] = [
  [/^pdf$/, "pdf"],
  [/^(docx?|odt|rtf)$/, "word"],
  [/^(xlsx?|ods|csv)$/, "excel"],
  [/^(pptx?|ppsx?|odp)$/, "ppt"],
  [/^(png|jpe?g|gif|webp|svg|bmp|heic)$/, "image"],
  [/^(mp4|mov|avi|mkv|webm|mp3|wav|m4a)$/, "video"],
  [/^(zip|rar|7z|tar|t?gz)$/, "zip"],
  [/^(c|h|cpp|hpp|cc|java|py|js|ts|m|r|sql|sh|asm|s|hs|ml|html?|css|json|xml|ipynb)$/, "code"],
  [/^(txt|md|tex|log)$/, "text"],
];

const MIME: [RegExp, keyof typeof FILE][] = [
  [/pdf/, "pdf"],
  [/presentation|powerpoint/, "ppt"],
  [/spreadsheet|excel|csv/, "excel"],
  [/word|opendocument\.text/, "word"],
  [/^image\//, "image"],
  [/^(video|audio)\//, "video"],
  [/zip|compressed|rar|tar/, "zip"],
];

export function tipoFile(nome: string, mimetype?: string): Tipo {
  const ext = /\.([a-z0-9]+)$/i.exec(nome.trim())?.[1].toLowerCase() ?? "";
  const kind =
    ESTENSIONI.find(([re]) => re.test(ext))?.[1] ??
    MIME.find(([re]) => re.test(mimetype ?? ""))?.[1] ??
    "other";
  return FILE[kind];
}

const ATTIVITA: Record<string, Tipo> = {
  folder: { label: "Cartella", tone: "gold", icon: <FolderOutlined /> },
  url: { label: "Link", tone: "blue", icon: <LinkOutlined /> },
  page: { label: "Pagina", tone: "blue", icon: <ReadOutlined /> },
  book: { label: "Libro", tone: "blue", icon: <ReadOutlined /> },
  forum: { label: "Forum", tone: "purple", icon: <CommentOutlined /> },
  assign: { label: "Consegna", tone: "orange", icon: <FormOutlined /> },
  quiz: { label: "Quiz", tone: "orange", icon: <CheckSquareOutlined /> },
  choice: { label: "Sondaggio", tone: "orange", icon: <CheckSquareOutlined /> },
  feedback: { label: "Questionario", tone: "orange", icon: <CheckSquareOutlined /> },
};

export function tipoAttivita(modname: string): Tipo {
  return ATTIVITA[modname] ?? { label: "Attività su Elly", tone: "neutral", icon: <LinkOutlined /> };
}

export function MaterialeRiga({
  nome,
  tipo,
  azione,
}: {
  nome: string;
  tipo: Tipo;
  azione?: ReactNode;
}) {
  return (
    <>
      <span className="u-file-icon" data-tone={tipo.tone}>
        {tipo.icon}
      </span>
      <span className="u-exam-main">
        <span className="u-file-name">{nome}</span>
        <span className="u-exam-info">{tipo.label}</span>
      </span>
      {azione && <span className="u-exam-arrow">{azione}</span>}
    </>
  );
}
