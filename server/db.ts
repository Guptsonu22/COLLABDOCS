import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { JSONContent } from '../shared/types.js';

export type AppDatabase = Database.Database;

export const SEEDED_USERS = [
  {
    id: 'user-sonu',
    name: 'Sonu Kumar',
    email: 'sonu@example.com',
  },
  {
    id: 'user-rahul',
    name: 'Rahul Sharma',
    email: 'rahul@example.com',
  },
] as const;

const SEEDED_DOCS: Array<{
  id: string;
  title: string;
  ownerId: string;
  content: JSONContent;
  shares: Array<{ id: string; userId: string; permission: 'viewer' | 'editor' }>;
  hoursAgo: number;
}> = [
  {
    id: 'doc-q1-roadmap',
    title: 'Q1 Product Roadmap',
    ownerId: 'user-sonu',
    hoursAgo: 2,
    shares: [{ id: 'share-roadmap-rahul', userId: 'user-rahul', permission: 'editor' }],
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Q1 Focus: Shared Team Workspace' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'This brief aligns product and engineering on the ' },
            { type: 'text', marks: [{ type: 'bold' }], text: 'first internal release' },
            { type: 'text', text: ' of CollabDocs. Our priority is ' },
            { type: 'text', marks: [{ type: 'italic' }], text: 'reliable editing and clear permissions' },
            { type: 'text', text: ' before expanding into real-time co-editing.' },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Core milestones' }],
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
                    { type: 'text', marks: [{ type: 'bold' }], text: 'Rich-text editing:' },
                    { type: 'text', text: ' headings, emphasis marks, and structured lists with debounced saving.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'bold' }], text: 'File import:' },
                    { type: 'text', text: ' convert .txt and .md drafts directly into editable documents.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'bold' }], text: 'Access control:' },
                    { type: 'text', text: ' explicit owner, editor, and viewer permissions persisted in SQLite.' },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Next steps' }],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', marks: [{ type: 'underline' }], text: 'Validate viewer restrictions' },
                    { type: 'text', text: ' across both API endpoints and the editor toolbar.' },
                  ],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Run internal feedback sessions with two small teams.' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-design-notes',
    title: 'Editorial Typography & Spacing Guidelines',
    ownerId: 'user-sonu',
    hoursAgo: 18,
    shares: [{ id: 'share-design-rahul', userId: 'user-rahul', permission: 'viewer' }],
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Design Principles' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Documents should feel calm, legible, and free of clutter. Switch to Rahul to verify that viewer access locks the editor and title cleanly.',
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Warm neutral canvas (#F6F5F1) reduces glare during long writing sessions.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Line measure stays around 68 to 74 characters for comfortable reading.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Save and permission states are always visible without interrupting focus.' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-api-checklist',
    title: 'API Review Checklist',
    ownerId: 'user-rahul',
    hoursAgo: 7,
    shares: [{ id: 'share-api-sonu', userId: 'user-sonu', permission: 'viewer' }],
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Backend Readiness Review' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Shared by Rahul with Sonu as a ' },
            { type: 'text', marks: [{ type: 'italic' }], text: 'read-only viewer' },
            { type: 'text', text: '. Reviewers can confirm both Owned and Shared sections immediately on load.' },
          ],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'All mutations validate request payloads with Zod schemas.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Foreign keys and cascade deletes are enabled on SQLite connections.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Health check executes a live database query before reporting ok.' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-weekly-sync',
    title: 'Weekly Sync Draft',
    ownerId: 'user-sonu',
    hoursAgo: 42,
    shares: [],
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Topics for Monday' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Review onboarding friction from file uploads.' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Prioritize document version history vs comments for next cycle.' }],
                },
              ],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'This document is private to Sonu until shared.' }],
        },
      ],
    },
  },
];

export function initDatabase(databasePath: string): AppDatabase {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db);
  seedDatabase(db);

  return db;
}

function runMigrations(db: AppDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      permission TEXT NOT NULL CHECK (permission IN ('viewer', 'editor')),
      created_at TEXT NOT NULL,
      UNIQUE (document_id, user_id),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_documents_owner_updated
      ON documents(owner_id, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_document_shares_user
      ON document_shares(user_id);

    CREATE INDEX IF NOT EXISTS idx_document_shares_document
      ON document_shares(document_id);
  `);
}

function seedDatabase(db: AppDatabase): void {
  const now = Date.now();
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email, created_at)
    VALUES (@id, @name, @email, @createdAt)
  `);

  const hasSeededDocs = db
    .prepare(`SELECT value FROM app_meta WHERE key = 'seed_completed'`)
    .get() as { value: string } | undefined;

  const insertDoc = db.prepare(`
    INSERT OR IGNORE INTO documents (id, title, content_json, owner_id, created_at, updated_at)
    VALUES (@id, @title, @contentJson, @ownerId, @createdAt, @updatedAt)
  `);

  const insertShare = db.prepare(`
    INSERT OR IGNORE INTO document_shares (id, document_id, user_id, permission, created_at)
    VALUES (@id, @documentId, @userId, @permission, @createdAt)
  `);

  const setMeta = db.prepare(`
    INSERT OR REPLACE INTO app_meta (key, value)
    VALUES ('seed_completed', '1')
  `);

  const seedTx = db.transaction(() => {
    const userCreatedAt = new Date(now - 72 * 3600 * 1000).toISOString();
    for (const user of SEEDED_USERS) {
      insertUser.run({
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: userCreatedAt,
      });
    }

    if (!hasSeededDocs) {
      for (const doc of SEEDED_DOCS) {
        const timestamp = new Date(now - doc.hoursAgo * 3600 * 1000).toISOString();
        insertDoc.run({
          id: doc.id,
          title: doc.title,
          contentJson: JSON.stringify(doc.content),
          ownerId: doc.ownerId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });

        for (const share of doc.shares) {
          insertShare.run({
            id: share.id,
            documentId: doc.id,
            userId: share.userId,
            permission: share.permission,
            createdAt: timestamp,
          });
        }
      }
      setMeta.run();
    }
  });

  seedTx();
}
