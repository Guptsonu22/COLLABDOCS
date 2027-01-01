import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, fetchDocument } from '../src/lib/api.js';
import { tipTapJsonToMarkdown } from '../src/lib/markdownExport.js';
import {
  countContentWords,
  formatClockTime,
  formatRelativeTime,
  getInitials,
} from '../src/lib/utils.js';

describe('Frontend utilities & API client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes initials, relative times, clock times, and word counts accurately', () => {
    expect(getInitials('Sonu Kumar')).toBe('SK');
    expect(getInitials('Single')).toBe('S');

    const now = Date.now();
    expect(formatRelativeTime(new Date(now - 10_000).toISOString())).toBe('Just now');
    expect(formatRelativeTime(new Date(now - 5 * 60_000).toISOString())).toBe('5m ago');
    expect(formatRelativeTime(new Date(now - 3 * 3600_000).toISOString())).toBe('3h ago');
    expect(formatRelativeTime(new Date(now - 26 * 3600_000).toISOString())).toBe('Yesterday');
    expect(formatRelativeTime('invalid-date')).toBe('Unknown');
    expect(formatClockTime('invalid-date')).toBe('');

    expect(countContentWords(null)).toBe(0);
    expect(countContentWords({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe(0);
    expect(
      countContentWords({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Two words' }],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', marks: [{ type: 'bold' }], text: 'Three' },
                      { type: 'hardBreak' },
                      { type: 'text', text: 'more here' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toBe(5);
  });

  it('exports TipTap rich-text JSON to clean Markdown', () => {
    const md = tipTapJsonToMarkdown({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Title' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', marks: [{ type: 'bold' }], text: 'Bold' },
            { type: 'text', text: ' ' },
            { type: 'text', marks: [{ type: 'italic' }], text: 'Italic' },
            { type: 'text', text: ' ' },
            { type: 'text', marks: [{ type: 'underline' }], text: 'Under' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bullet' }] }],
            },
          ],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First' }] }],
            },
          ],
        },
      ],
    });

    expect(md).toBe('# Title\n\n**Bold** *Italic* <u>Under</u>\n\n- Bullet\n\n1. First\n');
  });

  it('parses structured API errors and handles non-JSON gateway errors safely', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({
          error: {
            code: 'READ_ONLY_ACCESS',
            message: 'Viewers cannot edit this document.',
          },
        }),
      }),
    );

    await expect(fetchDocument('user-rahul', 'doc-design-notes')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 403,
      code: 'READ_ONLY_ACCESS',
      message: 'Viewers cannot edit this document.',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      }),
    );

    await expect(fetchDocument('user-sonu', 'doc-q1-roadmap')).rejects.toThrow(
      ApiClientError,
    );
  });
});
