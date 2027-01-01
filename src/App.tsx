import * as React from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type {
  DocumentDetail,
  DocumentSummary,
  ShareEntry,
  User,
} from '@shared/types';
import {
  ApiClientError,
  createDocument,
  deleteDocument,
  fetchDocumentShares,
  fetchDocuments,
  fetchUsers,
} from '@/lib/api';
import { AppHeader } from '@/components/AppHeader';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dashboard } from '@/components/Dashboard';
import { ShareDialog } from '@/components/ShareDialog';
import { UploadDialog } from '@/components/UploadDialog';

const DocumentEditor = React.lazy(() => import('@/components/DocumentEditor'));

const ACTIVE_USER_STORAGE_KEY = 'collabdocs.activeUserId';

function parseDocIdFromPath(pathname: string): string | null {
  const match = /^\/docs\/([^/]+)$/.exec(pathname);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export default function App() {
  const [users, setUsers] = React.useState<User[]>([]);
  const [activeUserId, setActiveUserId] = React.useState<string>('');
  const [usersError, setUsersError] = React.useState<string | null>(null);
  const [initializing, setInitializing] = React.useState(true);

  const [activeDocId, setActiveDocId] = React.useState<string | null>(() =>
    parseDocIdFromPath(window.location.pathname),
  );

  const [owned, setOwned] = React.useState<DocumentSummary[]>([]);
  const [shared, setShared] = React.useState<DocumentSummary[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [docsLoading, setDocsLoading] = React.useState(false);
  const [docsSearching, setDocsSearching] = React.useState(false);
  const [docsError, setDocsError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);

  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<{
    id: string;
    title: string;
    fromEditor: boolean;
  } | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [dashboardShare, setDashboardShare] = React.useState<{
    doc: DocumentSummary;
    owner: { id: string; name: string; email: string };
    shares: ShareEntry[];
  } | null>(null);

  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const hasLoadedDashboardOnceRef = React.useRef(false);
  const editorLeaveGuardRef = React.useRef<(() => Promise<boolean>) | null>(null);
  const listRequestSeqRef = React.useRef(0);
  const listAbortRef = React.useRef<AbortController | null>(null);

  const registerLeaveGuard = React.useCallback((guard: (() => Promise<boolean>) | null) => {
    editorLeaveGuardRef.current = guard;
  }, []);

  const showToast = React.useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    const timeoutMs = kind === 'error' ? 7000 : 3800;
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, timeoutMs);
  }, []);

  const navigateTo = React.useCallback((docId: string | null) => {
    const targetPath = docId ? `/docs/${encodeURIComponent(docId)}` : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setActiveDocId(docId);
  }, []);

  async function handleGoHome() {
    if (activeDocId !== null && editorLeaveGuardRef.current) {
      const canLeave = await editorLeaveGuardRef.current();
      if (!canLeave) return;
    }
    navigateTo(null);
  }

  React.useEffect(() => {
    const onPopState = () => {
      setActiveDocId(parseDocIdFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadUsers = React.useCallback(async () => {
    setInitializing(true);
    setUsersError(null);
    try {
      const { users: seeded } = await fetchUsers();
      setUsers(seeded);
      const savedId = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      const initial = seeded.find((u) => u.id === savedId) ?? seeded[0];
      if (initial) {
        setActiveUserId(initial.id);
      }
    } catch (err) {
      setUsersError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to connect to the CollabDocs server.',
      );
    } finally {
      setInitializing(false);
    }
  }, []);

  React.useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const activeUser = users.find((u) => u.id === activeUserId) ?? null;

  const loadDocuments = React.useCallback(
    async (userId: string, query: string, isSearchUpdate = false) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      const requestSeq = ++listRequestSeqRef.current;

      if (isSearchUpdate && hasLoadedDashboardOnceRef.current) {
        setDocsSearching(true);
      } else {
        setDocsLoading(true);
      }
      setDocsError(null);
      try {
        const result = await fetchDocuments(userId, query, controller.signal);
        // Drop stale out-of-order responses so older searches never overwrite newer results.
        if (requestSeq !== listRequestSeqRef.current) return;
        setOwned(result.owned);
        setShared(result.shared);
        hasLoadedDashboardOnceRef.current = true;
      } catch (err) {
        if (
          requestSeq !== listRequestSeqRef.current ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setDocsError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load documents right now. Check your connection and try again.',
        );
      } finally {
        if (requestSeq === listRequestSeqRef.current) {
          setDocsLoading(false);
          setDocsSearching(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    return () => {
      listAbortRef.current?.abort();
    };
  }, []);

  React.useEffect(() => {
    if (!activeUserId || activeDocId !== null) return;
    const isSearch = searchQuery.trim().length > 0;
    const timer = window.setTimeout(() => {
      void loadDocuments(activeUserId, searchQuery, isSearch);
    }, isSearch ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [activeUserId, activeDocId, searchQuery, loadDocuments]);

  // Reset dashboard full-load skeleton marker when switching demo accounts.
  async function handleSelectUser(nextUserId: string) {
    if (nextUserId === activeUserId) return;
    if (activeDocId !== null && editorLeaveGuardRef.current) {
      const canLeave = await editorLeaveGuardRef.current();
      if (!canLeave) return;
    }
    hasLoadedDashboardOnceRef.current = false;
    setActiveUserId(nextUserId);
    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, nextUserId);
    const chosen = users.find((u) => u.id === nextUserId);
    if (chosen) {
      showToast('success', `Switched demo account to ${chosen.name}.`);
    }
  }

  async function handleCreateDocument() {
    if (!activeUserId) return;
    setCreating(true);
    try {
      const { document } = await createDocument(activeUserId, {
        title: 'Untitled Document',
      });
      navigateTo(document.id);
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to create document. Please try again.',
      );
    } finally {
      setCreating(false);
    }
  }

  function handleImportedDocument(document: DocumentDetail) {
    showToast('success', `Imported "${document.title}".`);
    navigateTo(document.id);
  }

  async function handleOpenDashboardShare(doc: DocumentSummary) {
    if (!activeUserId) return;
    try {
      const { owner, shares } = await fetchDocumentShares(activeUserId, doc.id);
      setDashboardShare({ doc, owner, shares });
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiClientError ? err.message : 'Could not load sharing details. Please try again.',
      );
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !activeUserId) return;
    setDeleting(true);
    try {
      await deleteDocument(activeUserId, deleteTarget.id);
      const deletedTitle = deleteTarget.title;
      const wasEditor = deleteTarget.fromEditor;
      setDeleteTarget(null);
      showToast('success', `Deleted "${deletedTitle}".`);
      if (wasEditor) {
        navigateTo(null);
      } else {
        await loadDocuments(activeUserId, searchQuery);
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to delete document. Please try again.',
      );
    } finally {
      setDeleting(false);
    }
  }

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="flex items-center gap-2.5 text-sm text-ink-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          Loading CollabDocs workspace...
        </div>
      </div>
    );
  }

  if (usersError || !activeUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="max-w-md rounded-xl border border-danger-border bg-surface p-6 text-center shadow-paper">
          <AlertCircle className="mx-auto h-6 w-6 text-danger-fg" aria-hidden="true" />
          <h1 className="mt-3 font-serif text-xl font-medium text-ink">
            Could not connect to backend
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {usersError ?? 'No seeded demo accounts were returned by the API.'}
          </p>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover cursor-pointer"
          >
            Retry connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-dialog"
      >
        Skip to main content
      </a>

      <AppHeader
        users={users}
        activeUser={activeUser}
        onSelectUser={(id) => void handleSelectUser(id)}
        onGoHome={() => void handleGoHome()}
      />

      {activeDocId ? (
        <React.Suspense
          fallback={
            <main id="main-content" className="mx-auto max-w-5xl px-4 py-12 sm:px-6" role="status">
              <div className="mx-auto flex max-w-[820px] items-center justify-center gap-2.5 rounded-xl border border-border bg-surface p-12 text-sm text-ink-muted shadow-paper">
                <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                Loading editor...
              </div>
            </main>
          }
        >
          <DocumentEditor
            documentId={activeDocId}
            activeUser={activeUser}
            allUsers={users}
            onBack={() => navigateTo(null)}
            onRequestDelete={(doc) =>
              setDeleteTarget({ id: doc.id, title: doc.title, fromEditor: true })
            }
            onRegisterLeaveGuard={registerLeaveGuard}
          />
        </React.Suspense>
      ) : (
        <Dashboard
          activeUser={activeUser}
          owned={owned}
          shared={shared}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          loading={docsLoading}
          searching={docsSearching}
          error={docsError}
          creating={creating}
          onRetry={() => void loadDocuments(activeUser.id, searchQuery)}
          onCreateDocument={() => void handleCreateDocument()}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenDocument={(id) => navigateTo(id)}
          onShareDocument={(doc) => void handleOpenDashboardShare(doc)}
          onDeleteDocument={(doc) =>
            setDeleteTarget({ id: doc.id, title: doc.title, fromEditor: false })
          }
        />
      )}

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        activeUserId={activeUser.id}
        onImported={handleImportedDocument}
      />

      {dashboardShare && (
        <ShareDialog
          open={true}
          onOpenChange={(open) => {
            if (!open) {
              setDashboardShare(null);
              void loadDocuments(activeUser.id, searchQuery);
            }
          }}
          documentId={dashboardShare.doc.id}
          documentTitle={dashboardShare.doc.title}
          owner={dashboardShare.owner}
          permission={dashboardShare.doc.permission}
          shares={dashboardShare.shares}
          activeUser={activeUser}
          allUsers={users}
          onSharesUpdated={(shares) =>
            setDashboardShare((prev) => (prev ? { ...prev, shares } : null))
          }
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete document permanently?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and its sharing settings will be removed for everyone.`
            : ''
        }
        confirmLabel="Delete document"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
      />

      {toast && (
        <div
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={
            toast.kind === 'error'
              ? 'fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg shadow-dialog'
              : 'fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2 rounded-lg border border-success-border bg-success-bg px-4 py-3 text-sm font-medium text-success-fg shadow-dialog'
          }
        >
          {toast.kind === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-75 transition-opacity hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
