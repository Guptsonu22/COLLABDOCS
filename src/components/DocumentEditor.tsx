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
  Eye,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { DocumentDetail, JSONContent, ShareEntry, User } from '@shared/types';
import { ApiClientError, fetchDocument, updateDocument } from '@/lib/api';
import { downloadMarkdownFile } from '@/lib/markdownExport';
import { cn, countContentWords, formatClockTime } from '@/lib/utils';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EditorToolbar } from '@/components/EditorToolbar';
import { ShareDialog } from '@/components/ShareDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const SAVE_DEBOUNCE_MS = 900;
const TITLE_MAX_LENGTH = 120;

interface DocumentEditorProps {
  documentId: string;
  activeUser: User;
  allUsers: User[];
  onBack: () => void;
  onRequestDelete: (doc: DocumentDetail) => void;
  onRegisterLeaveGuard?: (guard: (() => Promise<boolean>) | null) => void;
}

export function DocumentEditor({
  documentId,
  activeUser,
  allUsers,
  onBack,
  onRequestDelete,
  onRegisterLeaveGuard,
}: DocumentEditorProps) {
  const [doc, setDoc] = React.useState<DocumentDetail | null>(null);
  const [title, setTitle] = React.useState('');
  const [wordCount, setWordCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [reloadNonce, setReloadNonce] = React.useState(0);
  const [loadError, setLoadError] = React.useState<{
    status: number;
    message: string;
  } | null>(null);

  const [saveState, setSaveState] = React.useState<SaveState>('saved');
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [hasConflict, setHasConflict] = React.useState(false);
  const [lastSavedAt, setLastSavedAt] = React.useState<string | null>(null);
  const [readOnlyNotice, setReadOnlyNotice] = React.useState<string | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);

  const [discardDialogOpen, setDiscardDialogOpen] = React.useState(false);
  const discardResolveRef = React.useRef<((leave: boolean) => void) | null>(null);

  const debounceRef = React.useRef<number | null>(null);
  const isHydratingRef = React.useRef(false);
  const inFlightPromiseRef = React.useRef<Promise<boolean> | null>(null);
  const queuedSaveRef = React.useRef(false);
  const stopAutoQueueRef = React.useRef(false);

  const latestTitleRef = React.useRef('');
  const latestContentRef = React.useRef<JSONContent | null>(null);
  const lastPersistedRef = React.useRef<{
    title: string;
    contentStr: string;
    updatedAt: string;
  } | null>(null);
  const activeDocIdRef = React.useRef(documentId);
  const activeUserIdRef = React.useRef(activeUser.id);
  const canEditRef = React.useRef(false);
  const saveStateRef = React.useRef<SaveState>('saved');

  activeDocIdRef.current = documentId;
  activeUserIdRef.current = activeUser.id;
  saveStateRef.current = saveState;

  const canEdit = doc !== null && (doc.permission === 'owner' || doc.permission === 'editor');
  const isOwner = doc !== null && doc.permission === 'owner';
  canEditRef.current = canEdit;

  const showReadOnlyHint = React.useCallback((message: string) => {
    setReadOnlyNotice(message);
    window.setTimeout(() => {
      setReadOnlyNotice((current) => (current === message ? null : current));
    }, 3200);
  }, []);

  const persistChanges = React.useCallback(async (force = false): Promise<boolean> => {
    if (!canEditRef.current || !latestContentRef.current) {
      return true;
    }

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    // Wait for any in-flight PATCH and flush newer queued edits before reporting success.
    if (inFlightPromiseRef.current) {
      queuedSaveRef.current = true;
      const previousOk = await inFlightPromiseRef.current;
      if (!previousOk || stopAutoQueueRef.current) {
        return false;
      }
      const nextTitle = latestTitleRef.current.trim() || 'Untitled Document';
      const nextContentStr = JSON.stringify(latestContentRef.current);
      if (
        lastPersistedRef.current &&
        lastPersistedRef.current.title === nextTitle &&
        lastPersistedRef.current.contentStr === nextContentStr
      ) {
        return true;
      }
      return persistChanges();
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

    const targetDocId = activeDocIdRef.current;
    const targetUserId = activeUserIdRef.current;

    queuedSaveRef.current = false;
    stopAutoQueueRef.current = false;
    setSaveState('saving');
    setSaveError(null);

    const requestPromise = (async (): Promise<boolean> => {
      try {
        const response = await updateDocument(targetUserId, targetDocId, {
          title: sanitizedTitle,
          contentJson: content,
          expectedUpdatedAt: lastPersistedRef.current?.updatedAt,
        });

        if (
          activeDocIdRef.current === targetDocId &&
          activeUserIdRef.current === targetUserId
        ) {
          lastPersistedRef.current = {
            title: response.document.title,
            contentStr: JSON.stringify(response.document.contentJson),
            updatedAt: response.document.updatedAt,
          };
          setHasConflict(false);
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
          if (err instanceof ApiClientError && err.status === 409) {
            stopAutoQueueRef.current = true;
            setHasConflict(true);
            setSaveState('error');
            setSaveError(err.message);
          } else {
            const message =
              err instanceof ApiClientError
                ? err.message
                : 'Unable to save changes to the server. Check your connection and try again.';
            stopAutoQueueRef.current = true;
            setHasConflict(false);
            setSaveState('error');
            setSaveError(message);
          }
        }
        return false;
      }
    })();

    inFlightPromiseRef.current = requestPromise;
    try {
      return await requestPromise;
    } finally {
      if (inFlightPromiseRef.current === requestPromise) {
        inFlightPromiseRef.current = null;
      }
      if (
        queuedSaveRef.current &&
        !stopAutoQueueRef.current &&
        activeDocIdRef.current === targetDocId &&
        activeUserIdRef.current === targetUserId
      ) {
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

  // Flush pending edits when leaving; prompt if save failed so edits are never silently dropped.
  const confirmCanLeave = React.useCallback(async (): Promise<boolean> => {
    if (!canEditRef.current) return true;

    const currentState = saveStateRef.current;
    if (currentState === 'saved') return true;

    if (currentState === 'dirty' || currentState === 'saving') {
      const saved = await persistChanges();
      if (saved) return true;
    }

    return new Promise<boolean>((resolve) => {
      discardResolveRef.current = resolve;
      setDiscardDialogOpen(true);
    });
  }, [persistChanges]);

  React.useEffect(() => {
    if (!onRegisterLeaveGuard) return;
    onRegisterLeaveGuard(confirmCanLeave);
    return () => onRegisterLeaveGuard(null);
  }, [onRegisterLeaveGuard, confirmCanLeave]);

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

  React.useEffect(() => {
    if (editor) {
      editor.setEditable(canEdit);
    }
  }, [editor, canEdit]);

  React.useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    async function load() {
      setLoading(true);
      setLoadError(null);
      setSaveError(null);
      setHasConflict(false);
      setSaveState('saved');
      setReadOnlyNotice(null);

      try {
        const { document: loaded } = await fetchDocument(
          activeUser.id,
          documentId,
          controller.signal,
        );
        if (cancelled) return;

        isHydratingRef.current = true;
        setDoc(loaded);
        setTitle(loaded.title);
        latestTitleRef.current = loaded.title;
        latestContentRef.current = loaded.contentJson;
        lastPersistedRef.current = {
          title: loaded.title,
          contentStr: JSON.stringify(loaded.contentJson),
          updatedAt: loaded.updatedAt,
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
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setDoc(null);
        if (err instanceof ApiClientError) {
          setLoadError({ status: err.status, message: err.message });
        } else {
          setLoadError({
            status: 500,
            message: 'Unable to load this document. Check that the server is running and try again.',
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
      controller.abort();
    };
  }, [documentId, activeUser.id, editor, reloadNonce]);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (canEditRef.current) {
          void persistChanges(true);
        } else {
          showReadOnlyHint('Read-only access: ask the owner for editor permission to save changes.');
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [persistChanges, showReadOnlyHint]);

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
    const canLeave = await confirmCanLeave();
    if (canLeave) onBack();
  }

  function handleTitleChange(nextTitle: string) {
    if (!canEdit) return;
    setTitle(nextTitle);
    latestTitleRef.current = nextTitle;
    scheduleDebouncedSave();
  }

  function handleTitleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (canEdit && editor) {
        editor.chain().focus('start').run();
      }
    } else if (event.key === 'Escape') {
      event.currentTarget.blur();
    }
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

  function resolveDiscardDialog(leave: boolean) {
    setDiscardDialogOpen(false);
    const resolver = discardResolveRef.current;
    discardResolveRef.current = null;
    if (resolver) resolver(leave);
  }

  if (loading) {
    return (
      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6" aria-busy="true">
        <span className="sr-only">Loading document...</span>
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
    const isNotFound = loadError?.status === 404;
    const canRetry = !isForbidden && !isNotFound;

    return (
      <main id="main-content" className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-paper">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
            {isForbidden ? (
              <Lock className="h-5 w-5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <h1 className="mt-4 font-serif text-2xl font-medium text-ink">
            {isForbidden
              ? 'Access restricted'
              : isNotFound
                ? 'Document not found'
                : 'Could not open document'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {loadError?.message ?? 'This document could not be loaded.'}
          </p>
          {isForbidden && (
            <p className="mt-2 text-xs text-ink-subtle">
              Currently viewing as {activeUser.name} ({activeUser.email}). Switch demo
              accounts in the top bar or ask the owner to grant access.
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {canRetry && (
              <Button variant="secondary" onClick={() => setReloadNonce((n) => n + 1)}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            )}
            <Button onClick={onBack}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to documents
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const remainingTitleChars = TITLE_MAX_LENGTH - title.length;

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full min-w-0 overflow-x-clip pb-16">
      <div className="sticky top-16 z-20 border-b border-border bg-canvas/95 backdrop-blur-xs">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleBackClick()}
              className="px-2 sm:px-3"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Documents</span>
            </Button>
            <Badge
              variant={doc.permission}
              title={
                isOwner
                  ? 'You own this document'
                  : canEdit
                    ? 'You can rename and edit this document'
                    : 'View-only access'
              }
            >
              {isOwner ? (
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              ) : canEdit ? (
                <Pencil className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Eye className="h-3 w-3" aria-hidden="true" />
              )}
              {isOwner ? 'Owner' : canEdit ? 'Editor' : 'Viewer (Read-only)'}
            </Badge>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {canEdit && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5 px-1.5 text-xs font-medium sm:px-2"
              >
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Saving...
                  </span>
                )}
                {saveState === 'dirty' && (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-warn-border bg-warn-bg px-2 py-0.5 text-warn-fg">
                    Unsaved changes
                  </span>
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
                variant={saveState === 'dirty' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => void persistChanges(true)}
                disabled={saveState === 'saving'}
                aria-label="Save document"
                aria-keyshortcuts="Control+S"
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
              aria-label="Export document as Markdown"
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

      <main id="main-content" className="mx-auto w-full max-w-[820px] min-w-0 px-3 pt-5 sm:px-6 sm:pt-8">
        {!canEdit && (
          <div
            role="note"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-border-strong bg-surface-muted px-4 py-3 text-sm text-ink-muted"
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>
              {readOnlyNotice ?? (
                <>
                  You have view-only access to this document. Ask{' '}
                  <span className="font-medium text-ink">{doc.ownerName}</span> for editor
                  permission to rename or edit it.
                </>
              )}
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
                {saveError} Your latest edits are still safe in this browser tab.
              </span>
            </div>
            <Button
              variant="dangerOutline"
              size="sm"
              onClick={() =>
                hasConflict ? setReloadNonce((n) => n + 1) : void persistChanges(true)
              }
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {hasConflict ? 'Reload latest' : 'Retry save'}
            </Button>
          </div>
        )}

        <article className="w-full min-w-0 overflow-hidden rounded-xl border border-border bg-surface shadow-paper">
          <EditorToolbar editor={editor} disabled={!canEdit} />

          <div className="px-5 py-6 sm:px-12 sm:py-10">
            <div className="relative">
              <label htmlFor="document-title-input" className="sr-only">
                Document title
              </label>
              <input
                id="document-title-input"
                type="text"
                value={title}
                readOnly={!canEdit}
                maxLength={TITLE_MAX_LENGTH}
                onChange={(e) => handleTitleChange(e.target.value)}
                onKeyDown={handleTitleKeyDown}
                onBlur={handleTitleBlur}
                placeholder="Untitled Document"
                title={canEdit ? 'Click to rename (press Enter to edit body)' : 'Read-only title'}
                className={cn(
                  'w-full rounded-none border-0 border-b border-transparent bg-transparent pb-2 font-serif text-3xl font-medium tracking-tight text-ink placeholder:text-ink-subtle/70 transition-colors focus-visible:border-accent focus-visible:outline-none sm:text-[38px]',
                  canEdit ? 'hover:border-border-strong' : 'cursor-default',
                )}
              />
              {canEdit && remainingTitleChars <= 25 && (
                <p
                  aria-live="polite"
                  className="mt-1 text-right text-xs text-ink-subtle"
                >
                  {remainingTitleChars} characters remaining
                </p>
              )}
            </div>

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
                    className="rounded-sm underline decoration-border-strong underline-offset-2 hover:text-ink cursor-pointer"
                  >
                    Shared with {doc.shares.length}{' '}
                    {doc.shares.length === 1 ? 'person' : 'people'}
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

        {canEdit && (
          <p className="mt-3 text-center text-xs text-ink-subtle">
            Shortcuts: <kbd className="rounded border border-border bg-surface px-1 font-mono text-[10px]">Ctrl+S</kbd> save
            {' '}&middot;{' '}
            <kbd className="rounded border border-border bg-surface px-1 font-mono text-[10px]">Ctrl+B</kbd> bold
            {' '}&middot;{' '}
            <kbd className="rounded border border-border bg-surface px-1 font-mono text-[10px]">Ctrl+I</kbd> italic
            {' '}&middot;{' '}
            <kbd className="rounded border border-border bg-surface px-1 font-mono text-[10px]">Ctrl+U</kbd> underline
          </p>
        )}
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

      <ConfirmDialog
        open={discardDialogOpen}
        onOpenChange={(open) => {
          if (!open) resolveDiscardDialog(false);
        }}
        title="Unsaved changes could not be saved"
        description="Your latest edits have not been persisted to the server yet. Stay on this page to retry saving, or discard your unsaved edits and leave."
        confirmLabel="Discard and leave"
        cancelLabel="Stay and retry"
        destructive
        onConfirm={() => resolveDiscardDialog(true)}
      />
    </div>
  );
}

export default DocumentEditor;
