import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import multer from 'multer';
import type { JSONContent } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import { createDemoAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errors.js';
import {
  assertSafeContentBounds,
  createDocumentSchema,
  documentContentSchema,
  importTitleSchema,
  resourceIdSchema,
  searchQuerySchema,
  shareDocumentSchema,
  updateDocumentSchema,
} from '../schemas.js';
import { DocumentService } from '../services/documents.js';
import { parseImportedFile } from '../services/fileImport.js';

function requireJsonContentType(req: Request, _res: Response, next: NextFunction): void {
  const contentLength = Number(req.header('content-length') ?? '0');
  const hasBody = contentLength > 0 || req.header('transfer-encoding') !== undefined;
  if (hasBody && !req.is('application/json')) {
    next(
      new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Requests with a body must use Content-Type: application/json.',
      ),
    );
    return;
  }
  next();
}

export function createDocumentsRouter(
  db: AppDatabase,
  maxUploadBytes: number,
  mutationLimiter?: RequestHandler,
  patchLimiter?: RequestHandler,
): Router {
  const router = Router();
  const requireDemoUser = createDemoAuthMiddleware(db);
  const service = new DocumentService(db);
  const applyMutationLimit: RequestHandler =
    mutationLimiter ?? ((_req, _res, next) => next());
  const applyPatchLimit: RequestHandler =
    patchLimiter ?? ((_req, _res, next) => next());

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxUploadBytes,
      files: 1,
      fields: 5,
      fieldSize: 1024,
    },
  });

  router.use(requireDemoUser);

  router.get('/', (req, res, next) => {
    try {
      const q = searchQuerySchema.parse(
        typeof req.query.q === 'string' ? req.query.q : undefined,
      );
      const result = service.listForUser(req.demoUser!.id, q);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', applyMutationLimit, requireJsonContentType, (req, res, next) => {
    try {
      if (req.body && typeof req.body === 'object' && 'contentJson' in req.body) {
        assertSafeContentBounds((req.body as { contentJson?: unknown }).contentJson);
      }
      const parsed = createDocumentSchema.parse(req.body ?? {});
      const document = service.create(req.demoUser!.id, {
        title: parsed.title,
        contentJson: parsed.contentJson as JSONContent | undefined,
        ownerId: parsed.ownerId,
        owner_id: parsed.owner_id,
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Registered before /:id so Express never treats "import" as a document ID.
  router.post('/import', applyMutationLimit, upload.single('file'), (req, res, next) => {
    try {
      const explicitTitle = importTitleSchema.parse(
        typeof req.body?.title === 'string' ? req.body.title : undefined,
      );
      const parsedFile = parseImportedFile(req.file, maxUploadBytes, explicitTitle);
      // Enforce the same node/depth/size bounds on imported JSON so created docs remain editable.
      assertSafeContentBounds(parsedFile.contentJson);
      const validatedContent = documentContentSchema.parse(parsedFile.contentJson) as JSONContent;
      const document = service.create(req.demoUser!.id, {
        title: parsedFile.title,
        contentJson: validatedContent,
      });

      res.status(201).json({
        document,
        importedFormat: parsedFile.extension,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      const document = service.getById(req.demoUser!.id, docId);
      res.status(200).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', applyPatchLimit, requireJsonContentType, (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      if (req.body && typeof req.body === 'object' && 'contentJson' in req.body) {
        assertSafeContentBounds((req.body as { contentJson?: unknown }).contentJson);
      }
      const parsed = updateDocumentSchema.parse(req.body ?? {});
      const document = service.update(req.demoUser!.id, docId, {
        title: parsed.title,
        contentJson: parsed.contentJson as JSONContent | undefined,
        expectedUpdatedAt: parsed.expectedUpdatedAt,
        ownerId: parsed.ownerId,
        owner_id: parsed.owner_id,
      });
      res.status(200).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', applyMutationLimit, (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      service.remove(req.demoUser!.id, docId);
      res.status(200).json({ deleted: true, id: docId });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/shares', (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      const result = service.getShares(req.demoUser!.id, docId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/share', applyMutationLimit, requireJsonContentType, (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      const parsed = shareDocumentSchema.parse(req.body ?? {});
      const result = service.share(req.demoUser!.id, docId, parsed);
      res.status(result.updated ? 200 : 201).json({
        share: result.share,
        shares: result.shares,
        updated: result.updated,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id/shares/:userId', applyMutationLimit, (req, res, next) => {
    try {
      const docId = resourceIdSchema.parse(req.params.id);
      const targetUserId = resourceIdSchema.parse(req.params.userId);
      const result = service.revokeShare(req.demoUser!.id, docId, targetUserId);
      res.status(200).json({
        removed: true,
        shares: result.shares,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
