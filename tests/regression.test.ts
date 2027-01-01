import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { initDatabase, type AppDatabase } from '../server/db.js';
import { convertTextToTipTapJson } from '../server/services/fileImport.js';

const SONU_ID = 'user-sonu';
const RAHUL_ID = 'user-rahul';
const MAX_UPLOAD_BYTES = 1024 * 64;

describe('CollabDocs regression & edge cases', () => {
  let tempDir: string;
  let dbPath: string;
  let db: AppDatabase;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabdocs-reg-'));
    dbPath = path.join(tempDir, 'reg.sqlite');
    db = initDatabase(dbPath);
    app = createApp({ db, maxUploadBytes: MAX_UPLOAD_BYTES });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('validates empty, whitespace, over-length titles and empty PATCH payloads', async () => {
    const emptyTitle = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: '' });
    expect(emptyTitle.status).toBe(400);

    const spacesTitle = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: '    ' });
    expect(spacesTitle.status).toBe(400);

    const longTitle = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'T'.repeat(121) });
    expect(longTitle.status).toBe(400);

    const emptyPatch = await request(app)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({});
    expect(emptyPatch.status).toBe(400);

    const badPatchTitle = await request(app)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: '   ' });
    expect(badPatchTitle.status).toBe(400);

    const longPatchTitle = await request(app)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Z'.repeat(121) });
    expect(longPatchTitle.status).toBe(400);
  });

  it('preserves contentJson when renaming only title and handles 404 across document routes', async () => {
    const original = await request(app)
      .get('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID);
    expect(original.status).toBe(200);

    const renamed = await request(app)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Renamed Weekly Sync' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.document.title).toBe('Renamed Weekly Sync');
    expect(renamed.body.document.contentJson).toEqual(original.body.document.contentJson);

    const missingId = 'doc-does-not-exist-123';
    const checks = await Promise.all([
      request(app).get(`/api/documents/${missingId}`).set('X-Demo-User-Id', SONU_ID),
      request(app)
        .patch(`/api/documents/${missingId}`)
        .set('X-Demo-User-Id', SONU_ID)
        .send({ title: 'Nope' }),
      request(app).delete(`/api/documents/${missingId}`).set('X-Demo-User-Id', SONU_ID),
      request(app).get(`/api/documents/${missingId}/shares`).set('X-Demo-User-Id', SONU_ID),
      request(app)
        .post(`/api/documents/${missingId}/share`)
        .set('X-Demo-User-Id', SONU_ID)
        .send({ email: 'rahul@example.com', permission: 'viewer' }),
      request(app)
        .delete(`/api/documents/${missingId}/shares/${RAHUL_ID}`)
        .set('X-Demo-User-Id', SONU_ID),
    ]);
    for (const res of checks) {
      expect(res.status).toBe(404);
    }
  });

  it('rejects snake_case owner_id spoofing and enforces case-insensitive email identity & sharing', async () => {
    const createSpoof = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Snake Spoof', owner_id: RAHUL_ID });
    expect(createSpoof.status).toBe(403);
    expect(createSpoof.body.error.code).toBe('OWNER_MISMATCH');

    const patchSpoof = await request(app)
      .patch('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ owner_id: RAHUL_ID });
    expect(patchSpoof.status).toBe(403);
    expect(patchSpoof.body.error.code).toBe('OWNERSHIP_CHANGE_FORBIDDEN');

    // Case-insensitive email header works cleanly.
    const emailAuthList = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Email', 'SONU@EXAMPLE.COM');
    expect(emailAuthList.status).toBe(200);
    expect(emailAuthList.body.owned.some((d: { id: string }) => d.id === 'doc-weekly-sync')).toBe(
      true,
    );

    // Private document never appears in another user's list.
    const rahulList = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(rahulList.body.owned.some((d: { id: string }) => d.id === 'doc-weekly-sync')).toBe(
      false,
    );
    expect(rahulList.body.shared.some((d: { id: string }) => d.id === 'doc-weekly-sync')).toBe(
      false,
    );

    // Case-insensitive share email works; editor cannot revoke shares or invite others.
    const shareRes = await request(app)
      .post('/api/documents/doc-weekly-sync/share')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'RAHUL@EXAMPLE.COM', permission: 'editor' });
    expect(shareRes.status).toBe(201);

    const editorRevoke = await request(app)
      .delete(`/api/documents/doc-weekly-sync/shares/${RAHUL_ID}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(editorRevoke.status).toBe(403);
    expect(editorRevoke.body.error.code).toBe('OWNER_REQUIRED');

    const editorShare = await request(app)
      .post('/api/documents/doc-weekly-sync/share')
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ email: 'sonu@example.com', permission: 'viewer' });
    expect(editorShare.status).toBe(403);
    expect(editorShare.body.error.code).toBe('OWNER_REQUIRED');
  });

  it('cascades share deletion and does not resurrect deleted starter docs after restart', async () => {
    const shareCountBefore = db
      .prepare('SELECT COUNT(*) as c FROM document_shares WHERE document_id = ?')
      .get('doc-q1-roadmap') as { c: number };
    expect(shareCountBefore.c).toBe(1);

    const delRes = await request(app)
      .delete('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID);
    expect(delRes.status).toBe(200);

    const shareCountAfter = db
      .prepare('SELECT COUNT(*) as c FROM document_shares WHERE document_id = ?')
      .get('doc-q1-roadmap') as { c: number };
    expect(shareCountAfter.c).toBe(0);

    // Reopen database to simulate full server restart.
    db.close();
    db = initDatabase(dbPath);
    app = createApp({ db, maxUploadBytes: MAX_UPLOAD_BYTES });

    const fetchDeleted = await request(app)
      .get('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID);
    expect(fetchDeleted.status).toBe(404);
  });

  it('persists sharing permissions and rich-text formatting across server restarts', async () => {
    const created = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Restart Survival Doc',
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'heading',
              attrs: { level: 2 },
              content: [{ type: 'text', text: 'Persisted Heading' }],
            },
            {
              type: 'orderedList',
              attrs: { start: 1, type: null },
              content: [
                {
                  type: 'listItem',
                  content: [
                    {
                      type: 'paragraph',
                      content: [
                        { type: 'text', marks: [{ type: 'bold' }], text: 'Bold' },
                        { type: 'text', text: ' and ' },
                        { type: 'text', marks: [{ type: 'underline' }], text: 'underlined' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      });
    const docId = created.body.document.id as string;

    const shareViewer = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'viewer' });
    expect(shareViewer.status).toBe(201);

    // Restart SQLite & Express.
    db.close();
    db = initDatabase(dbPath);
    app = createApp({ db, maxUploadBytes: MAX_UPLOAD_BYTES });

    // Viewer permission persisted across restart.
    const rahulGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(rahulGet.status).toBe(200);
    expect(rahulGet.body.document.permission).toBe('viewer');
    expect(rahulGet.body.document.contentJson.content[0].attrs.level).toBe(2);
    expect(rahulGet.body.document.contentJson.content[1].attrs).toEqual({
      start: 1,
      type: null,
    });

    const rahulEdit = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ title: 'Should Stay Blocked' });
    expect(rahulEdit.status).toBe(403);
  });

  it('rejects invalid UTF-8, missing files, .docx, double extensions, and handles BOM/CRLF/malformed Markdown', async () => {
    const missingFile = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID);
    expect(missingFile.status).toBe(400);
    expect(missingFile.body.error.code).toBe('FILE_REQUIRED');

    const invalidUtf8 = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from([0x80, 0x81, 0xfe, 0xff]), {
        filename: 'broken.txt',
        contentType: 'text/plain',
      });
    expect(invalidUtf8.status).toBe(400);
    expect(invalidUtf8.body.error.code).toBe('INVALID_ENCODING');

    const docxUpload = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('not really docx', 'utf-8'), {
        filename: 'spec.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    expect(docxUpload.status).toBe(400);
    expect(docxUpload.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const doubleExt = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('fake', 'utf-8'), {
        filename: 'notes.md.exe',
        contentType: 'application/octet-stream',
      });
    expect(doubleExt.status).toBe(400);
    expect(doubleExt.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const bomAndCrlf = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('\uFEFF# Heading\r\n\r\nLine A\r\nLine B\r\n', 'utf-8'), {
        filename: 'windows-bom.md',
        contentType: 'text/markdown',
      });
    expect(bomAndCrlf.status).toBe(201);
    expect(bomAndCrlf.body.document.contentJson.content[0]).toEqual({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Heading' }],
    });

    const badTitleOverride = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .field('title', 'Bad\nTitle')
      .attach('file', Buffer.from('hello world', 'utf-8'), {
        filename: 'ok.txt',
        contentType: 'text/plain',
      });
    expect(badTitleOverride.status).toBe(400);

    // Malformed / unclosed Markdown stays inert text without throwing.
    const malformed = convertTextToTipTapJson(
      '**unclosed bold\n\n*unclosed italic\n\n<u>unclosed tag',
      '.md',
    );
    expect(malformed.type).toBe('doc');
    expect(malformed.content).toHaveLength(3);
  });

  it('prevents stale overwrites with optimistic concurrency (409 VERSION_CONFLICT) and monotonic timestamps', async () => {
    const initial = await request(app)
      .get('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID);
    const v1UpdatedAt = initial.body.document.updatedAt as string;

    // Sonu saves a newer edit (v2).
    const sonuSave = await request(app)
      .patch('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Q1 Roadmap v2',
        expectedUpdatedAt: v1UpdatedAt,
      });
    expect(sonuSave.status).toBe(200);
    const v2UpdatedAt = sonuSave.body.document.updatedAt as string;
    expect(Date.parse(v2UpdatedAt)).toBeGreaterThan(Date.parse(v1UpdatedAt));

    // Rahul (editor) attempts to save using stale v1 timestamp -> 409 conflict.
    const staleRahulSave = await request(app)
      .patch('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({
        title: 'Stale Overwrite Attempt',
        expectedUpdatedAt: v1UpdatedAt,
      });
    expect(staleRahulSave.status).toBe(409);
    expect(staleRahulSave.body.error.code).toBe('VERSION_CONFLICT');

    // Confirm Sonu's v2 title was NOT overwritten.
    const check = await request(app)
      .get('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID);
    expect(check.body.document.title).toBe('Q1 Roadmap v2');

    // Rahul retries with latest v2 token -> succeeds (v3).
    const freshRahulSave = await request(app)
      .patch('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({
        title: 'Q1 Roadmap v3',
        expectedUpdatedAt: v2UpdatedAt,
      });
    expect(freshRahulSave.status).toBe(200);
    expect(freshRahulSave.body.document.title).toBe('Q1 Roadmap v3');
  });

  it('rejects non-JSON request bodies with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const postText = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .set('Content-Type', 'text/plain')
      .send('title=oops');
    expect(postText.status).toBe(415);
    expect(postText.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

    const patchText = await request(app)
      .patch('/api/documents/doc-q1-roadmap')
      .set('X-Demo-User-Id', SONU_ID)
      .set('Content-Type', 'text/plain')
      .send('hello');
    expect(patchText.status).toBe(415);

    const shareText = await request(app)
      .post('/api/documents/doc-q1-roadmap/share')
      .set('X-Demo-User-Id', SONU_ID)
      .set('Content-Type', 'text/plain')
      .send('email=rahul@example.com');
    expect(shareText.status).toBe(415);
  });

  it('handles Unicode/emoji, duplicate titles, long upload filenames, and share downgrade/duplicate flows', async () => {
    const unicodeTitle = '🚀 Café résumé 日本語';
    const d1 = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: unicodeTitle,
        contentJson: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '東京 notes ✅' }] }],
        },
      });
    const d2 = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: unicodeTitle });

    expect(d1.status).toBe(201);
    expect(d2.status).toBe(201);
    expect(d1.body.document.id).not.toBe(d2.body.document.id);

    const searchEmoji = await request(app)
      .get(`/api/documents?q=${encodeURIComponent('Café')}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(searchEmoji.body.owned.length).toBeGreaterThanOrEqual(2);

    // Very long filename truncates cleanly to <= 120 chars.
    const longFilename = `${'a'.repeat(180)}.md`;
    const longUpload = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('# 長いファイル名\n\nUnicode body 🎉', 'utf-8'), {
        filename: longFilename,
        contentType: 'text/markdown',
      });
    expect(longUpload.status).toBe(201);
    expect(longUpload.body.document.title.length).toBeLessThanOrEqual(120);

    // Duplicate share + downgrade editor -> viewer + double revoke 404.
    const docId = d1.body.document.id as string;
    const s1 = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'editor' });
    expect(s1.status).toBe(201);

    const sDup = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'editor' });
    expect(sDup.status).toBe(200);
    expect(sDup.body.updated).toBe(true);
    expect(sDup.body.shares).toHaveLength(1);

    const sDowngrade = await request(app)
      .post(`/api/documents/${docId}/share`)
      .set('X-Demo-User-Id', SONU_ID)
      .send({ email: 'rahul@example.com', permission: 'viewer' });
    expect(sDowngrade.status).toBe(200);
    expect(sDowngrade.body.share.permission).toBe('viewer');

    const editAfterDowngrade = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('X-Demo-User-Id', RAHUL_ID)
      .send({ title: 'Blocked Now' });
    expect(editAfterDowngrade.status).toBe(403);

    const revoke1 = await request(app)
      .delete(`/api/documents/${docId}/shares/${RAHUL_ID}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(revoke1.status).toBe(200);

    const revoke2 = await request(app)
      .delete(`/api/documents/${docId}/shares/${RAHUL_ID}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(revoke2.status).toBe(404);
  });

  it('reports 503 safely on /api/health if SQLite database is unavailable', async () => {
    const isolatedDb = initDatabase(':memory:');
    const isolatedApp = createApp({ db: isolatedDb, maxUploadBytes: MAX_UPLOAD_BYTES });
    isolatedDb.close();

    const healthDown = await request(isolatedApp).get('/api/health');
    expect(healthDown.status).toBe(503);
    expect(healthDown.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(healthDown.body.error.stack).toBeUndefined();
  });
});
