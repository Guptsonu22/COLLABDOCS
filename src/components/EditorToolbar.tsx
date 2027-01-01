import type { Editor } from '@tiptap/react';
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

interface ToolbarButtonProps {
  label: string;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  title,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={title}
      disabled={disabled}
      onMouseDown={(e) => {
        // Keep focus inside the TipTap editor selection when clicking toolbar buttons.
        e.preventDefault();
      }}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border border-transparent px-2 text-xs font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-40',
        active
          ? 'border-accent-border bg-accent-soft text-accent'
          : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />;
}

export function EditorToolbar({ editor, disabled }: EditorToolbarProps) {
  if (!editor) return null;

  const isDisabled = disabled;

  return (
    <div
      role="toolbar"
      aria-label="Document formatting toolbar"
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-canvas/70 px-3 py-2 sm:px-4"
    >
      <ToolbarButton
        label="Undo"
        title="Undo (Ctrl+Z)"
        disabled={isDisabled || !editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Redo"
        title="Redo (Ctrl+Y)"
        disabled={isDisabled || !editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <Divider />

      <ToolbarButton
        label="Normal text"
        title="Normal paragraph text"
        active={
          editor.isActive('paragraph') &&
          !editor.isActive('bulletList') &&
          !editor.isActive('orderedList')
        }
        disabled={isDisabled}
        onClick={() => editor.chain().focus().setParagraph().run()}
      >
        <Pilcrow className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Text</span>
      </ToolbarButton>
      <ToolbarButton
        label="Heading 1"
        title="Heading 1"
        active={editor.isActive('heading', { level: 1 })}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Heading 2"
        title="Heading 2"
        active={editor.isActive('heading', { level: 2 })}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <Divider />

      <ToolbarButton
        label="Bold"
        title="Bold (Ctrl+B)"
        active={editor.isActive('bold')}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        title="Italic (Ctrl+I)"
        active={editor.isActive('italic')}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        title="Underline (Ctrl+U)"
        active={editor.isActive('underline')}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <Divider />

      <ToolbarButton
        label="Bullet list"
        title="Bullet list"
        active={editor.isActive('bulletList')}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        title="Numbered list"
        active={editor.isActive('orderedList')}
        disabled={isDisabled}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
    </div>
  );
}
