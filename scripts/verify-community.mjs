#!/usr/bin/env node
// Writes the website's verified list. Packages are only unpacked and read, never executed.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = (path) => import(new URL(`../packages/${path}/dist/index.js`, import.meta.url));
const { httpGet, readTarball, verifyIntegrity, NPM_PACKAGE_PATTERN } = await load('registry');
const { validateBlueprint } = await load('plugin-kit');

const NPM = 'https://registry.npmjs.org';
const target = resolve(root, process.argv[2] ?? '../atarashi-website/content/verified.json');
const getJson = async (url) => JSON.parse((await httpGet(url)).body.toString('utf8'));
const { packages: versionManifest } = JSON.parse(
    await readFile(join(root, 'packages/blueprints/version-manifest.json'), 'utf8')
);

async function problemsWith(name, version, work) {
    const { dist } = await getJson(`${NPM}/${name.replace('/', '%2F')}/${version}`);
    const tarball = (await httpGet(dist.tarball)).body;
    verifyIntegrity(tarball, dist.integrity, `${name}@${version}`);

    for (const file of await readTarball(tarball, { strip: 1 })) {
        const path = join(work, file.path);
        if (!path.startsWith(work + sep)) return [`unsafe path ${file.path}`];
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, file.contents, { flag: 'wx' });
    }

    const manifest = JSON.parse(await readFile(join(work, 'package.json'), 'utf8'));
    const dir = resolve(work, manifest.atarashi ?? '');
    if (!manifest.atarashi || !dir.startsWith(work + sep))
        return ['no `atarashi` field pointing inside the package'];

    const report = await validateBlueprint(dir, { versionManifest });
    return report.problems.filter((p) => p.severity === 'error').map((p) => p.message);
}

const { objects } = await getJson(`${NPM}/-/v1/search?text=keywords:atarashi-blueprint&size=250`);
const verified = {};
for (const { package: found } of objects) {
    if (!NPM_PACKAGE_PATTERN.test(found.name)) continue;
    const work = await mkdtemp(join(tmpdir(), 'atarashi-verify-'));
    try {
        const problems = await problemsWith(found.name, found.version, work);
        if (problems.length === 0) verified[found.name] = found.version;
        console.log(`${problems.length === 0 ? '✔' : '✖'} ${found.name}@${found.version}`);
        for (const problem of problems) console.log(`    ${problem}`);
    } catch (cause) {
        console.log(`✖ ${found.name}@${found.version}: ${cause.message}`);
    } finally {
        await rm(work, { recursive: true, force: true });
    }
}
await writeFile(target, `${JSON.stringify(verified, null, 2)}\n`);
console.log(`\n${Object.keys(verified).length}/${objects.length} verified → ${target}`);
