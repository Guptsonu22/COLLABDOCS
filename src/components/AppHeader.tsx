import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';
import type { User } from '@shared/types';
import { cn, getInitials } from '@/lib/utils';

interface AppHeaderProps {
  users: User[];
  activeUser: User | null;
  onSelectUser: (userId: string) => void;
  onGoHome: () => void;
}

export function BrandMark() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="9"
        y="4"
        width="17"
        height="21"
        rx="3"
        fill="#D5E3DF"
        stroke="#1E4D45"
        strokeWidth="1.6"
      />
      <rect
        x="6"
        y="7"
        width="17"
        height="21"
        rx="3"
        fill="#FFFFFF"
        stroke="#1E4D45"
        strokeWidth="1.6"
      />
      <path
        d="M10 13h9M10 17h9M10 21h5.5"
        stroke="#1E4D45"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppHeader({
  users,
  activeUser,
  onSelectUser,
  onGoHome,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg py-1 pr-2 text-left transition-opacity hover:opacity-85 cursor-pointer"
          aria-label="Go to CollabDocs dashboard"
        >
          <BrandMark />
          <div className="flex flex-col leading-none">
            <span className="font-serif text-xl font-medium tracking-tight text-ink">
              CollabDocs
            </span>
            <span className="hidden text-[11px] font-medium text-ink-subtle sm:block">
              Shared workspace
            </span>
          </div>
        </button>

        <div className="flex min-w-0 items-center gap-2.5">
          <span className="hidden shrink-0 rounded-md border border-warn-border bg-warn-bg px-2 py-1 text-[11px] font-medium text-warn-fg md:inline-flex">
            Demo Auth
          </span>

          {users.length > 0 && activeUser && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  id="demo-user-switcher"
                  aria-label={`Switch active demo user. Currently ${activeUser.name} (${activeUser.email})`}
                  className="inline-flex h-10 min-w-0 max-w-[185px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:border-accent sm:max-w-none sm:px-3 cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent"
                  >
                    {getInitials(activeUser.name)}
                  </span>
                  <span className="truncate leading-none">
                    {activeUser.name}
                    <span className="hidden font-normal text-ink-muted sm:inline">
                      {' '}
                      ({activeUser.email})
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-ink-muted"
                  />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-dialog"
                >
                  <DropdownMenu.Label className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Demo accounts (mock auth)
                  </DropdownMenu.Label>
                  {users.map((user) => {
                    const isSelected = user.id === activeUser.id;
                    return (
                      <DropdownMenu.Item
                        key={user.id}
                        onSelect={() => onSelectUser(user.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left outline-none transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-accent-soft text-accent'
                            : 'text-ink hover:bg-surface-muted focus:bg-surface-muted',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                              isSelected
                                ? 'bg-accent text-white'
                                : 'bg-surface-muted text-ink-muted',
                            )}
                          >
                            {getInitials(user.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium leading-tight">
                              {user.name}
                            </p>
                            <p className="truncate text-xs text-ink-muted leading-tight mt-0.5">
                              {user.email}
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                        )}
                      </DropdownMenu.Item>
                    );
                  })}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
      </div>
    </header>
  );
}
