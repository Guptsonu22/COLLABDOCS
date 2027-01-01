import {
  AlertCircle,
  FilePlus2,
  FolderOpen,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { DocumentSummary, User } from '@shared/types';
import { DocumentCard } from '@/components/DocumentCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface DashboardProps {
  activeUser: User;
  owned: DocumentSummary[];
  shared: DocumentSummary[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  error: string | null;
  creating: boolean;
  onRetry: () => void;
  onCreateDocument: () => void;
  onOpenUpload: () => void;
  onOpenDocument: (id: string) => void;
  onShareDocument: (doc: DocumentSummary) => void;
  onDeleteDocument: (doc: DocumentSummary) => void;
}

function SkeletonCards() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="h-44 animate-pulse rounded-xl border border-border bg-surface p-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-surface-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 rounded bg-surface-muted" />
              <div className="h-3 w-1/3 rounded bg-surface-muted" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-full rounded bg-surface-muted" />
            <div className="h-3 w-5/6 rounded bg-surface-muted" />
          </div>
          <div className="mt-8 h-3 w-1/2 rounded bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}

export function Dashboard({
  activeUser,
  owned,
  shared,
  searchQuery,
  onSearchChange,
  loading,
  error,
  creating,
  onRetry,
  onCreateDocument,
  onOpenUpload,
  onOpenDocument,
  onShareDocument,
  onDeleteDocument,
}: DashboardProps) {
  const firstName = activeUser.name.split(/\s+/)[0] ?? activeUser.name;
  const hasQuery = searchQuery.trim().length > 0;
  const totalMatches = owned.length + shared.length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <section className="flex flex-col gap-5 border-b border-border pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-[34px]">
            {firstName}&apos;s workspace
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
            Create rich-text documents, import <span className="font-mono text-xs text-ink">.txt</span> or{' '}
            <span className="font-mono text-xs text-ink">.md</span> files, and manage shared access across demo accounts.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <Button variant="secondary" onClick={onOpenUpload}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload file
          </Button>
          <Button onClick={onCreateDocument} disabled={creating}>
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {creating ? 'Creating...' : 'New document'}
          </Button>
        </div>
      </section>

      <section className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          />
          <label htmlFor="document-search-input" className="sr-only">
            Search documents
          </label>
          <Input
            id="document-search-input"
            type="search"
            placeholder="Search by title, content, or owner..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 pr-9"
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {!loading && !error && hasQuery && (
          <p className="text-xs font-medium text-ink-muted">
            {totalMatches} {totalMatches === 1 ? 'result' : 'results'} for &ldquo;
            {searchQuery.trim()}&rdquo;
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border border-danger-border bg-danger-bg p-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-danger-fg"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-danger-fg">
                Could not load documents
              </p>
              <p className="mt-0.5 text-sm text-danger-fg/90">{error}</p>
            </div>
          </div>
          <Button variant="dangerOutline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}

      {loading && !error && (
        <div className="mt-8 space-y-10" aria-busy="true" aria-label="Loading documents">
          <div>
            <div className="mb-4 h-5 w-40 animate-pulse rounded bg-surface-muted" />
            <SkeletonCards />
          </div>
        </div>
      )}

      {!loading && !error && (
        <div className="mt-8 space-y-10">
          <section aria-labelledby="owned-docs-heading">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <FolderOpen className="h-4 w-4 text-accent" aria-hidden="true" />
                <h2
                  id="owned-docs-heading"
                  className="text-sm font-semibold tracking-wide text-ink uppercase"
                >
                  Owned documents
                </h2>
                <span className="rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                  {owned.length}
                </span>
              </div>
            </div>

            {owned.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {owned.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    document={doc}
                    onOpen={onOpenDocument}
                    onShare={onShareDocument}
                    onDelete={onDeleteDocument}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-surface/70 px-6 py-10 text-center">
                <p className="font-serif text-lg font-medium text-ink">
                  {hasQuery ? 'No owned documents match your search' : 'No owned documents yet'}
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  {hasQuery
                    ? 'Try clearing your search or checking the Shared with Me section below.'
                    : 'Start with a blank page or import a .txt or .md file.'}
                </p>
                {hasQuery ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => onSearchChange('')}
                  >
                    Clear search
                  </Button>
                ) : (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button size="sm" onClick={onCreateDocument} disabled={creating}>
                      Create first document
                    </Button>
                    <Button variant="secondary" size="sm" onClick={onOpenUpload}>
                      Import .txt / .md
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="shared-docs-heading">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-editor-fg" aria-hidden="true" />
                <h2
                  id="shared-docs-heading"
                  className="text-sm font-semibold tracking-wide text-ink uppercase"
                >
                  Shared with me
                </h2>
                <span className="rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                  {shared.length}
                </span>
              </div>
            </div>

            {shared.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {shared.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    document={doc}
                    onOpen={onOpenDocument}
                    onShare={onShareDocument}
                    onDelete={onDeleteDocument}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-surface/70 px-6 py-8 text-center">
                <p className="text-sm font-medium text-ink">
                  {hasQuery
                    ? 'No shared documents match your search'
                    : 'Nothing shared with this account yet'}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {hasQuery
                    ? 'Try another keyword or clear your search filter.'
                    : 'Switch accounts in the top bar to share a document with this user.'}
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      <footer className="mt-14 border-t border-border pt-5 text-xs leading-relaxed text-ink-subtle">
        <p>
          Demo mode uses transparent account switching between{' '}
          <span className="font-mono text-ink-muted">sonu@example.com</span> and{' '}
          <span className="font-mono text-ink-muted">rahul@example.com</span> (not production
          authentication). Supported file imports: <span className="font-mono text-ink-muted">.txt</span>{' '}
          and <span className="font-mono text-ink-muted">.md</span> up to 1 MB.
        </p>
      </footer>
    </main>
  );
}
