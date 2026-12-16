import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError } from './docs.js';
import { isOwner } from './auth.js';
import { canUpload, canOpenFiles } from './rules.js';

const dir = path.join(config.dataDir, 'uploads');
const ID_RE = /^[0-9a-f]{32}$/;
const qAdd = db.prepare('INSERT INTO assets (id, name, size, type, uploaded_by, created) VALUES (?, ?, ?, ?, ?, ?)');
const qGet = db.prepare('SELECT * FROM assets WHERE id = ?');
const qDel = db.prepare('DELETE FROM assets WHERE id = ?');

const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex')),
  }),
  limits: { fileSize: config.maxUpload, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname);
    cb(ok ? null : new ApiError(415, 'unsupported_type', 'Only PDF files are accepted.'), ok);
  },
});

export const assetsRouter = express.Router();

assetsRouter.post('/assets', (req, res, next) => {
  if (!canUpload(req.user)) return next(new ApiError(403, 'forbidden', 'Your role cannot upload files.'));
  upload.single('file')(req, res, err => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'too_large', 'The file is larger than 32 MB.'));
      return next(err);
    }
    if (!req.file) return next(new ApiError(400, 'invalid_argument', 'no file'));
    const f = req.file;
    /* the PDF magic bytes, so a renamed file of another kind is refused */
    const head = Buffer.alloc(5);
    const fd = fs.openSync(f.path, 'r'); fs.readSync(fd, head, 0, 5, 0); fs.closeSync(fd);
    if (head.toString('latin1') !== '%PDF-') { fs.rmSync(f.path, { force: true }); return next(new ApiError(415, 'unsupported_type', 'The file is not a PDF.')); }
    /* multer decodes the multipart filename as latin1 */
    const name = Buffer.from(f.originalname, 'latin1').toString('utf8').slice(0, 200);
    qAdd.run(f.filename, name, f.size, 'application/pdf', req.user.id, Date.now());
    res.json({ id: f.filename, url: '/api/assets/' + f.filename, sizeBytes: f.size, contentType: 'application/pdf' });
  });
});

assetsRouter.get('/assets/:id', (req, res, next) => {
  const id = req.params.id;
  const a = ID_RE.test(id) && qGet.get(id);
  if (!a || !canOpenFiles(req.user)) return next(new ApiError(404, 'not_found', 'file not found'));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(a.name)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(path.join(dir, id));
});

assetsRouter.delete('/assets/:id', (req, res, next) => {
  const id = req.params.id;
  const a = ID_RE.test(id) && qGet.get(id);
  if (!a) return res.json({ deleted: false });
  if (a.uploaded_by !== req.user.id && !isOwner(req.user)) return next(new ApiError(403, 'not_uploader', 'only the uploader can delete this file'));
  qDel.run(id);
  fs.rmSync(path.join(dir, id), { force: true });
  res.json({ deleted: true });
});
