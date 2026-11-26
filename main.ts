// HearthLedger hand-in program (Node 22+, standard library only).
//
// The entry is the static site in app/ beside this file: plain HTML, CSS and
// JavaScript a browser opens at app/index.html, with no build step and no
// network requests — every file it loads lives under app/.
//
// Running this file copies app/ and screenshots/ into the output directory
// (/output in the grader; MAKEFUN_OUTPUT_DIR stands in for it locally) and
// writes dossier.json there with buildDossier from the vendored
// vendor/makefun-frontend.ts, which must stay byte-for-byte the kit's copy.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local serve:  node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'app'), join(outputDir, 'app'), { recursive: true });

const shotsDir = join(repoRoot, 'screenshots');
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(shotsDir)) {
  cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
}

// Gate caps: dossier text 160 KiB, at most 4 screenshots of 256 KiB each,
// app/ at most 993 entries and 16 MiB in total.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
