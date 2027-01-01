import type { JSONContent } from '../../shared/types.js';

export const EMPTY_DOCUMENT_CONTENT: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

export function extractPlainText(node: JSONContent | null | undefined): string {
  if (!node) return '';

  if (typeof node.text === 'string') {
    return node.text;
  }

  if (node.type === 'hardBreak') {
    return '\n';
  }

  const children = Array.isArray(node.content) ? node.content : [];
  const parts = children.map((child) => extractPlainText(child));

  const isBlock =
    node.type === 'doc' ||
    node.type === 'paragraph' ||
    node.type === 'heading' ||
    node.type === 'listItem' ||
    node.type === 'bulletList' ||
    node.type === 'orderedList' ||
    node.type === 'blockquote';

  if (isBlock) {
    return parts.filter(Boolean).join('\n');
  }

  return parts.join('');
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
