import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { safeFolderName } from '../audit/output.js';
import { MAX_AUDIT_BYTES, parseStoredAudit, StoredAuditError } from './stored.js';
import type { StoredAudit } from './types.js';

const AUDIT_FILE = 'audit.json';
const DATE_FOLDER = /^\d{4}-\d{2}-\d{2}$/;

export interface AuditLocation {
  /** The folder given with --out, relative to `cwd`. */
  out: string;
  cwd: string;
}

/** A host name without a leading "www.", so that `example.com` and `www.example.com` are one site. */
function siteName(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/** True when two host names are the same site, ignoring case and a leading "www.". */
export function isSameSite(first: string, second: string): boolean {
  return siteName(first) === siteName(second);
}

/**
 * The dated folders of one site, newest first. An audit is stored under the canonical host, which
 * may carry "www." while the domain that was typed does not, so both spellings are read.
 */
export async function listAuditFolders(domain: string, where: AuditLocation): Promise<string[]> {
  const site = siteName(domain);
  const root = resolve(where.cwd, where.out);
  const found: { date: string; folder: string }[] = [];
  for (const host of [site, `www.${site}`]) {
    const base = join(root, safeFolderName(host));
    let names: string[];
    try {
      names = await readdir(base);
    } catch {
      continue;
    }
    for (const name of names) {
      if (DATE_FOLDER.test(name)) found.push({ date: name, folder: join(base, name) });
    }
  }
  return found.sort((a, b) => b.date.localeCompare(a.date)).map((entry) => entry.folder);
}

/** Reads one audit.json after a size check. `target` is an audit folder or the file itself. */
export async function readStoredAudit(target: string): Promise<StoredAudit> {
  const folderOrFile = resolve(target);
  let file = folderOrFile;
  try {
    if ((await stat(folderOrFile)).isDirectory()) file = join(folderOrFile, AUDIT_FILE);
    const info = await stat(file);
    if (!info.isFile()) throw new StoredAuditError('The audit path is not a file.');
    if (info.size > MAX_AUDIT_BYTES)
      throw new StoredAuditError('The audit file is too large to read.');
    const stored = parseStoredAudit(await readFile(file, 'utf8'));
    // The folder name is the date of the audit, the same one writeAuditJson used.
    const folderDate = basename(dirname(file));
    return DATE_FOLDER.test(folderDate) ? { ...stored, date: folderDate } : stored;
  } catch (error) {
    if (error instanceof StoredAuditError) throw error;
    throw new StoredAuditError(`No audit file could be read at ${target}.`, { cause: error });
  }
}

async function newestFolder(domain: string, where: AuditLocation): Promise<string> {
  const [newest] = await listAuditFolders(domain, where);
  if (newest === undefined) {
    throw new StoredAuditError(`No earlier audit of ${domain} was found in ${where.out}.`);
  }
  return newest;
}

/**
 * Finds the audit to compare with. "last" means the newest dated folder of the domain, and any
 * other value is a folder or an audit.json path. A stored audit of another domain is refused.
 */
export async function loadPreviousAudit(
  spec: string,
  domain: string,
  where: AuditLocation,
): Promise<StoredAudit> {
  const target = spec === 'last' ? await newestFolder(domain, where) : resolve(where.cwd, spec);
  const stored = await readStoredAudit(target);
  if (!isSameSite(stored.domain, domain)) {
    throw new StoredAuditError(
      `The stored audit is for ${stored.domain}, not ${domain}, so it cannot be compared.`,
    );
  }
  return stored;
}
