#!/usr/bin/env node
// Runs the packed packages on the oldest Node `engines` claims, so the floor cannot drift.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const floor = manifest.engines.node.replace(/[^\d.]/g, '');
const PACKAGES = ['schema', 'core', 'registry', 'blueprints', 'plugin-kit', 'cli'];

const run = (command, args, cwd = root) => {
    const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
    if (result.status !== 0) throw new Error(`${command} ${args[0]} failed`);
};

const work = mkdtempSync(join(tmpdir(), 'atarashi-floor-'));
try {
    for (const name of PACKAGES)
        run('pnpm', ['pack', '--pack-destination', work], join(root, 'packages', name));

    const overrides = {};
    for (const file of readdirSync(work)) {
        const name = file.replace(/-\d+\.\d+\.\d+\.tgz$/, '').replace('atarashi-', '@atarashi/');
        overrides[name] = `file:/pk/${file}`;
    }
    writeFileSync(
        join(work, 'package.json'),
        JSON.stringify({
            private: true,
            dependencies: { atarashi: overrides.atarashi },
            overrides,
        })
    );

    const script = [
        'set -e',
        'mkdir /w && cp /pk/package.json /w && cd /w',
        'npm install --no-audit --no-fund',
        'npx atarashi new app --preset backend-ts --yes --no-git --write-env',
        'cd app',
        'npm run build && npm run lint && npm test',
    ].join('\n');
    run('docker', [
        'run',
        '--rm',
        '-v',
        `${work}:/pk:ro,z`,
        `node:${floor}-alpine`,
        'sh',
        '-c',
        script,
    ]);
    console.log(`\n✔ the CLI and a generated project work on Node ${floor}`);
} finally {
    rmSync(work, { recursive: true, force: true });
}
