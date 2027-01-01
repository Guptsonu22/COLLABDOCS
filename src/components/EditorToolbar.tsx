import type { Editor } from '@tiptap/react';
import * as React from 'react';
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditorToolbarProps {
  editor: Editor | null;
  disabled: boolean;
}

function getToolbarSnapshot(editor: Editor): string {
  const isBulletList = editor.isActive('bulletList');
  const isOrderedList = editor.isActive('orderedList');
  const isParagraph = editor.isActive('paragraph') && !isBulletList && !isOrderedList;
  return [
    editor.can().undo(),
    editor.can().redo(),
    isParagraph,
    editor.isActive('heading', { level: 1 }),
    editor.isActive('heading', { level: 2 }),
    editor.isActive('bold'),
    editor.isActive('italic'),
    editor.isActive('underline'),
    isBulletList,
    isOrderedList,
  ]
    .map((flag) => (flag ? '1' : '0'))
    .join('');
}

interface ToolbarButtonProps {
  label: string;
  title: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  title,
  shortcut,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      data-toolbar-btn="true"
      aria-label={label}
      aria-pressed={active}
      aria-keyshortcuts={shortcut}
      title={title}
      disabled={disabled}
      onMouseDown={(e) => {
        // Keep focus inside the TipTap editor selection when clicking toolbar buttons.
        e.preventDefault();
      }}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer sm:h-9 sm:min-w-9 disabled:pointer-events-none disabled:opacity-40',
        active
          ? 'border-accent-border bg-accent-soft text-accent font-semibold shadow-2xs ring-1 ring-inset ring-accent/15'
          : 'border-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border min-[420px]:inline-block" />;
}

export function EditorToolbar({ editor, disabled }: EditorToolbarProps) {
  const toolbarRef = React.useRef<HTMLDivElement | null>(null);
  const [snapshot, setSnapshot] = React.useState('');

  // Localize selection/formatting rerenders to the toolbar rather than the whole editor page.
  React.useEffect(() => {
    if (!editor) return;
    const sync = () => {
      const next = getToolbarSnapshot(editor);
      setSnapshot((prev) => (prev === next ? prev : next));
    };
    sync();
    editor.on('selectionUpdate', sync);
    editor.on('transaction', sync);
    return () => {
      editor.off('selectionUpdate', sync);
      editor.off('transaction', sync);
    };
  }, [editor]);

  if (!editor) return null;

  void snapshot;

  const isHeading1 = editor.isActive('heading', { level: 1 });
  const isHeading2 = editor.isActive('heading', { level: 2 });
  const isBulletList = editor.isActive('bulletList');
  const isOrderedList = editor.isActive('orderedList');
  const isParagraph =
    editor.isActive('paragraph') && !isBulletList && !isOrderedList;
  const isBold = editor.isActive('bold');
  const isItalic = editor.isActive('italic');
  const isUnderline = editor.isActive('underline');

  const activeBlockLabel = isHeading1
    ? 'Heading 1'
    : isHeading2
      ? 'Heading 2'
      : isBulletList
        ? 'Bullet list'
        : isOrderedList
          ? 'Numbered list'
          : 'Normal text';

  function handleToolbarKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowLeft' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    const container = toolbarRef.current;
    if (!container) return;

    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[data-toolbar-btn="true"]:not(:disabled)'),
    );
    if (buttons.length === 0) return;

    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex === -1) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % buttons.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = buttons.length - 1;

    buttons[nextIndex]?.focus();
  }

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Document formatting toolbar"
      aria-disabled={disabled}
      onKeyDown={handleToolbarKeyDown}
      className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/75 px-2.5 py-2 sm:px-4"
    >
      <div className="flex flex-wrap items-center gap-0.5">
        <ToolbarButton
          label="Undo"
          title="Undo (Ctrl+Z)"
          shortcut="Control+Z"
          disabled={disabled || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          title="Redo (Ctrl+Y)"
          shortcut="Control+Y"
          disabled={disabled || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Normal text"
          title="Normal paragraph text (Ctrl+Alt+0)"
          shortcut="Control+Alt+0"
          active={isParagraph}
          disabled={disabled}
          onClick={() => editor.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Text</span>
        </ToolbarButton>
        <ToolbarButton
          label="Heading 1"
          title="Heading 1 (Ctrl+Alt+1)"
          shortcut="Control+Alt+1"
          active={isHeading1}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 2"
          title="Heading 2 (Ctrl+Alt+2)"
          shortcut="Control+Alt+2"
          active={isHeading2}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Bold"
          title="Bold (Ctrl+B)"
          shortcut="Control+B"
          active={isBold}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          title="Italic (Ctrl+I)"
          shortcut="Control+I"
          active={isItalic}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          title="Underline (Ctrl+U)"
          shortcut="Control+U"
          active={isUnderline}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Bullet list"
          title="Bullet list (Ctrl+Shift+8)"
          shortcut="Control+Shift+8"
          active={isBulletList}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          title="Numbered list (Ctrl+Shift+7)"
          shortcut="Control+Shift+7"
          active={isOrderedList}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" aria-hidden="true" />
        </ToolbarButton>
      </div>

      <span
        aria-live="polite"
        className="hidden text-[11px] font-medium text-ink-subtle md:inline-flex md:items-center md:gap-1.5"
      >
        {disabled ? 'Read-only' : activeBlockLabel}
      </span>
    </div>
  );
}
