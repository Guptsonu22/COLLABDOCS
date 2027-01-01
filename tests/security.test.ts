import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { initDatabase, type AppDatabase } from '../server/db.js';
import { validateUploadedFile } from '../server/services/fileImport.js';

const SONU_ID = 'user-sonu';
const RAHUL_ID = 'user-rahul';
const MAX_UPLOAD_BYTES = 1024 * 64;

describe('CollabDocs security controls', () => {
  let tempDir: string;
  let db: AppDatabase;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabdocs-sec-'));
    db = initDatabase(path.join(tempDir, 'sec.sqlite'));
    app = createApp({
      db,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      isProduction: true,
      allowedOrigins: ['https://trusted.example.com'],
    });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('sets defensive security headers, hides X-Powered-By, and disables caching on /api', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['content-security-policy']).toContain("object-src 'none'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('enforces strict CORS allowlist and denies untrusted preflight requests', async () => {
    const untrustedGet = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.net');
    expect(untrustedGet.headers['access-control-allow-origin']).toBeUndefined();

    const untrustedPreflight = await request(app)
      .options('/api/documents')
      .set('Origin', 'https://evil.example.net')
      .set('Access-Control-Request-Method', 'POST');
    expect(untrustedPreflight.status).toBe(403);
    expect(untrustedPreflight.headers['access-control-allow-origin']).toBeUndefined();

    const trustedPreflight = await request(app)
      .options('/api/documents')
      .set('Origin', 'https://trusted.example.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(trustedPreflight.status).toBe(204);
    expect(trustedPreflight.headers['access-control-allow-origin']).toBe(
      'https://trusted.example.com',
    );
  });

  it('enforces rate limiting with 429 and Retry-After headers', async () => {
    const limitedApp = createApp({
      db,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      apiRateLimitMax: 3,
      mutationRateLimitMax: 2,
      rateLimitWindowMs: 60_000,
    });

    const r1 = await request(limitedApp).get('/api/health');
    const r2 = await request(limitedApp).get('/api/health');
    const r3 = await request(limitedApp).get('/api/health');
    const r4 = await request(limitedApp).get('/api/health');

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(429);
    expect(r4.body.error.code).toBe('RATE_LIMITED');
    expect(r4.headers['retry-after']).toBeDefined();
  });

  it('rejects conflicting, malformed, and unknown demo identity headers', async () => {
    const missing = await request(app).get('/api/documents');
    expect(missing.status).toBe(401);

    const unknown = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Id', 'user-attacker');
    expect(unknown.status).toBe(401);

    const oversized = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Id', 'a'.repeat(200));
    expect(oversized.status).toBe(400);
    expect(oversized.body.error.code).toBe('INVALID_DEMO_USER_HEADER');

    const conflicting = await request(app)
      .get('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .set('X-Demo-User-Email', 'rahul@example.com');
    expect(conflicting.status).toBe(400);
    expect(conflicting.body.error.code).toBe('DEMO_USER_CONFLICT');
  });

  it('prevents IDOR across private document reads, edits, deletes, and share endpoints', async () => {
    // doc-weekly-sync is private to Sonu.
    const endpoints: Array<Promise<request.Response>> = [
      request(app).get('/api/documents/doc-weekly-sync').set('X-Demo-User-Id', RAHUL_ID),
      request(app)
        .get('/api/documents/doc-weekly-sync/shares')
        .set('X-Demo-User-Id', RAHUL_ID),
      request(app)
        .patch('/api/documents/doc-weekly-sync')
        .set('X-Demo-User-Id', RAHUL_ID)
        .send({ title: 'Hijacked' }),
      request(app)
        .delete('/api/documents/doc-weekly-sync')
        .set('X-Demo-User-Id', RAHUL_ID),
      request(app)
        .post('/api/documents/doc-weekly-sync/share')
        .set('X-Demo-User-Id', RAHUL_ID)
        .send({ email: 'rahul@example.com', permission: 'editor' }),
      request(app)
        .delete(`/api/documents/doc-weekly-sync/shares/${SONU_ID}`)
        .set('X-Demo-User-Id', RAHUL_ID),
    ];

    const responses = await Promise.all(endpoints);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.stack).toBeUndefined();
    }
  });

  it('blocks SQL injection patterns and invalid identifiers cleanly', async () => {
    const sqliId = await request(app)
      .get(`/api/documents/${encodeURIComponent("' OR '1'='1")}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(sqliId.status).toBe(400);

    const sqliSearch = await request(app)
      .get(`/api/documents?q=${encodeURIComponent("' OR 1=1 --")}`)
      .set('X-Demo-User-Id', RAHUL_ID);
    expect(sqliSearch.status).toBe(200);
    expect(sqliSearch.body.owned.some((d: { id: string }) => d.id === 'doc-weekly-sync')).toBe(
      false,
    );
    expect(sqliSearch.body.shared.some((d: { id: string }) => d.id === 'doc-weekly-sync')).toBe(
      false,
    );

    const longSearch = await request(app)
      .get(`/api/documents?q=${encodeURIComponent('x'.repeat(250))}`)
      .set('X-Demo-User-Id', SONU_ID);
    expect(longSearch.status).toBe(400);
  });

  it('rejects deeply nested TipTap JSON, disallowed node types, XSS attrs, and mass assignment', async () => {
    let nested: Record<string, unknown> = {
      type: 'paragraph',
      content: [{ type: 'text', text: 'leaf' }],
    };
    for (let i = 0; i < 25; i += 1) {
      nested = {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [nested] }],
      };
    }

    const deepRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Deep Doc',
        contentJson: { type: 'doc', content: [nested] },
      });
    expect(deepRes.status).toBe(400);

    const badNodeRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Bad Node',
        contentJson: {
          type: 'doc',
          content: [{ type: 'script', content: [{ type: 'text', text: 'alert(1)' }] }],
        },
      });
    expect(badNodeRes.status).toBe(400);

    const badAttrRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Bad Attr',
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'heading',
              attrs: { level: 1, onclick: 'alert(1)' },
              content: [{ type: 'text', text: 'Hi' }],
            },
          ],
        },
      });
    expect(badAttrRes.status).toBe(400);

    const badLevelRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Bad Level',
        contentJson: {
          type: 'doc',
          content: [{ type: 'heading', attrs: { level: 99 } }],
        },
      });
    expect(badLevelRes.status).toBe(400);

    const massAssignRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Extra Field',
        isAdmin: true,
      });
    expect(massAssignRes.status).toBe(400);

    const ctrlTitleRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Bad\nTitle',
      });
    expect(ctrlTitleRes.status).toBe(400);

    // Regression: TipTap StarterKit v2 emits attrs { start: 1, type: null } on orderedList.
    const validOrderedListRes = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Valid Ordered List',
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'orderedList',
              attrs: { start: 1, type: null },
              content: [
                {
                  type: 'listItem',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'First item' }] },
                  ],
                },
              ],
            },
          ],
        },
      });
    expect(validOrderedListRes.status).toBe(201);
  });

  it('returns 413 without stack traces for oversized JSON payloads', async () => {
    const res = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .send({
        title: 'Huge Payload',
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'A'.repeat(2_200_000) }],
            },
          ],
        },
      });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.error.stack).toBeUndefined();
  });

  it('blocks path traversal filenames, disguised binaries, bad MIME types, and renders script text inertly', async () => {
    const traversalNames = ['../../evil.txt', '..\\evil.md', 'dir/file.txt', 'bad\0name.txt'];
    for (const filename of traversalNames) {
      expect(() =>
        validateUploadedFile(
          {
            originalname: filename,
            mimetype: 'text/plain',
            size: 5,
            buffer: Buffer.from('hello', 'utf-8'),
          } as Express.Multer.File,
          MAX_UPLOAD_BYTES,
        ),
      ).toThrow(/Invalid filename/);
    }

    // Over multipart HTTP, Multer/busboy strips path prefixes before the handler runs;
    // verify the imported title never retains traversal segments or separators.
    for (const filename of ['../../evil.txt', '..\\evil.md', 'dir/file.txt']) {
      const res = await request(app)
        .post('/api/documents/import')
        .set('X-Demo-User-Id', SONU_ID)
        .attach('file', Buffer.from('hello', 'utf-8'), {
          filename,
          contentType: 'text/plain',
        });
      if (res.status === 201) {
        const title = String(res.body.document.title);
        expect(title).not.toContain('..');
        expect(title).not.toContain('/');
        expect(title).not.toContain('\\');
      } else {
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('INVALID_FILENAME');
      }
    }

    const pdfDisguised = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('%PDF-1.7\nfake pdf', 'utf-8'), {
        filename: 'report.txt',
        contentType: 'text/plain',
      });
    expect(pdfDisguised.status).toBe(400);
    expect(pdfDisguised.body.error.code).toBe('INVALID_TEXT_CONTENT');

    const zipDisguised = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), {
        filename: 'archive.md',
        contentType: 'text/markdown',
      });
    expect(zipDisguised.status).toBe(400);
    expect(zipDisguised.body.error.code).toBe('INVALID_TEXT_CONTENT');

    const elfDisguised = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]), {
        filename: 'binary.txt',
        contentType: 'text/plain',
      });
    expect(elfDisguised.status).toBe(400);
    expect(elfDisguised.body.error.code).toBe('INVALID_TEXT_CONTENT');

    const htmlMime = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from('<script>alert(1)</script>', 'utf-8'), {
        filename: 'xss.md',
        contentType: 'text/html',
      });
    expect(htmlMime.status).toBe(400);
    expect(htmlMime.body.error.code).toBe('UNSUPPORTED_MIME_TYPE');

    const scriptMarkdown = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach(
        'file',
        Buffer.from('<script>alert(1)</script>\n\n<u><img src=x onerror=alert(1)></u>', 'utf-8'),
        {
          filename: 'safe-prose.md',
          contentType: 'text/markdown',
        },
      );
    expect(scriptMarkdown.status).toBe(201);
    const content = scriptMarkdown.body.document.contentJson.content;
    // Stored purely as plain text nodes, never HTML elements or marks with attrs.
    expect(content[0].type).toBe('paragraph');
    expect(content[0].content[0].type).toBe('text');
    expect(content[0].content[0].text).toBe('<script>alert(1)</script>');
    expect(content[1].content[0].marks).toBeUndefined();
  });

  it('never leaks stack traces on malformed JSON requests', async () => {
    const res = await request(app)
      .post('/api/documents')
      .set('X-Demo-User-Id', SONU_ID)
      .set('Content-Type', 'application/json')
      .send('{"title": bad}');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.error.stack).toBeUndefined();
  });

  it('rejects Markdown uploads whose parsed JSON exceeds node bounds (prevents un-savable docs)', async () => {
    const amplifiedMarkdown = '- a\n'.repeat(2500); // 10 KB file -> >7,500 ProseMirror nodes
    const res = await request(app)
      .post('/api/documents/import')
      .set('X-Demo-User-Id', SONU_ID)
      .attach('file', Buffer.from(amplifiedMarkdown, 'utf-8'), {
        filename: 'node-bomb.md',
        contentType: 'text/markdown',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rate limits PATCH /api/documents/:id independently of general read limit', async () => {
    const patchLimitedApp = createApp({
      db,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      apiRateLimitMax: 100,
      mutationRateLimitMax: 100,
      patchRateLimitMax: 2,
      rateLimitWindowMs: 60_000,
    });

    const p1 = await request(patchLimitedApp)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Edit 1' });
    const p2 = await request(patchLimitedApp)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Edit 2' });
    const p3 = await request(patchLimitedApp)
      .patch('/api/documents/doc-weekly-sync')
      .set('X-Demo-User-Id', SONU_ID)
      .send({ title: 'Edit 3' });

    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(p3.status).toBe(429);
    expect(p3.body.error.code).toBe('RATE_LIMITED');
  });
});
