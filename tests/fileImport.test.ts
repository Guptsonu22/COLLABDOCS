import { describe, expect, it } from 'vitest';
import { convertTextToTipTapJson } from '../server/services/fileImport.js';

describe('convertTextToTipTapJson', () => {
  it('converts Markdown headings, emphasis marks, bullet lists, and ordered lists', () => {
    const markdown = [
      '# Main Title',
      '',
      'Intro with **bold**, *italic*, and <u>underlined</u> text.',
      '',
      '## Checklist',
      '- Alpha item',
      '- Beta item',
      '',
      '1. Step one',
      '2. Step two',
    ].join('\n');

    const doc = convertTextToTipTapJson(markdown, '.md');
    expect(doc.type).toBe('doc');
    const blocks = doc.content ?? [];

    expect(blocks[0]).toEqual({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Main Title' }],
    });

    expect(blocks[1]?.content).toContainEqual({
      type: 'text',
      marks: [{ type: 'bold' }],
      text: 'bold',
    });
    expect(blocks[1]?.content).toContainEqual({
      type: 'text',
      marks: [{ type: 'italic' }],
      text: 'italic',
    });
    expect(blocks[1]?.content).toContainEqual({
      type: 'text',
      marks: [{ type: 'underline' }],
      text: 'underlined',
    });

    expect(blocks[2]?.type).toBe('heading');
    expect(blocks[2]?.attrs?.level).toBe(2);
    expect(blocks[3]?.type).toBe('bulletList');
    expect(blocks[3]?.content).toHaveLength(2);
    expect(blocks[4]?.type).toBe('orderedList');
    expect(blocks[4]?.content).toHaveLength(2);
  });

  it('keeps plain text literal without parsing Markdown markers', () => {
    const doc = convertTextToTipTapJson('# Not a heading\n**still literal**', '.txt');
    const firstBlock = doc.content?.[0];
    expect(firstBlock?.type).toBe('paragraph');
    expect(firstBlock?.content?.[0]).toEqual({
      type: 'text',
      text: '# Not a heading',
    });
    expect(firstBlock?.content?.[1]).toEqual({ type: 'hardBreak' });
    expect(firstBlock?.content?.[2]).toEqual({
      type: 'text',
      text: '**still literal**',
    });
  });
});
