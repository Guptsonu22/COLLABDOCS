import { Eye, FileText, Lock, Pencil, Share2, ShieldCheck, Trash2, Users } from 'lucide-react';
import type { DocumentSummary } from '@shared/types';
import { formatRelativeTime, getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface DocumentCardProps {
  document: DocumentSummary;
  onOpen: (id: string) => void;
  onShare: (document: DocumentSummary) => void;
  onDelete: (document: DocumentSummary) => void;
}

export function DocumentCard({
  document,
  onOpen,
  onShare,
  onDelete,
}: DocumentCardProps) {
  const isOwner = document.permission === 'owner';
  const isEditor = document.permission === 'editor';

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border-strong focus-within:border-accent/50">
      <div>
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(document.id)}
            className="flex min-w-0 flex-1 items-start gap-2.5 rounded-md text-left cursor-pointer"
          >
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-accent transition-colors group-hover:bg-accent-soft">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-[17px] font-medium leading-snug text-ink group-hover:text-accent">
                {document.title}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-subtle">
                {isOwner ? (
                  document.shareCount > 0 ? (
                    <>
                      <Users className="h-3 w-3 shrink-0 text-editor-fg" aria-hidden="true" />
                      <span>
                        Shared with {document.shareCount}{' '}
                        {document.shareCount === 1 ? 'person' : 'people'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Private</span>
                    </>
                  )
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[9px] font-semibold text-ink-muted"
                    >
                      {getInitials(document.ownerName)}
                    </span>
                    <span className="truncate">Owner: {document.ownerName}</span>
                  </>
                )}
              </span>
            </span>
          </button>

          <Badge
            variant={document.permission}
            title={
              isOwner
                ? 'You own this document and control sharing'
                : isEditor
                  ? 'You can rename and edit this document'
                  : 'View-only access'
            }
          >
            {isOwner ? (
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            ) : isEditor ? (
              <Pencil className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Eye className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{isOwner ? 'Owner' : isEditor ? 'Editor' : 'Viewer'}</span>
          </Badge>
        </div>

        <button
          type="button"
          onClick={() => onOpen(document.id)}
          className="mt-3 block w-full rounded-sm text-left text-sm leading-relaxed text-ink-muted line-clamp-2 cursor-pointer"
        >
          {document.excerpt}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/80 pt-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-subtle">
          <span title={`Last updated ${new Date(document.updatedAt).toLocaleString()}`}>
            {formatRelativeTime(document.updatedAt)}
          </span>
          <span aria-hidden="true">&middot;</span>
          <span>
            {document.wordCount} {document.wordCount === 1 ? 'word' : 'words'}
          </span>
          {!isOwner && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span>{isEditor ? 'Can edit' : 'Read-only'}</span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onShare(document)}
            aria-label={
              isOwner
                ? `Manage sharing for ${document.title}`
                : `View collaborators for ${document.title}`
            }
            title={isOwner ? 'Share document' : 'View collaborators'}
            className="h-9 w-9 sm:h-8 sm:w-8"
          >
            {isOwner ? (
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          {isOwner && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(document)}
              aria-label={`Delete ${document.title}`}
              title="Delete document"
              className="h-9 w-9 hover:bg-danger-bg hover:text-danger-fg sm:h-8 sm:w-8"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
