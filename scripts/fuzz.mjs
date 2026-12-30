#!/usr/bin/env node
// Random selections from the catalogue: each must either be refused up front or produce a
// project that installs, builds and passes its own checks.
//
//   node scripts/fuzz.mjs                    20 projects, built for real
//   node scripts/fuzz.mjs --plan-only        generation only, much faster
//   node scripts/fuzz.mjs --count 50 --seed 7
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const cli = join(root, 'packages/cli/dist/cli.js');
const catalogue = join(root, 'packages/blueprints/blueprints');

const argv = process.argv.slice(2);
const option = (name, fallback) => {
    const index = argv.indexOf(name);
    return index === -1 ? fallback : Number(argv[index + 1]);
};
const count = option('--count', 20);
const seed = option('--seed', Date.now() % 100000);
const planOnly = argv.includes('--plan-only');

// Mulberry32, so a failing run can be replayed from its seed.
let state = seed >>> 0;
const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const manifests = readdirSync(catalogue)
    .flatMap((namespace) =>
        readdirSync(join(catalogue, namespace)).map((name) => ({
            provides: [],
            requires: [],
            conflicts: [],
            ...JSON.parse(readFileSync(join(catalogue, namespace, name, 'blueprint.json'), 'utf8')),
        }))
    )
    .sort((a, b) => (a.id < b.id ? -1 : 1));

const satisfies = (selected, token) => selected.some((m) => m.provides.includes(token));
const clashes = (a, b) =>
    a.conflicts.some((token) => b.provides.includes(token)) ||
    b.conflicts.some((token) => a.provides.includes(token));

/** Adds a blueprint and whatever it requires, or nothing if that cannot be met. */
function tryAdd(selected, manifest) {
    if (selected.includes(manifest)) return selected;
    if (selected.some((other) => clashes(other, manifest))) return selected;
    let next = [...selected, manifest];
    for (const token of manifest.requires) {
        if (satisfies(next, token)) continue;
        const providers = manifests.filter((m) => m.provides.includes(token));
        const usable = providers.filter((m) => !next.some((other) => clashes(other, m)));
        if (usable.length === 0) return selected;
        next = tryAdd(next, usable[Math.floor(random() * usable.length)]);
        if (!satisfies(next, token)) return selected;
    }
    return next;
}

function pickSelection() {
    let selected = [];
    const size = 3 + Math.floor(random() * 12);
    for (let i = 0; i < 40 && selected.length < size; i += 1)
        selected = tryAdd(selected, manifests[Math.floor(random() * manifests.length)]);
    const hasLanguage = satisfies(selected, 'language');
    if (!hasLanguage)
        selected = tryAdd(
            selected,
            manifests.find((m) => m.id === 'core/node-ts')
        );
    return selected.map((m) => m.id);
}

const run = (command, args, cwd, env = {}) =>
    spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        timeout: 600_000,
        env: { ...process.env, CI: 'true', ...env },
        shell: process.platform === 'win32',
    });

const tail = (result) =>
    `${result.stdout ?? ''}${result.stderr ?? ''}`.trimEnd().split('\n').slice(-12).join('\n');

function check(ids) {
    const workspace = mkdtempSync(join(tmpdir(), 'atarashi-fuzz-'));
    try {
        const args = ['new', 'app', '--yes', '--pm', 'pnpm', '--offline', '--write-env'];
        args.push('--no-install', '--no-git', '--json', ...ids.flatMap((id) => ['--add', id]));
        const env = { ATARASHI_CACHE_DIR: join(workspace, 'cache') };
        const generated = run(process.execPath, [cli, ...args], workspace, env);
        if (generated.status !== 0) return { step: 'generate', output: tail(generated) };
        if (planOnly) return undefined;

        const dir = join(workspace, 'app');
        const install = run('pnpm', ['install', '--no-frozen-lockfile'], dir);
        if (install.status !== 0) return { step: 'install', output: tail(install) };

        const { scripts = {} } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        for (const step of ['format', 'db:generate', 'build', 'lint', 'typecheck', 'test']) {
            // Only Prisma needs its client generated before the project will compile.
            if (!scripts[step] || (step === 'db:generate' && !ids.includes('orm/prisma'))) continue;
            const result = run('pnpm', [step], dir);
            if (result.status !== 0) return { step, output: tail(result) };
        }
        return undefined;
    } finally {
        rmSync(workspace, { recursive: true, force: true });
    }
}

console.log(`seed ${seed}, ${count} selections${planOnly ? ', plan only' : ''}`);
const failures = [];
for (let i = 0; i < count; i += 1) {
    const ids = pickSelection();
    const failure = check(ids);
    if (failure) failures.push({ ids, ...failure });
    if (!planOnly || failure)
        console.log(`${failure ? `✖ ${failure.step}` : '✔'}  ${ids.join(' ')}`);
    if (failure) console.log(failure.output);
}
console.log(`\n${count - failures.length}/${count} passed (seed ${seed})`);
process.exit(failures.length > 0 ? 1 : 0);
