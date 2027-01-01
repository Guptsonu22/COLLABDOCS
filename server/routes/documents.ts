import { Router } from 'express';
import multer from 'multer';
import type { JSONContent } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import { createDemoAuthMiddleware } from '../middleware/auth.js';
import {
  createDocumentSchema,
  importTitleSchema,
  shareDocumentSchema,
  updateDocumentSchema,
} from '../schemas.js';
import { DocumentService } from '../services/documents.js';
import { parseImportedFile } from '../services/fileImport.js';

export function createDocumentsRouter(db: AppDatabase, maxUploadBytes: number): Router {
  const router = Router();
  const requireDemoUser = createDemoAuthMiddleware(db);
  const service = new DocumentService(db);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxUploadBytes,
      files: 1,
    },
  });

  router.use(requireDemoUser);

  router.get('/', (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const result = service.listForUser(req.demoUser!.id, q);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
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
  router.post('/import', upload.single('file'), (req, res, next) => {
    try {
      const explicitTitle = importTitleSchema.parse(
        typeof req.body?.title === 'string' ? req.body.title : undefined,
      );
      const parsedFile = parseImportedFile(req.file, maxUploadBytes, explicitTitle);
      const document = service.create(req.demoUser!.id, {
        title: parsedFile.title,
        contentJson: parsedFile.contentJson,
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
      const document = service.getById(req.demoUser!.id, req.params.id);
      res.status(200).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const parsed = updateDocumentSchema.parse(req.body ?? {});
      const document = service.update(req.demoUser!.id, req.params.id, {
        title: parsed.title,
        contentJson: parsed.contentJson as JSONContent | undefined,
        ownerId: parsed.ownerId,
        owner_id: parsed.owner_id,
      });
      res.status(200).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      service.remove(req.demoUser!.id, req.params.id);
      res.status(200).json({ deleted: true, id: req.params.id });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/shares', (req, res, next) => {
    try {
      const result = service.getShares(req.demoUser!.id, req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/share', (req, res, next) => {
    try {
      const parsed = shareDocumentSchema.parse(req.body ?? {});
      const result = service.share(req.demoUser!.id, req.params.id, parsed);
      res.status(result.updated ? 200 : 201).json({
        share: result.share,
        shares: result.shares,
        updated: result.updated,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id/shares/:userId', (req, res, next) => {
    try {
      const result = service.revokeShare(req.demoUser!.id, req.params.id, req.params.userId);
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
