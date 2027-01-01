import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { initDatabase, type AppDatabase } from '../server/db.js';

const SONU_ID = 'user-sonu';
const RAHUL_ID = 'user-rahul';
const MAX_UPLOAD_BYTES = 1024 * 64; // 64 KB for fast oversized-upload test

describe('CollabDocs API integration', () => {
  let tempDir: string;
  let dbPath: string;
  let db: AppDatabase;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabdocs-test-'));
    dbPath = path.join(tempDir, 'test.sqlite');
    db = initDatabase(dbPath);
    app = createApp({ db, maxUploadBytes: MAX_UPLOAD_BYTES });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('reports healthy status with live SQLite connectivity', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('returns seeded demo accounts and requires demo user header on document routes', async () => {
    const usersRes = await request(app).get('/api/users');
    expect(usersRes.status).toBe(200);
    const emails = usersRes.body.users.map((u: { email: string }) => u.email);
    expect(emails).toContain('sonu@example.com');
    expect(emails).toContain('rahul@example.com');

    const unauthRes = await request(app).get('/api/documents');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('DEMO_USER_REQUIRED');
  });

  it('creates, persists, and retrieves rich-text documents across database reopen', async () => {
    const richContent = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Quarterly Launch Plan' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', marks: [{ type: 'bold' }], text: 'Bold' },
            { type: 'text', text: ' ' },
            { type: 'text', marks: [{ type: 'italic' }], text: 'Italic' },
            { type: 'text', text: ' ' },
            { type: 'text', marks: [{ type: 'underline' }], text: 'Underline' },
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
                  content: [{ type: 'text', text: 'UniqueSearchTokenAlpha' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const createRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Launch Brief',
        contentJson: richContent,
      });

    expect(createRes.status).toBe(201);
    const createdId = createRes.body.document.id as string;
    expect(createRes.body.document.ownerId).toBe(SONU_ID);
    expect(createRes.body.document.permission).toBe('owner');

    // Close and reopen SQLite file to verify true disk persistence.
    db.close();
    db = initDatabase(dbPath);
    app = createApp({ db, maxUploadBytes: MAX_UPLOAD_BYTES });

    const fetchRes = await request(app)
      .get(`/api/documents/${createdId}`)
      .set('X-Demo-User-Id', SONU_ID);

    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body.document.title).toBe('Launch Brief');
    expect(fetchRes.body.document.contentJson).toEqual(richContent);

    // Verify search finds body prose without matching TipTap JSON structural keys.
    const foundRes = await request(app)
      .get('/api/documents?q=UniqueSearchTokenAlpha')
      .set('X-Demo-User-Id', SONU_ID);
    expect(foundRes.body.owned.some((d: { id: string }) => d.id === createdId)).toBe(true);

    const noFalseKeyMatch = await request(app)
      .get('/api/documents?q=bulletList')
      .set('X-Demo-User-Id', SONU_ID);
    expect(noFalseKeyMatch.body.owned.some((d: { id: string }) => d.id === createdId)).toBe(
      false,
    );
  });

  it('rejects client-spoofed ownerId on document creation', async () => {
    const res = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Spoofed Owner Doc',
        ownerId: RAHUL_ID,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('OWNER_MISMATCH');
  });

  it('enforces sharing permissions for viewer, editor, non-collaborator, and owner', async () => {
    // 1. Sonu creates a private document.
    const createRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Permission Matrix',
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Original draft' }],
            },
          ],
        },
      });
    const docId = createRes.body.document.id as string;

    // 2. Rahul has no access initially.
    const initialRahulGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(initialRahulGet.status).toBe(403);

    // 3. Sonu shares with Rahul as viewer.
    const viewerShareRes = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'viewer' });
    expect(viewerShareRes.status).toBe(201);
    expect(viewerShareRes.body.share.permission).toBe('viewer');

    // Rahul sees it in "shared" and not in "owned".
    const rahulList = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(rahulList.body.owned.some((d: { id: string }) => d.id === docId)).toBe(false);
    expect(rahulList.body.shared.some((d: { id: string; permission: string }) => d.id === docId && d.permission === 'viewer')).toBe(true);

    // Viewer CAN read, CANNOT edit, CANNOT delete, CANNOT re-share.
    const rahulRead = await request(app)
      .get(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(rahulRead.status).toBe(200);
    expect(rahulRead.body.document.permission).toBe('viewer');

    const viewerEditAttempt = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ title: 'Should Fail' });
    expect(viewerEditAttempt.status).toBe(403);
    expect(viewerEditAttempt.body.error.code).toBe('READ_ONLY_ACCESS');

    const viewerDeleteAttempt = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(viewerDeleteAttempt.status).toBe(403);

    const viewerShareAttempt = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ email: 'sonu@example.com', permission: 'viewer' });
    expect(viewerShareAttempt.status).toBe(403);

    // 4. Sonu upgrades Rahul to editor.
    const editorShareRes = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'editor' });
    expect(editorShareRes.status).toBe(200);
    expect(editorShareRes.body.updated).toBe(true);
    expect(editorShareRes.body.share.permission).toBe('editor');

    // Editor CAN edit content and title.
    const updatedContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Updated by editor Rahul' }],
        },
      ],
    };
    const editorEdit = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ title: 'Permission Matrix v2', contentJson: updatedContent });
    expect(editorEdit.status).toBe(200);
    expect(editorEdit.body.document.title).toBe('Permission Matrix v2');
    expect(editorEdit.body.document.contentJson).toEqual(updatedContent);

    // Editor CANNOT change ownership or delete or manage shares.
    const ownershipAttempt = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ ownerId: RAHUL_ID });
    expect(ownershipAttempt.status).toBe(403);
    expect(ownershipAttempt.body.error.code).toBe('OWNERSHIP_CHANGE_FORBIDDEN');

    const editorDeleteAttempt = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(editorDeleteAttempt.status).toBe(403);

    // 5. Sonu revokes Rahul's access -> Rahul gets 403 again.
    const revokeRes = await request(app)
      .delete(`/api/documents/${docId}/shares/${RAHUL_ID}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(revokeRes.status).toBe(200);

    const revokedRead = await request(app)
      .get(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(revokedRead.status).toBe(403);

    // 6. Owner deletes document -> 404 on subsequent fetch.
    const deleteRes = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(deleteRes.status).toBe(200);

    const afterDelete = await request(app)
      .get(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(afterDelete.status).toBe(404);
  });

  it('validates share requests cleanly', async () => {
    const createRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Validation Doc' });
    const docId = createRes.body.document.id as string;

    const selfShare = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'sonu@example.com', permission: 'editor' });
    expect(selfShare.status).toBe(400);

    const unknownUser = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'nobody@example.com', permission: 'viewer' });
    expect(unknownUser.status).toBe(404);

    const badEmail = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'not-an-email', permission: 'viewer' });
    expect(badEmail.status).toBe(400);
  });

  it('imports .md and .txt files and rejects unsupported, empty, binary, and oversized uploads', async () => {
    const mdBuffer = Buffer.from(
      '# Team Notes\n\nThis has **bold** and *italic* text.\n\n- First bullet\n- Second bullet\n',
      'utf-8',
    );
    const mdRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', mdBuffer, { filename: 'team_notes-q1.md', contentType: 'text/markdown' });

    expect(mdRes.status).toBe(201);
    expect(mdRes.body.document.title).toBe('team notes q1');
    expect(mdRes.body.importedFormat).toBe('.md');
    expect(mdRes.body.document.contentJson.content[0].type).toBe('heading');
    expect(mdRes.body.document.contentJson.content[2].type).toBe('bulletList');

    const txtRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('Plain text *stays literal*\n\nSecond paragraph.', 'utf-8'), {
        filename: 'meeting.txt',
        contentType: 'text/plain',
      });
    expect(txtRes.status).toBe(201);
    expect(txtRes.body.document.title).toBe('meeting');

    const exeRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('MZfakeexe', 'utf-8'), {
        filename: 'malware.exe',
        contentType: 'application/octet-stream',
      });
    expect(exeRes.status).toBe(400);
    expect(exeRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const emptyRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('   \n  ', 'utf-8'), {
        filename: 'empty.txt',
        contentType: 'text/plain',
      });
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error.code).toBe('EMPTY_FILE');

    const binaryRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from([0x61, 0x00, 0x62]), {
        filename: 'disguised.txt',
        contentType: 'text/plain',
      });
    expect(binaryRes.status).toBe(400);
    expect(binaryRes.body.error.code).toBe('INVALID_TEXT_CONTENT');

    const oversizedRes = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.alloc(MAX_UPLOAD_BYTES + 100, 'a'), {
        filename: 'huge.txt',
        contentType: 'text/plain',
      });
    expect(oversizedRes.status).toBe(413);
  });
});
