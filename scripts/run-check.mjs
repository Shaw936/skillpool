import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const entryName = process.argv[2] ?? 'check-celeste.ts';
if (!/^check-[a-z0-9-]+\.ts$/.test(entryName)) {
  throw new Error(`Unexpected check entry: ${entryName}`);
}
const entry = fileURLToPath(new URL(`./${entryName}`, import.meta.url));
const dir = await mkdtemp(path.join(tmpdir(), 'skillpool-check-'));
const outfile = path.join(dir, entryName.replace(/\.ts$/, '.mjs'));
try {
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
  });
  await import(pathToFileURL(outfile).href);
} finally {
  await rm(dir, { recursive: true, force: true });
}
