// Liệt kê mọi điểm nối [NOI:AI-SỐ] trong src và đối chiếu với NOI-CODE.md ở gốc repo.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const found = new Map();

for (const entry of readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
            for (const [, id] of line.matchAll(/\[NOI:([A-Z]+-\d+)\]/g)) {
                const places = found.get(id) ?? [];
                places.push(`${relative(root, file).replaceAll('\\', '/')}:${i + 1}`);
                found.set(id, places);
            }
        });
}

const doc = readFileSync(join(root, '..', 'NOI-CODE.md'), 'utf8');
const documented = new Set([...doc.matchAll(/^\| `([A-Z]+-\d+)`/gm)].map((m) => m[1]));
const filter = process.argv[2]?.toUpperCase();

for (const id of [...found.keys()].sort()) {
    if (filter && !id.startsWith(filter)) continue;
    console.log(`${id}\n${found.get(id).map((p) => `    ${p}`).join('\n')}`);
}

const undocumented = [...found.keys()].filter((id) => !documented.has(id));
const missing = [...documented].filter((id) => !found.has(id));
if (undocumented.length) console.error(`\nCó trong code nhưng thiếu trong NOI-CODE.md: ${undocumented.join(', ')}`);
if (missing.length) console.error(`\nCó trong NOI-CODE.md nhưng không còn trong code: ${missing.join(', ')}`);
process.exit(undocumented.length || missing.length ? 1 : 0);
