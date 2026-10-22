import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  throw new Error('Cách dùng: node scripts/normalize-cover.mjs <ảnh nguồn> <ảnh.webp>');
}

const width = 1200;
const height = 1600;
const maxBytes = 1.5 * 1024 * 1024;

await mkdir(path.dirname(output), { recursive: true });
await sharp(input)
  .rotate()
  .resize(width, height, { fit: 'cover', position: 'attention' })
  .toColourspace('srgb')
  .webp({ quality: 90, effort: 5, smartSubsample: true })
  .toFile(output);

const [metadata, file] = await Promise.all([sharp(output).metadata(), stat(output)]);
if (metadata.format !== 'webp' || metadata.width !== width || metadata.height !== height) {
  throw new Error('Ảnh đầu ra không đúng WebP 1200 × 1600 px.');
}
if (file.size > maxBytes) {
  throw new Error('Ảnh đầu ra vượt quá 1,5 MB. Hãy tối ưu ảnh nguồn trước khi đăng.');
}

console.log(JSON.stringify({
  output: path.resolve(output),
  format: metadata.format,
  width: metadata.width,
  height: metadata.height,
  bytes: file.size,
}));
