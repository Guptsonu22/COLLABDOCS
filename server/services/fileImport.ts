import path from 'node:path';
import type { JSONContent } from '../../shared/types.js';
import { AppError } from '../middleware/errors.js';

export type SupportedImportExtension = '.txt' | '.md';

const ALLOWED_EXTENSIONS = new Set<SupportedImportExtension>(['.txt', '.md']);

const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/octet-stream',
  '',
]);

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

export interface ParsedImportFile {
  title: string;
  contentJson: JSONContent;
  extension: SupportedImportExtension;
}

const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function hasDisallowedMagicBytes(buffer: Buffer): boolean {
  if (buffer.length >= 4) {
    // Reject PDF, ELF executable, and ZIP/DOCX/JAR archives even if renamed to .txt/.md.
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return true;
    if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
      return true;
    }
    if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
      return true;
    }
  }
  return false;
}

export function validateUploadedFile(
  file: Express.Multer.File | undefined,
  maxUploadBytes: number,
): { extension: SupportedImportExtension; text: string; derivedTitle: string } {
  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please choose a .txt or .md file to upload.');
  }

  const rawName = file.originalname ?? '';
  if (
    rawName.includes('\0') ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    rawName.includes('..') ||
    /[\u0000-\u001F\u007F]/.test(rawName)
  ) {
    throw new AppError(
      400,
      'INVALID_FILENAME',
      'Invalid filename. Remove path separators or special control characters and try again.',
    );
  }

  const originalName = path.basename(rawName).trim();
  const ext = path.extname(originalName).toLowerCase() as SupportedImportExtension;

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      `Unsupported file format "${ext || 'unknown'}". Only .txt and .md files can be imported.`,
    );
  }

  const mime = (file.mimetype ?? '').toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new AppError(
      400,
      'UNSUPPORTED_MIME_TYPE',
      `Unsupported file MIME type "${mime}". Please upload a plain text (.txt) or Markdown (.md) file.`,
    );
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'The selected file is empty. Add some text and try again.');
  }

  if (file.size > maxUploadBytes) {
    const maxKb = Math.round(maxUploadBytes / 1024);
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `Uploaded file exceeds the ${maxKb} KB size limit.`,
    );
  }

  if (file.buffer.includes(0x00) || hasDisallowedMagicBytes(file.buffer)) {
    throw new AppError(
      400,
      'INVALID_TEXT_CONTENT',
      'Binary content detected. Only valid UTF-8 .txt and .md text files are supported.',
    );
  }

  let decoded: string;
  try {
    decoded = utf8Decoder.decode(file.buffer);
  } catch {
    throw new AppError(
      400,
      'INVALID_ENCODING',
      'Could not decode file as UTF-8 text. Save the file using UTF-8 encoding and try again.',
    );
  }

  // Strip UTF-8 BOM if present and normalize line endings.
  const normalized = decoded.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  if (CONTROL_CHAR_PATTERN.test(normalized)) {
    throw new AppError(
      400,
      'INVALID_TEXT_CONTENT',
      'File contains unsupported binary control characters. Only plain UTF-8 text files are allowed.',
    );
  }

  if (!normalized.trim()) {
    throw new AppError(
      400,
      'EMPTY_FILE',
      'The selected file contains only whitespace. Add some text and try again.',
    );
  }

  const baseName = path.basename(originalName, path.extname(originalName));
  const cleanedTitle = baseName
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return {
    extension: ext,
    text: normalized,
    derivedTitle: cleanedTitle || 'Imported Document',
  };
}

/**
 * Parses a restricted, safe subset of inline Markdown into TipTap JSON text nodes.
 * No raw HTML is ever injected into ProseMirror.
 */
function parseInlineMarkdown(line: string): JSONContent[] {
  const nodes: JSONContent[] = [];
  const tokenPattern = /(\*\*([^*]+)\*\*|__([^_]+)__|<u>([^<]+)<\/u>|\*([^*]+)\*|_([^_\s][^_]*?)_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: line.slice(lastIndex, match.index) });
    }

    if (match[2] !== undefined || match[3] !== undefined) {
      nodes.push({
        type: 'text',
        marks: [{ type: 'bold' }],
        text: match[2] ?? match[3],
      });
    } else if (match[4] !== undefined) {
      nodes.push({
        type: 'text',
        marks: [{ type: 'underline' }],
        text: match[4],
      });
    } else if (match[5] !== undefined || match[6] !== undefined) {
      nodes.push({
        type: 'text',
        marks: [{ type: 'italic' }],
        text: match[5] ?? match[6],
      });
    }

    lastIndex = tokenPattern.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push({ type: 'text', text: line.slice(lastIndex) });
  }

  return nodes.length > 0 ? nodes : [];
}

function paragraphFromLines(lines: string[], parseMarkdown: boolean): JSONContent {
  const content: JSONContent[] = [];

  lines.forEach((rawLine, idx) => {
    if (idx > 0) {
      content.push({ type: 'hardBreak' });
    }
    if (parseMarkdown) {
      content.push(...parseInlineMarkdown(rawLine));
    } else if (rawLine.length > 0) {
      content.push({ type: 'text', text: rawLine });
    }
  });

  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function convertTextToTipTapJson(
  text: string,
  extension: SupportedImportExtension,
): JSONContent {
  const isMarkdown = extension === '.md';
  const lines = text.split('\n');
  const blocks: JSONContent[] = [];

  if (!isMarkdown) {
    let buffer: string[] = [];
    const flushPlainParagraph = () => {
      if (buffer.length > 0) {
        blocks.push(paragraphFromLines(buffer, false));
        buffer = [];
      }
    };

    for (const line of lines) {
      if (line.trim() === '') {
        flushPlainParagraph();
      } else {
        buffer.push(line);
      }
    }
    flushPlainParagraph();

    return {
      type: 'doc',
      content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }],
    };
  }

  let index = 0;
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push(paragraphFromLines(paragraphLines, true));
      paragraphLines = [];
    }
  };

  while (index < lines.length) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();

    if (trimmed === '') {
      flushParagraph();
      index += 1;
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      const rawLevel = headingMatch[1]?.length ?? 1;
      const level = rawLevel === 1 ? 1 : 2;
      const headingText = headingMatch[2] ?? '';
      blocks.push({
        type: 'heading',
        attrs: { level },
        content: parseInlineMarkdown(headingText),
      });
      index += 1;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      flushParagraph();
      const items: JSONContent[] = [];
      while (index < lines.length) {
        const listLine = (lines[index] ?? '').trim();
        const itemMatch = /^[-*+]\s+(.+)$/.exec(listLine);
        if (!itemMatch) break;
        items.push({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: parseInlineMarkdown(itemMatch[1] ?? ''),
            },
          ],
        });
        index += 1;
      }
      blocks.push({ type: 'bulletList', content: items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      flushParagraph();
      const items: JSONContent[] = [];
      while (index < lines.length) {
        const listLine = (lines[index] ?? '').trim();
        const itemMatch = /^\d+[.)]\s+(.+)$/.exec(listLine);
        if (!itemMatch) break;
        items.push({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: parseInlineMarkdown(itemMatch[1] ?? ''),
            },
          ],
        });
        index += 1;
      }
      blocks.push({ type: 'orderedList', content: items });
      continue;
    }

    paragraphLines.push(trimmed);
    index += 1;
  }

  flushParagraph();

  return {
    type: 'doc',
    content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }],
  };
}

export function parseImportedFile(
  file: Express.Multer.File | undefined,
  maxUploadBytes: number,
  explicitTitle?: string,
): ParsedImportFile {
  const { extension, text, derivedTitle } = validateUploadedFile(file, maxUploadBytes);
  const contentJson = convertTextToTipTapJson(text, extension);

  return {
    title: explicitTitle?.trim() ? explicitTitle.trim().slice(0, 120) : derivedTitle,
    contentJson,
    extension,
  };
}
