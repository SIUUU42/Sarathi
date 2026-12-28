// Where lesson videos live. With S3_BUCKET set they go to a private S3 bucket.
// Without it they go to a local folder, using the same kind of expiring link.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createWriteStream, mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Router } from 'express';
import { HttpError } from './middleware.js';

const TWO_HOURS = 2 * 60 * 60;
const Bucket = process.env.S3_BUCKET;
const s3 = Bucket ? new S3Client({ region: process.env.AWS_REGION, requestChecksumCalculation: 'WHEN_REQUIRED' }) : null;
const folder = resolve(process.env.MEDIA_DIR || 'media');

const sign = (method, key, expires) =>
  createHmac('sha256', process.env.JWT_SECRET).update(`media:${method}:${key}:${expires}`).digest('hex');

function localUrl(method, key, seconds) {
  const expires = Date.now() + seconds * 1000;
  return `/api/media/${key}?expires=${expires}&sig=${sign(method, key, expires)}`;
}

export const watchUrl = async (key, seconds = TWO_HOURS) =>
  s3 ? getSignedUrl(s3, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: seconds }) : localUrl('GET', key, seconds);

export const uploadUrl = async (key) =>
  s3 ? getSignedUrl(s3, new PutObjectCommand({ Bucket, Key: key }), { expiresIn: TWO_HOURS }) : localUrl('PUT', key, TWO_HOURS);

// Serves the local folder. Unused with S3.
export const media = Router();
const checkLink = (method) => (req, res, next) => {
  const { expires, sig } = req.query;
  const expected = Buffer.from(sign(method, req.params.key, expires));
  const actual = Buffer.from(String(sig));
  const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (!valid || !(Number(expires) > Date.now())) throw new HttpError(403, 'This link has expired');
  next();
};

media.get('/:key', checkLink('GET'), (req, res) =>
  res.sendFile(req.params.key, { root: folder, headers: { 'Cache-Control': 'private, no-store' } }));

media.put('/:key', checkLink('PUT'), async (req, res) => {
  mkdirSync(folder, { recursive: true });
  const path = join(folder, req.params.key);
  try {
    await pipeline(req, createWriteStream(path, { flags: 'wx' })); // wx: never overwrite
  } catch (err) {
    if (err.code === 'EEXIST') throw new HttpError(409, 'Already uploaded');
    await rm(path, { force: true }); // remove a half-finished upload
    throw err;
  }
  res.sendStatus(200);
});
