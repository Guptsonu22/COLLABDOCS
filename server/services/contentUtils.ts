import type { JSONContent } from '../../shared/types.js';

export const EMPTY_DOCUMENT_CONTENT: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

const MAX_TRAVERSAL_NODES = 10_000;

export function extractPlainText(node: JSONContent | null | undefined): string {
  if (!node) return '';

  const output: string[] = [];
  const stack: Array<{ node: JSONContent; afterBlock?: boolean }> = [{ node }];
  let visited = 0;

  while (stack.length > 0 && visited < MAX_TRAVERSAL_NODES) {
    const current = stack.pop()!;
    visited += 1;

    if (current.afterBlock) {
      output.push('\n');
      continue;
    }

    const item = current.node;
    if (typeof item.text === 'string') {
      output.push(item.text);
      continue;
    }

    if (item.type === 'hardBreak') {
      output.push('\n');
      continue;
    }

    const isBlock =
      item.type === 'doc' ||
      item.type === 'paragraph' ||
      item.type === 'heading' ||
      item.type === 'listItem' ||
      item.type === 'bulletList' ||
      item.type === 'orderedList' ||
      item.type === 'blockquote';

    if (isBlock) {
      stack.push({ node: {}, afterBlock: true });
    }

    const children = Array.isArray(item.content) ? item.content : [];
    for (let i = children.length - 1; i >= 0; i -= 1) {
      const child = children[i];
      if (child && typeof child === 'object') {
        stack.push({ node: child });
      }
    }
  }

  return output.join('').replace(/\n{3,}/g, '\n\n').trim();
}

export function buildExcerpt(content: JSONContent, maxLength = 140): string {
  const normalized = extractPlainText(content).replace(/\s+/g, ' ').trim();
  if (!normalized) return 'Empty document';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3).trimEnd()}...`;
}

export function countWords(content: JSONContent): number {
  const normalized = extractPlainText(content).trim();
  if (!normalized) return 0;
  return normalized.split(/\s+/).filter(Boolean).length;
}
