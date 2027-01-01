import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { JSONContent } from '@shared/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(date.getTime())) return 'Unknown';

  const diffSeconds = Math.floor(diffMs / 1000);
  if (diffSeconds < 45) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatClockTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function countContentWords(content: JSONContent | null | undefined): number {
  if (!content) return 0;
  const parts: string[] = [];

  const walk = (node: JSONContent) => {
    if (typeof node.text === 'string') {
      parts.push(node.text);
      return;
    }
    if (node.type === 'hardBreak') {
      parts.push(' ');
      return;
    }
    for (const child of node.content ?? []) {
      walk(child);
      if (
        child.type === 'paragraph' ||
        child.type === 'heading' ||
        child.type === 'listItem'
      ) {
        parts.push(' ');
      }
    }
  };

  walk(content);
  const text = parts.join('').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}
