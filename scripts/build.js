import { fileURLToPath } from 'node:url';
import { buildSite } from '../lib/build.js';

const outDir = fileURLToPath(new URL('../public', import.meta.url));
const meta = await buildSite({ outDir });
console.log(`Built patch ${meta.version}, set ${meta.set.number} (${meta.set.mutator}): ${meta.count} assets`);
