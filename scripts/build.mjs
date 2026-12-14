// Builds:
//   dist/index.js / index.cjs      - for bundlers and frameworks (import / require)
//   dist/dotclone-chat.min.js      - one <script> file for any website (reads data-* settings)
//   dist/*.d.ts                    - TypeScript types
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { rmSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const define = { __VERSION__: JSON.stringify(pkg.version) };
rmSync('dist', { recursive: true, force: true });

const common = { bundle: true, target: 'es2019', define, legalComments: 'none' };
await build({ ...common, entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.js' });
await build({ ...common, entryPoints: ['src/index.ts'], format: 'cjs', outfile: 'dist/index.cjs' });
await build({ ...common, entryPoints: ['src/script.ts'], format: 'iife', minify: true,
  outfile: 'dist/dotclone-chat.min.js',
  banner: { js: `/*! @dotclone/chat-widget ${pkg.version} | MIT | https://github.com/Dotclone-LLC/dotclone-chat-widget */` } });

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { stdio: 'inherit' });
console.log(`built @dotclone/chat-widget ${pkg.version}`);
