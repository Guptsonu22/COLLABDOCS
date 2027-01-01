import * as React from 'react';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  Loader2,
  Lock,
  Save,
  Share2,
  Trash2,
} from 'lucide-react';
import type { DocumentDetail, JSONContent, ShareEntry, User } from '@shared/types';
import { ApiClientError, fetchDocument, updateDocument } from '@/lib/api';
import { downloadMarkdownFile } from '@/lib/markdownExport';
import { cn, countContentWords, formatClockTime } from '@/lib/utils';
import { EditorToolbar } from '@/components/EditorToolbar';
import { ShareDialog } from '@/components/ShareDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const SAVE_DEBOUNCE_MS = 900;

interface DocumentEditorProps {
  documentId: string;
  activeUser: User;
  allUsers: User[];
  onBack: () => void;
  onRequestDelete: (doc: DocumentDetail) => void;
}

export function DocumentEditor({
  documentId,
  activeUser,
  allUsers,
  onBack,
  onRequestDelete,
}: DocumentEditorProps) {
  const [doc, setDoc] = React.useState<DocumentDetail | null>(null);
  const [title, setTitle] = React.useState('');
  const [wordCount, setWordCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<{
    status: number;
    message: string;
  } | null>(null);

  const [saveState, setSaveState] = React.useState<SaveState>('saved');
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = React.useState<string | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);

  const debounceRef = React.useRef<number | null>(null);
  const isHydratingRef = React.useRef(false);
  const inFlightRef = React.useRef(false);
  const queuedSaveRef = React.useRef(false);

  // Refs holding latest editable values so debounced flushes never read stale closures.
  const latestTitleRef = React.useRef('');
  const latestContentRef = React.useRef<JSONContent | null>(null);
  const lastPersistedRef = React.useRef<{ title: string; contentStr: string } | null>(
    null,
  );
  const activeDocIdRef = React.useRef(documentId);
  const activeUserIdRef = React.useRef(activeUser.id);
  const canEditRef = React.useRef(false);

  activeDocIdRef.current = documentId;
  activeUserIdRef.current = activeUser.id;

  const canEdit = doc !== null && (doc.permission === 'owner' || doc.permission === 'editor');
  const isOwner = doc !== null && doc.permission === 'owner';
  canEditRef.current = canEdit;

  const persistChanges = React.useCallback(async (force = false): Promise<boolean> => {
    if (!canEditRef.current || !latestContentRef.current) {
      return true;
    }

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const sanitizedTitle = latestTitleRef.current.trim() || 'Untitled Document';
    const content = latestContentRef.current;
    const contentStr = JSON.stringify(content);

    if (
      !force &&
      lastPersistedRef.current &&
      lastPersistedRef.current.title === sanitizedTitle &&
      lastPersistedRef.current.contentStr === contentStr
    ) {
      setSaveState('saved');
      return true;
    }

    if (inFlightRef.current) {
      queuedSaveRef.current = true;
      return true;
    }

    const targetDocId = activeDocIdRef.current;
    const targetUserId = activeUserIdRef.current;

    inFlightRef.current = true;
    setSaveState('saving');
    setSaveError(null);

    try {
      const response = await updateDocument(targetUserId, targetDocId, {
        title: sanitizedTitle,
        contentJson: content,
      });

      // Only apply response metadata if user is still viewing the same doc/account.
      if (
        activeDocIdRef.current === targetDocId &&
        activeUserIdRef.current === targetUserId
      ) {
        lastPersistedRef.current = {
          title: response.document.title,
          contentStr: JSON.stringify(response.document.contentJson),
        };
        setLastSavedAt(response.document.updatedAt);
        setDoc((prev) =>
          prev
            ? {
                ...prev,
                title: response.document.title,
                updatedAt: response.document.updatedAt,
              }
            : response.document,
        );

        const stillDirty =
          (latestTitleRef.current.trim() || 'Untitled Document') !==
            lastPersistedRef.current.title ||
          JSON.stringify(latestContentRef.current) !==
            lastPersistedRef.current.contentStr;

        setSaveState(stillDirty ? 'dirty' : 'saved');
      }
      return true;
    } catch (err) {
      if (
        activeDocIdRef.current === targetDocId &&
        activeUserIdRef.current === targetUserId
      ) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to save changes to the server. Your draft is still intact here.';
        setSaveState('error');
        setSaveError(message);
      }
      return false;
    } finally {
      inFlightRef.current = false;
      if (queuedSaveRef.current) {
        queuedSaveRef.current = false;
        void persistChanges();
      }
    }
  }, []);

  const scheduleDebouncedSave = React.useCallback(() => {
    if (!canEditRef.current) return;
    setSaveState('dirty');
    setSaveError(null);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void persistChanges();
    }, SAVE_DEBOUNCE_MS);
  }, [persistChanges]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: 'Start writing your document...',
      }),
    ],
    editable: false,
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    onUpdate: ({ editor: instance }) => {
      if (isHydratingRef.current) return;
      const json = instance.getJSON() as JSONContent;
      latestContentRef.current = json;
      setWordCount(countContentWords(json));
      scheduleDebouncedSave();
    },
  });

  // Keep TipTap editability aligned with permission changes.
  React.useEffect(() => {
    if (editor) {
      editor.setEditable(canEdit);
    }
  }, [editor, canEdit]);

  // Load document whenever documentId or activeUser changes.
  React.useEffect(() => {
    let cancelled = false;

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    async function load() {
      setLoading(true);
      setLoadError(null);
      setSaveError(null);
      setSaveState('saved');

      try {
        const { document: loaded } = await fetchDocument(activeUser.id, documentId);
        if (cancelled) return;

        isHydratingRef.current = true;
        setDoc(loaded);
        setTitle(loaded.title);
        latestTitleRef.current = loaded.title;
        latestContentRef.current = loaded.contentJson;
        lastPersistedRef.current = {
          title: loaded.title,
          contentStr: JSON.stringify(loaded.contentJson),
        };
        setLastSavedAt(loaded.updatedAt);
        setWordCount(countContentWords(loaded.contentJson));

        if (editor) {
          editor.commands.setContent(loaded.contentJson, false);
          editor.setEditable(
            loaded.permission === 'owner' || loaded.permission === 'editor',
          );
        }
        window.setTimeout(() => {
          isHydratingRef.current = false;
        }, 0);
      } catch (err) {
        if (cancelled) return;
        setDoc(null);
        if (err instanceof ApiClientError) {
          setLoadError({ status: err.status, message: err.message });
        } else {
          setLoadError({
            status: 500,
            message: 'Unable to load this document. Check that the server is running.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (editor) {
      void load();
    }

    return () => {
      cancelled = true;
    };
  }, [documentId, activeUser.id, editor]);

  // Keyboard shortcut: Ctrl+S / Cmd+S triggers immediate save.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (canEditRef.current) {
          void persistChanges(true);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [persistChanges]);

  // Warn before closing tab when unsaved changes or failed saves exist.
  React.useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (saveState === 'dirty' || saveState === 'saving' || saveState === 'error') {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveState]);

  React.useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  async function handleBackClick() {
    if (canEdit && (saveState === 'dirty' || saveState === 'saving')) {
      const saved = await persistChanges();
      if (!saved) return;
    }
    onBack();
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    latestTitleRef.current = nextTitle;
    scheduleDebouncedSave();
  }

  function handleTitleBlur() {
    if (!canEdit) return;
    if (!title.trim()) {
      setTitle('Untitled Document');
      latestTitleRef.current = 'Untitled Document';
    }
    if (saveState === 'dirty') {
      void persistChanges();
    }
  }

  function handleSharesUpdated(shares: ShareEntry[]) {
    setDoc((prev) =>
      prev ? { ...prev, shares, shareCount: shares.length } : prev,
    );
  }

  function handleExportMarkdown() {
    if (!doc || !latestContentRef.current) return;
    downloadMarkdownFile(title.trim() || doc.title, latestContentRef.current);
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <div className="h-9 w-36 animate-pulse rounded-lg bg-surface-muted" />
          <div className="h-9 w-48 animate-pulse rounded-lg bg-surface-muted" />
        </div>
        <div className="mx-auto max-w-[820px] rounded-xl border border-border bg-surface p-8 shadow-paper sm:p-12">
          <div className="h-10 w-2/3 animate-pulse rounded bg-surface-muted" />
          <div className="mt-4 h-4 w-1/3 animate-pulse rounded bg-surface-muted" />
          <div className="mt-8 space-y-3">
            <div className="h-4 w-full animate-pulse rounded bg-surface-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-surface-muted" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-surface-muted" />
          </div>
        </div>
      </main>
    );
  }

  if (loadError || !doc) {
    const isForbidden = loadError?.status === 403;
    return (
      <main className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-paper">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
            {isForbidden ? (
              <Lock className="h-5 w-5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <h1 className="mt-4 font-serif text-2xl font-medium text-ink">
            {isForbidden ? 'Access restricted' : 'Document unavailable'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {loadError?.message ?? 'This document could not be loaded.'}
          </p>
          {isForbidden && (
            <p className="mt-2 text-xs text-ink-subtle">
              Currently viewing as {activeUser.name} ({activeUser.email}). Switch demo
              accounts above or return to the dashboard.
            </p>
          )}
          <div className="mt-6 flex justify-center">
            <Button onClick={onBack}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to documents
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full min-w-0 overflow-x-clip pb-16">
      <div className="sticky top-16 z-20 border-b border-border bg-canvas/95 backdrop-blur-xs">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="sm" onClick={handleBackClick} className="px-2 sm:px-3">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Documents</span>
            </Button>
            <Badge variant={doc.permission}>
              {doc.permission === 'owner'
                ? 'Owner'
                : doc.permission === 'editor'
                  ? 'Editor'
                  : 'Viewer (Read-only)'}
            </Badge>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {canEdit && (
              <div
                aria-live="polite"
                className="flex items-center gap-1.5 px-2 text-xs font-medium"
              >
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Saving...
                  </span>
                )}
                {saveState === 'dirty' && (
                  <span className="text-warn-fg">Unsaved changes</span>
                )}
                {saveState === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-success-fg">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Saved{lastSavedAt ? ` ${formatClockTime(lastSavedAt)}` : ''}
                  </span>
                )}
                {saveState === 'error' && (
                  <button
                    type="button"
                    onClick={() => void persistChanges(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-danger-border bg-danger-bg px-2 py-0.5 text-danger-fg hover:bg-[#fae2e2] cursor-pointer"
                  >
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Save failed. Retry
                  </button>
                )}
              </div>
            )}

            {canEdit && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void persistChanges(true)}
                disabled={saveState === 'saving'}
                aria-label="Save document"
                title="Save document (Ctrl+S)"
                className="px-2.5 min-[440px]:px-3"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden min-[440px]:inline">Save</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportMarkdown}
              title="Download as Markdown (.md)"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export .md</span>
            </Button>

            <Button size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Share
            </Button>

            {isOwner && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onRequestDelete(doc)}
                aria-label="Delete document"
                title="Delete document"
                className="h-9 w-9 text-ink-muted hover:bg-danger-bg hover:text-danger-fg"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[820px] min-w-0 px-3 pt-5 sm:px-6 sm:pt-8">
        {!canEdit && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-border-strong bg-surface-muted px-4 py-3 text-sm text-ink-muted">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>
              You have view-only access to this document. Ask{' '}
              <span className="font-medium text-ink">{doc.ownerName}</span> for editor
              permission to rename or edit it.
            </span>
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            className="mb-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-fg sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {saveError} Your latest edits are still in this browser tab.
              </span>
            </div>
            <Button
              variant="dangerOutline"
              size="sm"
              onClick={() => void persistChanges(true)}
            >
              Retry save
            </Button>
          </div>
        )}

        <article className="w-full min-w-0 overflow-hidden rounded-xl border border-border bg-surface shadow-paper">
          <EditorToolbar editor={editor} disabled={!canEdit} />

          <div className="px-5 py-6 sm:px-12 sm:py-10">
            <label htmlFor="document-title-input" className="sr-only">
              Document title
            </label>
            <input
              id="document-title-input"
              type="text"
              value={title}
              readOnly={!canEdit}
              maxLength={120}
              onChange={(e) => handleTitleChange(e.target.value)}
              onBlur={handleTitleBlur}
              placeholder="Untitled Document"
              className={cn(
                'w-full border-0 border-b border-transparent bg-transparent pb-2 font-serif text-3xl font-medium tracking-tight text-ink placeholder:text-ink-subtle/70 focus-visible:border-accent focus-visible:outline-none sm:text-[38px]',
                !canEdit && 'cursor-default',
              )}
            />

            <div className="mt-1 mb-7 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/80 pb-4 text-xs text-ink-subtle">
              <span>Owner: {doc.ownerName}</span>
              <span aria-hidden="true">&middot;</span>
              <span>
                {wordCount} {wordCount === 1 ? 'word' : 'words'}
              </span>
              {doc.shares.length > 0 && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="underline decoration-border-strong underline-offset-2 hover:text-ink cursor-pointer"
                  >
                    Shared with {doc.shares.length}
                  </button>
                </>
              )}
            </div>

            <div
              className={cn(
                'collabdocs-editor',
                !canEdit && 'is-readonly',
              )}
            >
              <EditorContent editor={editor} />
            </div>
          </div>
        </article>
      </main>

      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        documentId={doc.id}
        documentTitle={title.trim() || doc.title}
        owner={{ id: doc.ownerId, name: doc.ownerName, email: doc.ownerEmail }}
        permission={doc.permission}
        shares={doc.shares}
        activeUser={activeUser}
        allUsers={allUsers}
        onSharesUpdated={handleSharesUpdated}
      />
    </div>
  );
}
