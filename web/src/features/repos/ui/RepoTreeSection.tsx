import { ArrowUp, File, Folder, Play } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { TreeEntry } from "../git-client";

function joinPath(base: string, name: string): string {
  return base ? `${base}/${name}` : name;
}

function parentPath(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

function searchFor({
  path,
  preview,
  run,
}: {
  path?: string;
  preview: boolean;
  run?: boolean;
}) {
  return {
    ...(path ? { path } : {}),
    ...(preview ? { preview: "repositories" } : {}),
    ...(run ? { run: "1" } : {}),
  };
}

function TreeRow({
  entry,
  repoId,
  preview,
  currentPath,
}: {
  entry: TreeEntry;
  repoId: string;
  preview: boolean;
  currentPath: string;
}) {
  if (entry.type === "tree") {
    return (
      <Link
        to="/repos/$repoId"
        params={{ repoId }}
        search={searchFor({
          path: joinPath(currentPath, entry.name),
          preview,
        })}
        className="flex items-center gap-2 border-b border-black/10 px-3 py-2 text-sm text-black/60 last:border-b-0 dark:border-white/10 dark:text-white/60"
      >
        <Folder className="h-4 w-4 shrink-0 text-black/50 dark:text-white/50" />
        <span className="font-medium">{entry.name}</span>
      </Link>
    );
  }

  return (
    <Link
      to="/repos/$repoId/blob/$"
      params={{ repoId, _splat: joinPath(currentPath, entry.name) }}
      search={preview ? { preview: "repositories" } : undefined}
      className="flex items-center gap-2 border-b border-black/10 px-3 py-2 text-sm text-black last:border-b-0 hover:bg-black/5 dark:border-white/10 dark:text-white dark:hover:bg-white/5"
    >
      <File className="h-4 w-4 shrink-0 text-black/50 dark:text-white/50" />
      <span>{entry.name}</span>
    </Link>
  );
}

export function RepoTreeSection({
  entries,
  isLoading,
  repoId,
  preview = false,
  currentPath = "",
}: {
  entries: TreeEntry[] | undefined;
  isLoading: boolean;
  repoId: string;
  preview?: boolean;
  currentPath?: string;
}) {
  if (isLoading) {
    return (
      <div className="mt-8">
        <div className="rounded-lg border border-black/10 dark:border-white/10">
          {["sk-1", "sk-2", "sk-3", "sk-4", "sk-5"].map((key) => (
            <div
              key={key}
              className="flex items-center gap-2 border-b border-black/10 px-3 py-2 last:border-b-0 dark:border-white/10"
            >
              <div className="h-4 w-4 animate-pulse rounded bg-black/10 dark:bg-white/10" />
              <div className="h-4 w-32 animate-pulse rounded bg-black/10 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!entries || entries.length === 0) return null;

  const hasRunnableApp =
    entries.some(
      (entry) => entry.type === "blob" && entry.name.toLowerCase() === ".app",
    ) &&
    entries.some(
      (entry) =>
        entry.type === "blob" && entry.name.toLowerCase() === "index.html",
    );
  const appPath = joinPath(currentPath, "index.html");

  return (
    <div className="mt-8">
      {currentPath && (
        <Link
          to="/repos/$repoId"
          params={{ repoId }}
          search={searchFor({ path: parentPath(currentPath), preview })}
          className="mb-3 inline-flex items-center gap-2 text-sm text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white"
        >
          <ArrowUp className="h-4 w-4" />
          Up one folder
        </Link>
      )}
      {hasRunnableApp && (
        <Link
          to="/repos/$repoId/blob/$"
          params={{ repoId, _splat: appPath }}
          search={searchFor({ preview, run: true })}
          className="mb-3 flex items-center justify-between rounded-lg border border-black/10 bg-white/70 px-3 py-2 text-sm text-black hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Play className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">
              Run app: {currentPath || "."}/index.html
            </span>
          </span>
          <span className="text-xs text-black/50 dark:text-white/50">
            sandboxed
          </span>
        </Link>
      )}
      <div className="overflow-hidden rounded-lg border border-black/10 bg-white/50 dark:border-white/10 dark:bg-white/5">
        {entries.map((entry) => (
          <TreeRow
            key={entry.name}
            entry={entry}
            repoId={repoId}
            preview={preview}
            currentPath={currentPath}
          />
        ))}
      </div>
    </div>
  );
}
