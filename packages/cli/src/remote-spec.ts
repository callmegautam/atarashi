import { type FetchLike, httpGet } from '@atarashi/registry';
import { CliUsageError } from './errors.js';

const MAX_SPEC_BYTES = 256 * 1024;
const CONFIG_NAME = 'atarashi.json';
const GITHUB_REPO =
    /^(?:github:|https:\/\/github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:#(.+))?\/?$/;
const GITHUB_FILE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/blob\/(.+)$/;

export const isRemoteSpec = (source: string) => /^(https?:\/\/|github:)/.test(source);

export function specUrl(source: string): string {
    const raw = 'https://raw.githubusercontent.com';

    const file = GITHUB_FILE.exec(source);
    if (file) return `${raw}/${file[1]}/${file[2]}/${file[3]}`;

    const repo = GITHUB_REPO.exec(source);
    if (repo) return `${raw}/${repo[1]}/${repo[2]}/${repo[3] ?? 'HEAD'}/${CONFIG_NAME}`;

    if (!source.startsWith('https://'))
        throw new CliUsageError(
            `\`--from\` needs an https URL or github:owner/repo, got ${source}`
        );
    return source;
}

export async function fetchSpec(source: string, fetchImpl?: FetchLike): Promise<unknown> {
    const url = specUrl(source);
    const response = await httpGet(url, { fetchImpl, maxBytes: MAX_SPEC_BYTES });
    try {
        return JSON.parse(response.body.toString('utf8'));
    } catch {
        throw new CliUsageError(`${url} is not JSON`);
    }
}
