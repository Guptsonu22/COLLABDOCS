import type { JSONContent } from '@shared/types';

function renderInline(nodes: JSONContent[] | undefined): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\n';
      let text = node.text ?? '';
      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') text = `**${text}**`;
        if (mark.type === 'italic') text = `*${text}*`;
        if (mark.type === 'underline') text = `<u>${text}</u>`;
        if (mark.type === 'strike') text = `~~${text}~~`;
        if (mark.type === 'code') text = `\`${text}\``;
      }
      return text;
    })
    .join('');
}

export function tipTapJsonToMarkdown(content: JSONContent): string {
  const blocks = content.content ?? [];
  const output: string[] = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      const level = Number(block.attrs?.level ?? 1);
      const hashes = '#'.repeat(Math.max(1, Math.min(6, level)));
      output.push(`${hashes} ${renderInline(block.content)}`);
    } else if (block.type === 'paragraph') {
      output.push(renderInline(block.content));
    } else if (block.type === 'bulletList') {
      const items = (block.content ?? []).map((item) => {
        const para = item.content?.[0];
        return `- ${renderInline(para?.content)}`;
      });
      output.push(items.join('\n'));
    } else if (block.type === 'orderedList') {
      const items = (block.content ?? []).map((item, idx) => {
        const para = item.content?.[0];
        return `${idx + 1}. ${renderInline(para?.content)}`;
      });
      output.push(items.join('\n'));
    }
  }

  return `${output.join('\n\n').trim()}\n`;
}

export function downloadMarkdownFile(title: string, content: JSONContent): void {
  const markdown = tipTapJsonToMarkdown(content);
  const safeName =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document';
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
