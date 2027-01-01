import crypto from 'node:crypto';
import type {
  DocumentAccess,
  DocumentDetail,
  DocumentListResponse,
  DocumentSummary,
  JSONContent,
  ShareEntry,
  SharePermission,
} from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import { AppError } from '../middleware/errors.js';
import {
  buildExcerpt,
  countWords,
  EMPTY_DOCUMENT_CONTENT,
  extractPlainText,
} from './contentUtils.js';

interface DocumentRow {
  id: string;
  title: string;
  content_json: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  share_permission: SharePermission | null;
  share_count: number;
  created_at: string;
  updated_at: string;
}

interface ShareRow {
  id: string;
  document_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  permission: SharePermission;
  created_at: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
}

function safeParseContent(raw: string): JSONContent {
  try {
    const parsed = JSON.parse(raw) as JSONContent;
    if (parsed && parsed.type === 'doc') return parsed;
    return EMPTY_DOCUMENT_CONTENT;
  } catch {
    return EMPTY_DOCUMENT_CONTENT;
  }
}

function resolveAccess(row: DocumentRow, userId: string): DocumentAccess | null {
  if (row.owner_id === userId) return 'owner';
  if (row.share_permission === 'editor' || row.share_permission === 'viewer') {
    return row.share_permission;
  }
  return null;
}

function mapShareRow(row: ShareRow): ShareEntry {
  return {
    id: row.id,
    documentId: row.document_id,
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    permission: row.permission,
    createdAt: row.created_at,
  };
}

export class DocumentService {
  constructor(private readonly db: AppDatabase) {}

  private getDocumentRowForUser(docId: string, userId: string): DocumentRow | undefined {
    return this.db
      .prepare(
        `
        SELECT
          d.id,
          d.title,
          d.content_json,
          d.owner_id,
          u.name AS owner_name,
          u.email AS owner_email,
          s.permission AS share_permission,
          (SELECT COUNT(*) FROM document_shares ds WHERE ds.document_id = d.id) AS share_count,
          d.created_at,
          d.updated_at
        FROM documents d
        INNER JOIN users u ON u.id = d.owner_id
        LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = ?
        WHERE d.id = ?
        `,
      )
      .get(userId, docId) as DocumentRow | undefined;
  }

  private getShareRows(docId: string): ShareEntry[] {
    const rows = this.db
      .prepare(
        `
        SELECT
          s.id,
          s.document_id,
          s.user_id,
          u.name AS user_name,
          u.email AS user_email,
          s.permission,
          s.created_at
        FROM document_shares s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.document_id = ?
        ORDER BY lower(u.name) ASC
        `,
      )
      .all(docId) as ShareRow[];

    return rows.map(mapShareRow);
  }

  private toSummary(row: DocumentRow, permission: DocumentAccess): DocumentSummary {
    const content = safeParseContent(row.content_json);
    return {
      id: row.id,
      title: row.title,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      permission,
      excerpt: buildExcerpt(content),
      shareCount: Number(row.share_count ?? 0),
      wordCount: countWords(content),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private toDetail(row: DocumentRow, permission: DocumentAccess): DocumentDetail {
    return {
      id: row.id,
      title: row.title,
      contentJson: safeParseContent(row.content_json),
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      permission,
      shareCount: Number(row.share_count ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      shares: this.getShareRows(row.id),
    };
  }

  listForUser(userId: string, query?: string): DocumentListResponse {
    const normalizedQuery = query?.trim().toLowerCase() ?? '';

    const ownedRows = this.db
      .prepare(
        `
        SELECT
          d.id,
          d.title,
          d.content_json,
          d.owner_id,
          u.name AS owner_name,
          u.email AS owner_email,
          NULL AS share_permission,
          (SELECT COUNT(*) FROM document_shares ds WHERE ds.document_id = d.id) AS share_count,
          d.created_at,
          d.updated_at
        FROM documents d
        INNER JOIN users u ON u.id = d.owner_id
        WHERE d.owner_id = ?
        ORDER BY d.updated_at DESC
        `,
      )
      .all(userId) as DocumentRow[];

    const sharedRows = this.db
      .prepare(
        `
        SELECT
          d.id,
          d.title,
          d.content_json,
          d.owner_id,
          u.name AS owner_name,
          u.email AS owner_email,
          s.permission AS share_permission,
          (SELECT COUNT(*) FROM document_shares ds WHERE ds.document_id = d.id) AS share_count,
          d.created_at,
          d.updated_at
        FROM documents d
        INNER JOIN document_shares s ON s.document_id = d.id AND s.user_id = ?
        INNER JOIN users u ON u.id = d.owner_id
        WHERE d.owner_id != ?
        ORDER BY d.updated_at DESC
        `,
      )
      .all(userId, userId) as DocumentRow[];

    const matchesQuery = (row: DocumentRow): boolean => {
      if (!normalizedQuery) return true;
      if (row.title.toLowerCase().includes(normalizedQuery)) return true;
      if (row.owner_name.toLowerCase().includes(normalizedQuery)) return true;
      if (row.owner_email.toLowerCase().includes(normalizedQuery)) return true;
      // Search extracted prose instead of raw JSON so structural keys never trigger false matches.
      const plainText = extractPlainText(safeParseContent(row.content_json)).toLowerCase();
      return plainText.includes(normalizedQuery);
    };

    return {
      owned: ownedRows.filter(matchesQuery).map((row) => this.toSummary(row, 'owner')),
      shared: sharedRows
        .filter(matchesQuery)
        .map((row) => this.toSummary(row, row.share_permission ?? 'viewer')),
    };
  }

  getById(userId: string, docId: string): DocumentDetail {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const permission = resolveAccess(row, userId);
    if (!permission) {
      throw new AppError(
        403,
        'ACCESS_DENIED',
        'You do not have permission to view this document.',
      );
    }

    return this.toDetail(row, permission);
  }

  create(
    userId: string,
    input: {
      title: string;
      contentJson?: JSONContent;
      ownerId?: string;
      owner_id?: string;
    },
  ): DocumentDetail {
    const requestedOwner = input.ownerId ?? input.owner_id;
    if (requestedOwner !== undefined && requestedOwner !== userId) {
      throw new AppError(
        403,
        'OWNER_MISMATCH',
        'Cannot create a document on behalf of another user.',
      );
    }

    const id = `doc-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const content = input.contentJson ?? EMPTY_DOCUMENT_CONTENT;

    this.db
      .prepare(
        `
        INSERT INTO documents (id, title, content_json, owner_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(id, input.title, JSON.stringify(content), userId, now, now);

    return this.getById(userId, id);
  }

  update(
    userId: string,
    docId: string,
    input: {
      title?: string;
      contentJson?: JSONContent;
      expectedUpdatedAt?: string;
      ownerId?: string;
      owner_id?: string;
    },
  ): DocumentDetail {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const permission = resolveAccess(row, userId);
    if (!permission) {
      throw new AppError(
        403,
        'ACCESS_DENIED',
        'You do not have permission to access this document.',
      );
    }

    if (permission === 'viewer') {
      throw new AppError(
        403,
        'READ_ONLY_ACCESS',
        'Viewers cannot edit this document. Ask the owner for editor access.',
      );
    }

    const requestedOwner = input.ownerId ?? input.owner_id;
    if (requestedOwner !== undefined && requestedOwner !== row.owner_id) {
      throw new AppError(
        403,
        'OWNERSHIP_CHANGE_FORBIDDEN',
        'Document ownership cannot be modified through updates.',
      );
    }

    if (
      input.expectedUpdatedAt !== undefined &&
      input.expectedUpdatedAt !== row.updated_at
    ) {
      throw new AppError(
        409,
        'VERSION_CONFLICT',
        'This document was updated elsewhere. Reload the latest version to avoid overwriting newer edits.',
      );
    }

    const nextTitle = input.title ?? row.title;
    const nextContent =
      input.contentJson !== undefined ? JSON.stringify(input.contentJson) : row.content_json;
    // Guarantee monotonic timestamps so rapid consecutive saves always advance the version token.
    const previousMs = Date.parse(row.updated_at);
    const nextMs = Number.isFinite(previousMs) ? Math.max(Date.now(), previousMs + 1) : Date.now();
    const updatedAt = new Date(nextMs).toISOString();

    const result = input.expectedUpdatedAt !== undefined
      ? this.db
          .prepare(
            `
            UPDATE documents
            SET title = ?, content_json = ?, updated_at = ?
            WHERE id = ? AND updated_at = ?
            `,
          )
          .run(nextTitle, nextContent, updatedAt, docId, input.expectedUpdatedAt)
      : this.db
          .prepare(
            `
            UPDATE documents
            SET title = ?, content_json = ?, updated_at = ?
            WHERE id = ?
            `,
          )
          .run(nextTitle, nextContent, updatedAt, docId);

    if (result.changes === 0) {
      throw new AppError(
        409,
        'VERSION_CONFLICT',
        'This document was updated elsewhere. Reload the latest version to avoid overwriting newer edits.',
      );
    }

    return this.getById(userId, docId);
  }

  remove(userId: string, docId: string): void {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const permission = resolveAccess(row, userId);
    if (permission !== 'owner') {
      throw new AppError(
        403,
        'OWNER_REQUIRED',
        'Only the document owner can delete this document.',
      );
    }

    this.db.prepare(`DELETE FROM documents WHERE id = ?`).run(docId);
  }

  getShares(userId: string, docId: string): {
    owner: { id: string; name: string; email: string };
    shares: ShareEntry[];
  } {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const permission = resolveAccess(row, userId);
    if (!permission) {
      throw new AppError(
        403,
        'ACCESS_DENIED',
        'You do not have permission to view sharing settings for this document.',
      );
    }

    return {
      owner: {
        id: row.owner_id,
        name: row.owner_name,
        email: row.owner_email,
      },
      shares: this.getShareRows(docId),
    };
  }

  share(
    userId: string,
    docId: string,
    input: { email: string; permission: SharePermission },
  ): { share: ShareEntry; shares: ShareEntry[]; updated: boolean } {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    if (row.owner_id !== userId) {
      throw new AppError(
        403,
        'OWNER_REQUIRED',
        'Only the document owner can manage collaborator access.',
      );
    }

    const targetUser = this.db
      .prepare(`SELECT id, name, email FROM users WHERE lower(email) = lower(?)`)
      .get(input.email) as UserRow | undefined;

    if (!targetUser) {
      const availableEmails = (
        this.db.prepare(`SELECT email FROM users ORDER BY email ASC`).all() as Array<{
          email: string;
        }>
      )
        .map((u) => u.email)
        .join(', ');

      throw new AppError(
        404,
        'COLLABORATOR_NOT_FOUND',
        `No demo account found for "${input.email}". Try one of: ${availableEmails}.`,
      );
    }

    if (targetUser.id === row.owner_id) {
      throw new AppError(
        400,
        'CANNOT_SHARE_WITH_OWNER',
        'You already own this document and have full access.',
      );
    }

    const existing = this.db
      .prepare(`SELECT id FROM document_shares WHERE document_id = ? AND user_id = ?`)
      .get(docId, targetUser.id) as { id: string } | undefined;

    const now = new Date().toISOString();
    let shareId: string;
    let updated = false;

    if (existing) {
      shareId = existing.id;
      updated = true;
      this.db
        .prepare(`UPDATE document_shares SET permission = ? WHERE id = ?`)
        .run(input.permission, shareId);
    } else {
      shareId = `share-${crypto.randomUUID()}`;
      this.db
        .prepare(
          `
          INSERT INTO document_shares (id, document_id, user_id, permission, created_at)
          VALUES (?, ?, ?, ?, ?)
          `,
        )
        .run(shareId, docId, targetUser.id, input.permission, now);
    }

    const shares = this.getShareRows(docId);
    const share = shares.find((item) => item.id === shareId)!;
    return { share, shares, updated };
  }

  revokeShare(userId: string, docId: string, targetUserId: string): { shares: ShareEntry[] } {
    const row = this.getDocumentRowForUser(docId, userId);
    if (!row) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    if (row.owner_id !== userId) {
      throw new AppError(
        403,
        'OWNER_REQUIRED',
        'Only the document owner can revoke collaborator access.',
      );
    }

    const result = this.db
      .prepare(`DELETE FROM document_shares WHERE document_id = ? AND user_id = ?`)
      .run(docId, targetUserId);

    if (result.changes === 0) {
      throw new AppError(404, 'SHARE_NOT_FOUND', 'That user does not currently have access.');
    }

    return { shares: this.getShareRows(docId) };
  }
}
