import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSceneJsonSchema } from '../src/ir/schema.ts';

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
mkdirSync(outDir, { recursive: true });
writeFileSync(
  resolve(outDir, 'dioram.schema.json'),
  `${JSON.stringify(buildSceneJsonSchema(), null, 2)}\n`,
  'utf8',
);
console.log('Emitted dist/dioram.schema.json');
