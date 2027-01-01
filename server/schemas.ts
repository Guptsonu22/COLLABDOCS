import { z } from 'zod';
import { AppError } from './middleware/errors.js';

const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

export const ALLOWED_TIPTAP_NODE_TYPES = [
  'doc',
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'hardBreak',
] as const;

const MAX_CONTENT_DEPTH = 16;
const MAX_CONTENT_NODES = 5_000;
const MAX_CONTENT_JSON_BYTES = 1_500_000;

/**
 * Iterative pre-validation preventing deep recursion stack overflows and
 * oversized collection memory exhaustion before Zod parses contentJson.
 */
export function assertSafeContentBounds(raw: unknown): void {
  if (raw === undefined || raw === null) return;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Document content must be a JSON object.');
  }

  let serializedLength = 0;
  try {
    serializedLength = JSON.stringify(raw).length;
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', 'Document content could not be serialized.');
  }

  if (serializedLength > MAX_CONTENT_JSON_BYTES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Document content exceeds the maximum allowed size.',
    );
  }

  const stack: Array<{ node: unknown; depth: number }> = [{ node: raw, depth: 0 }];
  let nodeCount = 0;

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    nodeCount += 1;

    if (depth > MAX_CONTENT_DEPTH) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Document nesting exceeds the maximum allowed depth (${MAX_CONTENT_DEPTH}).`,
      );
    }

    if (nodeCount > MAX_CONTENT_NODES) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Document exceeds the maximum allowed node count (${MAX_CONTENT_NODES}).`,
      );
    }

    if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
      const content = (node as { content?: unknown }).content;
      if (Array.isArray(content)) {
        for (let i = content.length - 1; i >= 0; i -= 1) {
          stack.push({ node: content[i], depth: depth + 1 });
        }
      }
    }
  }
}

const markSchema = z
  .object({
    type: z.enum(['bold', 'italic', 'underline', 'code', 'strike']),
  })
  .strict();

const nodeAttrsSchema = z
  .object({
    level: z.number().int().min(1).max(6).optional(),
    start: z.number().int().min(1).max(10_000).optional(),
    type: z.enum(['1', 'a', 'A', 'i', 'I']).nullable().optional(),
    tight: z.boolean().optional(),
    language: z.string().max(40).nullable().optional(),
  })
  .strict();

// Constrained ProseMirror / TipTap JSON schema matching registered editor extensions.
export const jsonContentSchema: z.ZodType<Record<string, unknown>> = z.lazy(() =>
  z
    .object({
      type: z.enum(ALLOWED_TIPTAP_NODE_TYPES),
      attrs: nodeAttrsSchema.optional(),
      marks: z.array(markSchema).max(8).optional(),
      text: z.string().max(100_000).optional(),
      content: z.array(jsonContentSchema).max(MAX_CONTENT_NODES).optional(),
    })
    .strict(),
);

export const documentContentSchema = z
  .object({
    type: z.literal('doc'),
    content: z.array(jsonContentSchema).max(MAX_CONTENT_NODES).optional(),
  })
  .strict()
  .refine((val) => JSON.stringify(val).length <= MAX_CONTENT_JSON_BYTES, {
    message: 'Document content exceeds the maximum allowed size.',
  });

const safeTitleSchema = z
  .string()
  .trim()
  .min(1, 'Document title cannot be empty.')
  .max(120, 'Document title must be 120 characters or fewer.')
  .refine((value) => !CONTROL_CHAR_PATTERN.test(value), {
    message: 'Document title cannot contain control characters.',
  });

export const createDocumentSchema = z
  .object({
    title: safeTitleSchema.default('Untitled Document'),
    contentJson: documentContentSchema.optional(),
    // Accepted only so the handler can explicitly reject mismatched owner spoofing with 403.
    ownerId: z.string().max(128).optional(),
    owner_id: z.string().max(128).optional(),
  })
  .strict();

export const updateDocumentSchema = z
  .object({
    title: safeTitleSchema.optional(),
    contentJson: documentContentSchema.optional(),
    expectedUpdatedAt: z
      .string()
      .max(64)
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: 'expectedUpdatedAt must be a valid ISO timestamp.',
      })
      .optional(),
    ownerId: z.string().max(128).optional(),
    owner_id: z.string().max(128).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.contentJson !== undefined ||
      data.ownerId !== undefined ||
      data.owner_id !== undefined,
    { message: 'Provide at least a title or contentJson to update.' },
  );

export const shareDocumentSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, 'Email address is too long.')
      .email('Enter a valid collaborator email address.'),
    permission: z.enum(['viewer', 'editor'], {
      errorMap: () => ({ message: 'Permission must be either "viewer" or "editor".' }),
    }),
  })
  .strict();

export const importTitleSchema = z
  .string()
  .trim()
  .max(120, 'Document title must be 120 characters or fewer.')
  .refine((value) => !CONTROL_CHAR_PATTERN.test(value), {
    message: 'Document title cannot contain control characters.',
  })
  .optional();

export const resourceIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{1,80}$/, 'Invalid identifier format.');

export const searchQuerySchema = z.string().max(200, 'Search query is too long.').optional();
