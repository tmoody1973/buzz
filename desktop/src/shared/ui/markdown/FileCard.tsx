import * as React from "react";
import {
  Download,
  Eye,
  FileText,
  FileType,
  TableProperties,
} from "lucide-react";
import { toast } from "sonner";

import { fetchMediaBytes } from "@/shared/api/tauriMedia";
import { invokeTauri } from "@/shared/api/tauri";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@/shared/ui/attachment";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

/** Human-readable byte size: "820 B", "12.4 KB", "3.1 MB". */
function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = bytes / 1024;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i += 1;
  }
  return `${size < 10 ? size.toFixed(1) : Math.round(size)} ${units[i]}`;
}

type FileCardKind = "csv" | "generic" | "pdf";

type CsvPreview = {
  rows: Array<{
    cells: Array<{ id: string; value: string }>;
    id: string;
    number: number;
  }>;
  truncatedRows: boolean;
  truncatedColumns: boolean;
};

const CSV_PREVIEW_MAX_ROWS = 25;
const CSV_PREVIEW_MAX_COLUMNS = 8;

function parseCsvPreview(text: string): CsvPreview {
  const rawRows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let truncatedRows = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(field);
      rawRows.push(row);
      field = "";
      row = [];
      if (rawRows.length >= CSV_PREVIEW_MAX_ROWS) {
        truncatedRows = true;
        break;
      }
      continue;
    }

    field += char;
  }

  if (!truncatedRows && (field || row.length > 0)) {
    row.push(field);
    rawRows.push(row);
  }

  let truncatedColumns = false;
  const rows = rawRows.map((cells, rowIndex) => {
    if (cells.length > CSV_PREVIEW_MAX_COLUMNS) truncatedColumns = true;
    const number = rowIndex + 1;
    return {
      cells: cells
        .slice(0, CSV_PREVIEW_MAX_COLUMNS)
        .map((value, cellIndex) => ({
          id: `r${number}-c${cellIndex + 1}`,
          value,
        })),
      id: `row-${number}`,
      number,
    };
  });

  return { rows, truncatedRows, truncatedColumns };
}

function fileKindLabel(kind: FileCardKind): string {
  switch (kind) {
    case "csv":
      return "CSV spreadsheet";
    case "pdf":
      return "PDF document";
    case "generic":
      return "File attachment";
  }
}

function fileKindIcon(kind: FileCardKind) {
  switch (kind) {
    case "csv":
      return <TableProperties className="h-4 w-4" />;
    case "pdf":
      return <FileType className="h-4 w-4" />;
    case "generic":
      return <FileText className="h-4 w-4" />;
  }
}

function mimeForKind(kind: FileCardKind, mime?: string): string {
  if (mime) return mime;
  if (kind === "csv") return "text/csv";
  if (kind === "pdf") return "application/pdf";
  return "application/octet-stream";
}

/**
 * File card for a generic (non-image, non-video) attachment: icon, filename,
 * size, a download action, and type-specific previews for supported documents.
 *
 * Downloads go through the native `download_file` Tauri command (HTTP inside
 * the app's tunnel + a save dialog), not a plain `<a download>` link. A bare
 * link navigates the webview to the blob URL, which escapes to the OS browser
 * and gets bounced to a corporate CDN interstitial ("browser not supported").
 * The native command mirrors the image-download path.
 */
export function FileCard({
  href,
  filename,
  kind = "generic",
  mime,
  size,
}: {
  href: string;
  filename: string;
  kind?: FileCardKind;
  mime?: string;
  size?: number;
}) {
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [csvPreview, setCsvPreview] = React.useState<CsvPreview | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const sizeLabel = size != null ? formatFileSize(size) : "";
  const supportsPreview = kind === "csv" || kind === "pdf";
  const description = [fileKindLabel(kind), sizeLabel]
    .filter(Boolean)
    .join(" · ");

  React.useEffect(() => {
    if (!previewOpen || !supportsPreview) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewUrl(null);
    setCsvPreview(null);

    fetchMediaBytes(href)
      .then((bytes) => {
        if (cancelled) return;
        if (kind === "csv") {
          const text = new TextDecoder().decode(bytes);
          setCsvPreview(parseCsvPreview(text));
          return;
        }

        const blob = new Blob([bytes], { type: mimeForKind(kind, mime) });
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPreviewError(
          err instanceof Error ? err.message : "Could not load preview",
        );
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [href, kind, mime, previewOpen, supportsPreview]);

  const downloadFile = () => {
    invokeTauri("download_file", { url: href, filename }).catch(
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : "Download failed";
        toast.error(msg);
      },
    );
  };

  return (
    <>
      <Attachment
        data-file-kind={kind}
        data-testid="file-card"
        className="my-1 inline-flex max-w-sm bg-muted/40 pr-2 hover:bg-muted/70"
        style={{ borderRadius: "1rem" }}
      >
        <AttachmentMedia>{fileKindIcon(kind)}</AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{filename}</AttachmentTitle>
          {description ? (
            <AttachmentDescription>{description}</AttachmentDescription>
          ) : null}
        </AttachmentContent>
        <AttachmentActions>
          {supportsPreview ? (
            <AttachmentAction
              aria-label={`Preview ${filename}`}
              onClick={() => setPreviewOpen(true)}
              title="Preview"
            >
              <Eye className="h-4 w-4" />
            </AttachmentAction>
          ) : null}
          <AttachmentAction
            aria-label={`Download ${filename}`}
            onClick={downloadFile}
            title="Download"
          >
            <Download className="h-4 w-4" />
          </AttachmentAction>
        </AttachmentActions>
        <AttachmentTrigger
          aria-label={`Download ${filename}`}
          onClick={downloadFile}
        />
      </Attachment>

      {supportsPreview ? (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-h-[85vh] max-w-5xl overflow-hidden p-0">
            <DialogHeader className="border-b border-border/70 px-5 py-4 pr-14">
              <DialogTitle className="truncate text-base">
                {filename}
              </DialogTitle>
              <DialogDescription>{fileKindLabel(kind)}</DialogDescription>
            </DialogHeader>
            <div className="min-h-[360px] overflow-auto bg-muted/20 p-4">
              {previewLoading ? (
                <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
                  Loading preview…
                </div>
              ) : previewError ? (
                <div
                  className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
                  role="alert"
                >
                  {previewError}
                </div>
              ) : kind === "pdf" && previewUrl ? (
                <iframe
                  className="h-[70vh] min-h-[520px] w-full rounded-xl border border-border bg-background"
                  data-testid="file-card-pdf-preview"
                  src={previewUrl}
                  title={filename}
                />
              ) : kind === "csv" && csvPreview ? (
                <CsvPreviewTable preview={csvPreview} />
              ) : null}
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function CsvPreviewTable({ preview }: { preview: CsvPreview }) {
  if (preview.rows.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">
        Empty CSV file.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-auto rounded-xl border border-border bg-background">
        <table
          className="min-w-full border-separate border-spacing-0 text-sm"
          data-testid="file-card-csv-preview"
        >
          <tbody>
            {preview.rows.map((row) => (
              <tr key={row.id}>
                <th className="sticky left-0 border-b border-r border-border bg-muted px-2 py-1.5 text-right text-xs font-medium text-muted-foreground">
                  {row.number}
                </th>
                {row.cells.map((cell) => (
                  <td
                    className="max-w-[16rem] truncate border-b border-border px-3 py-1.5"
                    key={cell.id}
                    title={cell.value}
                  >
                    {cell.value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.truncatedRows || preview.truncatedColumns ? (
        <p className="text-xs text-muted-foreground">
          Preview is bounded to the first {CSV_PREVIEW_MAX_ROWS} rows and{" "}
          {CSV_PREVIEW_MAX_COLUMNS} columns.
        </p>
      ) : null}
    </div>
  );
}
