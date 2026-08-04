/**
 * Renders a single repo blob fetched via `useGitBlob`. Designed to be safe by
 * construction: no JS/HTML execution path, no SVG-as-image (SVG can carry
 * active content; we render it as text instead), and a hard preview-size cap
 * with a download fallback for anything over the limit.
 *
 * Object URLs for image/binary are created in a local effect and revoked on
 * unmount or input change — they are never cached inside React Query results.
 */
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Expand,
  FileText,
  Play,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

import { Button } from "@/shared/ui/button";
import type { BlobView } from "../git-client";
import { useGitBlob, useGitHtmlDoc } from "../use-git-browse";
import { useRepoContext } from "../use-repo-context";
import { getMockBlob } from "../mock-repos";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

function basename(path: string): string {
  return path.split("/").pop() ?? path;
}

/**
 * Stable object-URL for a byte buffer. Revokes on dependency change / unmount.
 * The viewer creates one per render-lifetime — the cache layer only stores bytes.
 */
function useObjectUrl(
  bytes: Uint8Array | null,
  contentType: string,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) {
      setUrl(null);
      return;
    }
    // The cast normalises `Uint8Array<ArrayBufferLike>` (isomorphic-git's
    // return shape) to `Uint8Array<ArrayBuffer>` so it's accepted as a `BlobPart`
    // under strict TS lib types.
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], {
      type: contentType,
    });
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [bytes, contentType]);
  return url;
}

function CopyTextButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      className="border-black/10 bg-white text-black hover:bg-black/5 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(content);
          setCopied(true);
          toast.success("Copied to clipboard");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Failed to copy to clipboard");
        }
      }}
    >
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      <span className="ml-2">Copy</span>
    </Button>
  );
}

function DownloadButton({
  bytes,
  contentType,
  filename,
}: {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
}) {
  const url = useObjectUrl(bytes, contentType);
  if (!url) return null;
  return (
    <Button
      asChild
      variant="outline"
      size="sm"
      className="border-black/10 bg-white text-black hover:bg-black/5 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
    >
      <a href={url} download={filename}>
        <Download className="h-4 w-4" />
        <span className="ml-2">Download</span>
      </a>
    </Button>
  );
}

function TextView({ content }: { content: string }) {
  // Plain monospace render. Line numbers would be nice but require a list of
  // keyed children for an immutable text dump; not worth the linter dance for
  // v1. The browser handles wrapping/scrolling via `<pre>`.
  return (
    <pre className="overflow-auto whitespace-pre rounded-lg border border-black/10 bg-white/50 p-4 font-mono text-sm leading-6 text-black dark:border-white/10 dark:bg-white/5 dark:text-white">
      {content}
    </pre>
  );
}

function ImageView({
  bytes,
  contentType,
  filename,
}: {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
}) {
  const url = useObjectUrl(bytes, contentType);
  if (!url) return null;
  return (
    <div className="flex justify-center rounded-lg border border-black/10 bg-white/50 p-4 dark:border-white/10 dark:bg-white/5">
      <img
        src={url}
        alt={filename}
        className="max-h-[80vh] max-w-full object-contain"
      />
    </div>
  );
}

function PdfView({ bytes, filename }: { bytes: Uint8Array; filename: string }) {
  const url = useObjectUrl(bytes, "application/pdf");
  if (!url) return null;
  return (
    <iframe
      title={filename}
      src={url}
      className="h-[80vh] w-full rounded-lg border border-black/10 bg-white dark:border-white/10"
    />
  );
}

const MAX_CSV_PREVIEW_ROWS = 200;
const MAX_CSV_PREVIEW_COLUMNS = 50;

function CsvView({ rows }: { rows: string[][] }) {
  const visibleRows = rows.slice(0, MAX_CSV_PREVIEW_ROWS);
  const maxColumns = Math.min(
    MAX_CSV_PREVIEW_COLUMNS,
    Math.max(0, ...visibleRows.map((row) => row.length)),
  );
  const columnKeys = Array.from({ length: maxColumns }, (_, i) => `c-${i}`);
  const truncatedRows = rows.length > visibleRows.length;
  const truncatedColumns = rows.some((row) => row.length > maxColumns);

  return (
    <div className="overflow-hidden rounded-lg border border-black/10 bg-white/50 dark:border-white/10 dark:bg-white/5">
      <div className="flex flex-wrap items-center gap-2 border-b border-black/10 px-3 py-2 text-xs text-black/60 dark:border-white/10 dark:text-white/60">
        <span>{rows.length.toLocaleString()} row(s)</span>
        <span>·</span>
        <span>showing up to {maxColumns.toLocaleString()} column(s)</span>
        {(truncatedRows || truncatedColumns) && (
          <>
            <span>·</span>
            <span>preview truncated for browser performance</span>
          </>
        )}
      </div>
      <div className="max-h-[80vh] overflow-auto">
        <table className="min-w-full border-collapse text-left font-mono text-xs">
          <tbody>
            {visibleRows.map((row, rowIndex) => (
              <tr
                // biome-ignore lint/suspicious/noArrayIndexKey: CSV rows have no stable identity.
                key={rowIndex}
                className="border-b border-black/5 last:border-b-0 dark:border-white/5"
              >
                <th className="sticky left-0 z-10 border-r border-black/10 bg-white/90 px-2 py-1 text-right font-normal text-black/40 dark:border-white/10 dark:bg-[#242424]/95 dark:text-white/40">
                  {rowIndex + 1}
                </th>
                {columnKeys.map((columnKey, columnIndex) => (
                  <td
                    key={columnKey}
                    className="max-w-80 whitespace-pre-wrap border-r border-black/5 px-2 py-1 align-top text-black last:border-r-0 dark:border-white/5 dark:text-white"
                  >
                    {row[columnIndex] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Runs a repo's HTML in a sandboxed iframe.
 *
 * SECURITY — the entire trust boundary is the `sandbox` attribute below.
 * `allow-scripts` lets the page's JS run; the deliberate ABSENCE of
 * `allow-same-origin` forces the frame to an opaque (`null`) origin, so its
 * scripts CANNOT read the parent's cookies, IndexedDB, localStorage, relay
 * session, or NIP-98 auth — even though we render on the same document origin.
 * Do not add `allow-same-origin`: that would hand pushed code the user's
 * session. `srcDoc` carries the asset-inlined doc; nothing reaches the network
 * for same-repo content.
 */
const RUN_SANDBOX = "allow-scripts";

function HtmlRunView({ doc }: { doc: string }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  async function enterFullscreen() {
    try {
      await frameRef.current?.requestFullscreen();
    } catch {
      toast.error("Could not enter full screen");
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-black/10 bg-white dark:border-white/10">
      <div className="flex items-center justify-end border-b border-black/10 bg-white/90 px-3 py-2 dark:border-white/10 dark:bg-[#242424]">
        <Button
          variant="outline"
          size="sm"
          className="border-black/10 bg-white text-black hover:bg-black/5 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          onClick={enterFullscreen}
        >
          <Expand className="h-4 w-4" />
          <span className="ml-2">Full screen</span>
        </Button>
      </div>
      <iframe
        ref={frameRef}
        title="Repository page (sandboxed)"
        srcDoc={doc}
        sandbox={RUN_SANDBOX}
        className="h-[80vh] w-full bg-white"
      />
    </div>
  );
}

function ViewerBody({
  view,
  filename,
  htmlDoc,
}: {
  view: BlobView;
  filename: string;
  htmlDoc: string | null;
}) {
  switch (view.kind) {
    case "text":
      return <TextView content={view.content} />;
    case "markdown":
      return (
        <div className="prose prose-sm dark:prose-invert max-w-none rounded-lg border border-black/10 bg-white/50 p-4 dark:border-white/10 dark:bg-white/5">
          <Markdown remarkPlugins={[remarkGfm]}>{view.content}</Markdown>
        </div>
      );
    case "html":
      // `htmlDoc` is the asset-inlined doc, present only once the user opts in
      // via "Run"; until then (and while it resolves) we show the source.
      return htmlDoc !== null ? (
        <HtmlRunView doc={htmlDoc} />
      ) : (
        <TextView content={view.content} />
      );
    case "csv":
      return <CsvView rows={view.rows} />;
    case "pdf":
      return <PdfView bytes={view.bytes} filename={filename} />;
    case "image":
      return (
        <ImageView
          bytes={view.bytes}
          contentType={view.contentType}
          filename={filename}
        />
      );
    case "binary":
      return (
        <div className="rounded-lg border border-black/10 bg-white/50 p-6 text-sm text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
          Binary file — {formatBytes(view.sizeBytes)}. Use the Download button
          above to save it.
        </div>
      );
    case "too-large":
      return (
        <div className="rounded-lg border border-black/10 bg-white/50 p-6 text-sm text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
          File is {formatBytes(view.sizeBytes)}, over the{" "}
          {formatBytes(view.limitBytes)} preview limit. Use the Download button
          above to save it.
        </div>
      );
  }
}

export function RepoBlobPage() {
  const { repoId, _splat } = useParams({ from: "/repos/$repoId/blob/$" });
  const filepath = _splat ?? "";
  const urlSearch = new URLSearchParams(window.location.search);
  const preview =
    import.meta.env.DEV && urlSearch.get("preview") === "repositories";
  const mockView = preview ? getMockBlob(repoId, filepath) : undefined;
  const showMockBlob = Boolean(mockView);
  const {
    owner,
    repoName,
    defaultRef,
    isLoading: ctxLoading,
    error: ctxError,
  } = useRepoContext(repoId, { preview: showMockBlob });

  const browseOwner = showMockBlob ? "" : owner;

  const {
    data: fetchedView,
    isLoading: isViewLoading,
    error,
  } = useGitBlob(browseOwner, repoName, defaultRef, filepath);
  const view = mockView ?? fetchedView;
  const isLoading = showMockBlob ? false : isViewLoading;

  const [running, setRunning] = useState(urlSearch.get("run") === "1");
  const isHtml = view?.kind === "html";
  const { data: htmlDoc, isFetching: htmlFetching } = useGitHtmlDoc(
    owner,
    repoName,
    defaultRef,
    filepath,
    isHtml ? view.content : "",
    running && isHtml,
  );

  const filename = basename(filepath);

  if (ctxError) {
    return (
      <div className="flex-1 bg-[#F3F3F3] px-4 py-8 text-black dark:bg-[#171717] dark:text-white">
        <BackLink repoId={repoId} preview={showMockBlob} />
        <p className="mt-4 text-sm text-destructive">
          Failed to load repository: {ctxError.message}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#F3F3F3] px-4 py-8 text-black dark:bg-[#171717] dark:text-white">
      <BackLink repoId={repoId} preview={showMockBlob} />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <FileText className="h-4 w-4 text-black/50 dark:text-white/50" />
        <h1 className="min-w-0 truncate font-mono text-sm">{filepath}</h1>
        <div className="ml-auto flex items-center gap-2">
          {view &&
            (view.kind === "text" ||
              view.kind === "markdown" ||
              view.kind === "html" ||
              view.kind === "csv") && <CopyTextButton content={view.content} />}
          {isHtml && (
            <Button
              variant={running ? "secondary" : "default"}
              size="sm"
              className="bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90"
              onClick={() => setRunning((r) => !r)}
            >
              <Play className="h-4 w-4" />
              <span className="ml-2">{running ? "Show source" : "Run"}</span>
            </Button>
          )}
          {view &&
            view.kind !== "text" &&
            view.kind !== "markdown" &&
            view.kind !== "html" &&
            view.kind !== "csv" && (
              <DownloadButton
                bytes={view.bytes}
                contentType={
                  view.kind === "image" || view.kind === "pdf"
                    ? view.contentType
                    : "application/octet-stream"
                }
                filename={filename}
              />
            )}
        </div>
      </div>

      <div className="mt-6">
        {ctxLoading || isLoading ? (
          <div className="h-32 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
        ) : error ? (
          <p className="text-sm text-destructive">
            Failed to load file: {(error as Error).message}
          </p>
        ) : view ? (
          <ViewerBody
            view={view}
            filename={filename}
            htmlDoc={running && !htmlFetching ? (htmlDoc ?? null) : null}
          />
        ) : null}
      </div>
    </div>
  );
}

function BackLink({ repoId, preview }: { repoId: string; preview: boolean }) {
  return (
    <Link
      to="/repos/$repoId"
      params={{ repoId }}
      search={preview ? { preview: "repositories" } : undefined}
      className="inline-flex items-center gap-1 text-sm text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to repository
    </Link>
  );
}
