import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EMPTY = () => ({
  meta: {},
  users: [],
  pairs: [],
  messages: [],
  memories: [],
  pushSubs: [],
  goals: [],
  diary: [],
  anniversaries: [],
});

function resolveDir() {
  const candidates = [
    process.env.DATA_DIR,
    path.join(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'entredos-data'),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      /* try next */
    }
  }
  throw new Error('No hay un directorio escribible para guardar los datos');
}

const DIR = resolveDir();
const FILE = path.join(DIR, 'entredos.json');

function load() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const base = EMPTY();
    return {
      ...base,
      ...parsed,
      meta: { ...base.meta, ...(parsed.meta || {}) },
      pushSubs: Array.isArray(parsed.pushSubs) ? parsed.pushSubs : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      diary: Array.isArray(parsed.diary) ? parsed.diary : [],
      anniversaries: Array.isArray(parsed.anniversaries) ? parsed.anniversaries : [],
    };
  } catch {
    return EMPTY();
  }
}

export const db = load();
export const dataFile = FILE;

let timer = null;

export function writeNow() {
  try {
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    console.error('[store] no se pudo guardar:', err.message);
  }
}

export function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    writeNow();
  }, 120);
}

process.on('SIGTERM', () => {
  writeNow();
  process.exit(0);
});
process.on('SIGINT', () => {
  writeNow();
  process.exit(0);
});
