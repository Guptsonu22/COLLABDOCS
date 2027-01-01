import { FileText, Share2, Trash2, Users } from 'lucide-react';
import type { DocumentSummary } from '@shared/types';
import { formatRelativeTime } from '@/lib/utils';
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

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border-strong">
      <div>
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(document.id)}
            className="flex min-w-0 flex-1 items-start gap-2.5 text-left cursor-pointer"
          >
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-canvas text-accent transition-colors group-hover:bg-accent-soft">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-[17px] font-medium leading-snug text-ink group-hover:text-accent">
                {document.title}
              </span>
              <span className="mt-0.5 block text-xs text-ink-subtle">
                {isOwner
                  ? document.shareCount > 0
                    ? `Shared with ${document.shareCount}`
                    : 'Private'
                  : `Owner: ${document.ownerName}`}
              </span>
            </span>
          </button>

          <Badge variant={document.permission}>
            {document.permission === 'owner'
              ? 'Owner'
              : document.permission === 'editor'
                ? 'Editor'
                : 'Viewer'}
          </Badge>
        </div>

        <button
          type="button"
          onClick={() => onOpen(document.id)}
          className="mt-3 block w-full text-left text-sm leading-relaxed text-ink-muted line-clamp-2 cursor-pointer"
        >
          {document.excerpt}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/80 pt-3">
        <div className="flex items-center gap-3 text-xs text-ink-subtle">
          <span title={new Date(document.updatedAt).toLocaleString()}>
            Updated {formatRelativeTime(document.updatedAt)}
          </span>
          <span aria-hidden="true">&middot;</span>
          <span>
            {document.wordCount} {document.wordCount === 1 ? 'word' : 'words'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onShare(document)}
            aria-label={`Manage sharing for ${document.title}`}
            title={isOwner ? 'Share document' : 'View collaborators'}
            className="h-8 w-8"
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
              className="h-8 w-8 hover:bg-danger-bg hover:text-danger-fg"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
