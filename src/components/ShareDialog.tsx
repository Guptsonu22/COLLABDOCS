import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  Pencil,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { DocumentAccess, ShareEntry, SharePermission, User } from '@shared/types';
import {
  ApiClientError,
  revokeDocumentShare,
  shareDocument,
} from '@/lib/api';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface PermissionSelectProps {
  id?: string;
  value: SharePermission;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel: string;
  onChange: (value: SharePermission) => void;
}

function PermissionSelect({
  id,
  value,
  disabled,
  size = 'md',
  ariaLabel,
  onChange,
}: PermissionSelectProps) {
  return (
    <SelectPrimitive.Root
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next as SharePermission)}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={
          size === 'sm'
            ? 'inline-flex h-8 w-28 items-center justify-between gap-1 rounded-md border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:border-accent disabled:opacity-50 cursor-pointer'
            : 'inline-flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:border-accent disabled:opacity-50 cursor-pointer'
        }
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-[60] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-surface p-1 shadow-dialog"
        >
          <SelectPrimitive.Viewport>
            <SelectPrimitive.Item
              value="viewer"
              className="relative flex items-center justify-between rounded-md px-2.5 py-2 text-sm text-ink outline-none select-none data-[highlighted]:bg-surface-muted cursor-pointer"
            >
              <SelectPrimitive.ItemText>Can view</SelectPrimitive.ItemText>
              <SelectPrimitive.ItemIndicator>
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              </SelectPrimitive.ItemIndicator>
            </SelectPrimitive.Item>
            <SelectPrimitive.Item
              value="editor"
              className="relative flex items-center justify-between rounded-md px-2.5 py-2 text-sm text-ink outline-none select-none data-[highlighted]:bg-surface-muted cursor-pointer"
            >
              <SelectPrimitive.ItemText>Can edit</SelectPrimitive.ItemText>
              <SelectPrimitive.ItemIndicator>
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              </SelectPrimitive.ItemIndicator>
            </SelectPrimitive.Item>
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentTitle: string;
  owner: { id: string; name: string; email: string };
  permission: DocumentAccess;
  shares: ShareEntry[];
  activeUser: User;
  allUsers: User[];
  onSharesUpdated: (shares: ShareEntry[]) => void;
}

export function ShareDialog({
  open,
  onOpenChange,
  documentId,
  documentTitle,
  owner,
  permission,
  shares,
  activeUser,
  allUsers,
  onSharesUpdated,
}: ShareDialogProps) {
  const isOwner = permission === 'owner';
  const [email, setEmail] = React.useState('');
  const [selectedPermission, setSelectedPermission] =
    React.useState<SharePermission>('viewer');
  const [submitting, setSubmitting] = React.useState(false);
  const [updatingUserId, setUpdatingUserId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [open, documentId]);

  const suggestedUsers = allUsers.filter(
    (user) => user.id !== owner.id,
  );

  async function handleInvite(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Enter the email address of a demo user to share with.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await shareDocument(activeUser.id, documentId, {
        email: trimmedEmail,
        permission: selectedPermission,
      });
      onSharesUpdated(result.shares);
      setSuccessMessage(
        result.updated
          ? `Updated ${result.share.userName} to ${result.share.permission} access.`
          : `Shared with ${result.share.userName} as ${result.share.permission}.`,
      );
      setEmail('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Could not update sharing settings. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(share: ShareEntry, nextPermission: SharePermission) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setUpdatingUserId(share.userId);
    try {
      const result = await shareDocument(activeUser.id, documentId, {
        email: share.userEmail,
        permission: nextPermission,
      });
      onSharesUpdated(result.shares);
      setSuccessMessage(
        `Changed ${share.userName}'s permission to ${nextPermission}.`,
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to update collaborator permission.');
      }
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleRevoke(share: ShareEntry) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setUpdatingUserId(share.userId);
    try {
      const result = await revokeDocumentShare(activeUser.id, documentId, share.userId);
      onSharesUpdated(result.shares);
      setSuccessMessage(`Removed ${share.userName}'s access.`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to remove collaborator access.');
      }
    } finally {
      setUpdatingUserId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share document</DialogTitle>
          <DialogDescription>
            Manage access for <span className="font-medium text-ink">{documentTitle}</span>.
          </DialogDescription>
        </DialogHeader>

        {isOwner ? (
          <form onSubmit={handleInvite} className="space-y-3" noValidate>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="share-email-input" className="sr-only">
                  Collaborator email
                </label>
                <Input
                  id="share-email-input"
                  type="email"
                  placeholder="rahul@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  autoComplete="off"
                />
              </div>
              <div className="sm:w-36">
                <PermissionSelect
                  id="share-permission-select"
                  ariaLabel="Permission level"
                  value={selectedPermission}
                  disabled={submitting}
                  onChange={(next) => setSelectedPermission(next)}
                />
              </div>
            </div>

            {suggestedUsers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span>Available demo account:</span>
                {suggestedUsers.map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => setEmail(candidate.email)}
                    className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-ink transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent cursor-pointer"
                  >
                    {candidate.email}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-subtle">
                Viewers can read and export. Editors can also rename and edit.
              </p>
              <Button type="submit" disabled={submitting}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Saving...' : 'Grant access'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded-lg border border-border bg-surface-muted px-3.5 py-3 text-sm text-ink-muted">
            You have <span className="font-medium text-ink">{permission === 'editor' ? 'editor' : 'view-only'}</span> access. Only the owner ({owner.name}) can invite collaborators, change roles, or remove access.
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-success-border bg-success-bg px-3.5 py-2.5 text-sm text-success-fg"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="mt-6 border-t border-border pt-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
            People with access
          </h3>
          <ul className="space-y-2.5">
            <li className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted/65 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                  {getInitials(owner.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {owner.name}
                    {owner.id === activeUser.id && (
                      <span className="ml-1.5 text-xs font-normal text-ink-subtle">
                        (you)
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-ink-muted">{owner.email}</p>
                </div>
              </div>
              <Badge variant="owner">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Owner
              </Badge>
            </li>

            {shares.map((share) => {
              const busy = updatingUserId === share.userId;
              return (
                <li
                  key={share.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink-muted">
                      {getInitials(share.userName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {share.userName}
                        {share.userId === activeUser.id && (
                          <span className="ml-1.5 text-xs font-normal text-ink-subtle">
                            (you)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {share.userEmail}
                      </p>
                    </div>
                  </div>

                  {isOwner ? (
                    <div className="flex items-center gap-2">
                      <PermissionSelect
                        id={`role-${share.id}`}
                        ariaLabel={`Permission for ${share.userName}`}
                        size="sm"
                        value={share.permission}
                        disabled={busy}
                        onChange={(next) => handleRoleChange(share, next)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        onClick={() => handleRevoke(share)}
                        aria-label={`Remove ${share.userName}'s access`}
                        title="Remove access"
                        className="h-8 w-8 text-ink-muted hover:bg-danger-bg hover:text-danger-fg"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <Badge variant={share.permission === 'editor' ? 'editor' : 'viewer'}>
                      {share.permission === 'editor' ? (
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      )}
                      {share.permission === 'editor' ? 'Editor' : 'Viewer'}
                    </Badge>
                  )}
                </li>
              );
            })}

            {shares.length === 0 && (
              <li className="px-1 py-2 text-xs text-ink-subtle">
                Not shared with any collaborators yet.
              </li>
            )}
          </ul>
        </div>

        <p className="mt-4 text-xs text-ink-subtle">
          Note: Demo sharing uses seeded local accounts only.
        </p>
      </DialogContent>
    </Dialog>
  );
}
