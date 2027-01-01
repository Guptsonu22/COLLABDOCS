import * as React from 'react';
import { AlertCircle, FileText, Upload } from 'lucide-react';
import type { DocumentDetail } from '@shared/types';
import { ApiClientError, importDocumentFile } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

const MAX_UPLOAD_BYTES = 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.txt', '.md'];

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeUserId: string;
  onImported: (document: DocumentDetail) => void;
}

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx < 0) return '';
  return filename.slice(idx).toLowerCase();
}

function suggestTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function UploadDialog({
  open,
  onOpenChange,
  activeUserId,
  onImported,
}: UploadDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [customTitle, setCustomTitle] = React.useState('');
  const [isDragging, setIsDragging] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setCustomTitle('');
      setIsDragging(false);
      setErrorMessage(null);
    }
  }, [open]);

  function handleCandidateFile(file: File | undefined) {
    setErrorMessage(null);
    if (!file) return;

    const ext = getExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setSelectedFile(null);
      setErrorMessage(
        `Unsupported file type "${ext || 'unknown'}". Upload a .txt or .md file.`,
      );
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setErrorMessage('The selected file is empty. Choose a file with text content.');
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setSelectedFile(null);
      setErrorMessage('File is larger than the 1 MB limit.');
      return;
    }

    setSelectedFile(file);
    setCustomTitle(suggestTitleFromFilename(file.name));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Choose a .txt or .md file before importing.');
      return;
    }

    setUploading(true);
    setErrorMessage(null);
    try {
      const { document } = await importDocumentFile(
        activeUserId,
        selectedFile,
        customTitle.trim() || undefined,
      );
      onImported(document);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to import file. Please try again.');
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import document from file</DialogTitle>
          <DialogDescription>
            Turn a local <span className="font-mono text-xs text-ink">.txt</span> or{' '}
            <span className="font-mono text-xs text-ink">.md</span> file into an editable
            CollabDocs document (maximum size 1 MB).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleCandidateFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition-colors',
              isDragging
                ? 'border-accent bg-accent-soft'
                : 'border-border-strong bg-canvas/65 hover:border-accent/60',
            )}
          >
            <input
              ref={fileInputRef}
              id="document-upload-input"
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="sr-only"
              onChange={(e) => {
                handleCandidateFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {selectedFile ? (
              <div className="flex flex-col items-center gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="max-w-full truncate px-2 text-sm font-medium text-ink" title={selectedFile.name}>
                  {selectedFile.name}
                </p>
                <p className="text-xs text-ink-muted">
                  {(selectedFile.size / 1024).toFixed(1)} KB ready to import
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  Choose a different file
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-sm font-medium text-ink">
                  Drag and drop a file here
                </p>
                <p className="text-xs text-ink-muted">
                  Supported formats: .txt and .md (UTF-8 text, up to 1 MB)
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-1"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Browse files
                </Button>
              </div>
            )}
          </div>

          {selectedFile && (
            <div className="space-y-1.5">
              <label
                htmlFor="import-title-input"
                className="text-xs font-medium text-ink-muted"
              >
                Document title
              </label>
              <Input
                id="import-title-input"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                maxLength={120}
                placeholder="Imported document title"
                disabled={uploading}
              />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!selectedFile || uploading}>
              {uploading ? 'Importing...' : 'Import as document'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
