import { z } from 'zod';

const markSchema = z.object({
  type: z.enum(['bold', 'italic', 'underline', 'code', 'strike']),
  attrs: z.record(z.unknown()).optional(),
});

// Recursive ProseMirror / TipTap JSON schema bounded in depth by Zod parsing.
export const jsonContentSchema: z.ZodType<Record<string, unknown>> = z.lazy(() =>
  z.object({
    type: z.string().min(1).max(64),
    attrs: z.record(z.unknown()).optional(),
    marks: z.array(markSchema).max(16).optional(),
    text: z.string().max(100_000).optional(),
    content: z.array(jsonContentSchema).max(5_000).optional(),
  }),
);

export const documentContentSchema = z
  .object({
    type: z.literal('doc'),
    content: z.array(jsonContentSchema).max(5_000).optional(),
  })
  .refine((val) => JSON.stringify(val).length <= 1_500_000, {
    message: 'Document content exceeds the maximum allowed size.',
  });

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title cannot be empty.')
    .max(120, 'Document title must be 120 characters or fewer.')
    .default('Untitled Document'),
  contentJson: documentContentSchema.optional(),
  // Accepted only so the handler can explicitly reject mismatched owner spoofing with 403.
  ownerId: z.string().optional(),
  owner_id: z.string().optional(),
});

export const updateDocumentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Document title cannot be empty.')
      .max(120, 'Document title must be 120 characters or fewer.')
      .optional(),
    contentJson: documentContentSchema.optional(),
    ownerId: z.string().optional(),
    owner_id: z.string().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.contentJson !== undefined ||
      data.ownerId !== undefined ||
      data.owner_id !== undefined,
    { message: 'Provide at least a title or contentJson to update.' },
  );

export const shareDocumentSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid collaborator email address.'),
  permission: z.enum(['viewer', 'editor'], {
    errorMap: () => ({ message: 'Permission must be either "viewer" or "editor".' }),
  }),
});

export const importTitleSchema = z
  .string()
  .trim()
  .max(120, 'Document title must be 120 characters or fewer.')
  .optional();
