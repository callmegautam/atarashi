import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runPreset } from '../src/commands/preset.js';
import { EXIT } from '../src/exit-codes.js';
import { checkLoadedAnswers, type DeclaredPrompt } from '../src/prompts.js';
import { fetchSpec, specUrl } from '../src/remote-spec.js';

describe('specUrl', () => {
    const raw = 'https://raw.githubusercontent.com/me/app';

    it.each([
        ['github:me/app', `${raw}/HEAD/atarashi.json`],
        ['github:me/app#v2', `${raw}/v2/atarashi.json`],
        ['https://github.com/me/app.git', `${raw}/HEAD/atarashi.json`],
        ['https://github.com/me/app/blob/main/stacks/api.json', `${raw}/main/stacks/api.json`],
        ['https://example.com/stack.json', 'https://example.com/stack.json'],
    ])('resolves %s', (source, url) => {
        expect(specUrl(source)).toBe(url);
    });

    it('refuses plain http', () => {
        expect(() => specUrl('http://example.com/stack.json')).toThrow(/https/);
    });

    it('rejects a response that is not JSON', async () => {
        const fetchImpl = async () => new Response('<html>', { status: 200 });
        await expect(fetchSpec('github:me/app', fetchImpl)).rejects.toThrow(/not JSON/);
    });
});

describe('checkLoadedAnswers', () => {
    const prompts = [
        {
            name: 'db.name',
            type: 'input',
            message: 'Name',
            secret: false,
            validate: { pattern: '^[a-z]+$' },
            blueprintId: 'db/postgres',
        },
    ] as DeclaredPrompt[];

    it('drops answers no blueprint asked for', () => {
        expect(checkLoadedAnswers({ 'db.name': 'app', extra: "';" }, prompts)).toEqual({
            'db.name': 'app',
        });
    });

    it.each(["a'; process.exit(); '", { toString: 'x' }])('rejects %j', (value) => {
        expect(() => checkLoadedAnswers({ 'db.name': value }, prompts)).toThrow();
    });
});

describe('atarashi preset publish', () => {
    const dirs: string[] = [];

    afterEach(async () => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
        while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
    });

    async function savedPreset(blueprints: string[]) {
        const root = await mkdtemp(join(tmpdir(), 'atarashi-publish-'));
        dirs.push(root);
        vi.stubEnv('ATARASHI_CONFIG_DIR', root);
        vi.stubEnv('XDG_CONFIG_HOME', root);
        vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
        vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
        const { resolveConfigPath } = await import('../src/user-config.js');
        const dir = join(resolveConfigPath(), '..', 'presets');
        await mkdir(dir, { recursive: true });
        const preset = { name: 'mine', blueprints, answers: { 'db.name': 'private_name' } };
        await writeFile(join(dir, 'mine.json'), JSON.stringify(preset));
        return root;
    }

    it('writes a manifest without the database name', async () => {
        const root = await savedPreset(['core/node-ts', 'db/postgres']);
        expect(await runPreset('publish', ['mine'], { out: root })).toBe(EXIT.OK);

        const manifest = JSON.parse(await readFile(join(root, 'mine.json'), 'utf8'));
        expect(manifest).toMatchObject({ id: 'preset/mine', answers: {} });
    });

    it('refuses a blueprint other people cannot resolve', async () => {
        const root = await savedPreset(['core/node-ts', 'me/private']);
        expect(await runPreset('publish', ['mine'], { out: root })).not.toBe(EXIT.OK);
    });
});
