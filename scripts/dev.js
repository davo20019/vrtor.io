// Local dev for the whole site at http://localhost:8790:
//   npm run dev                  every subject (one wrangler per app)
//   npm run dev -- mpc taj       only those subjects; the others' links fail locally
//   npm run dev -- --port 9000   home on another port (any other flags go to home's wrangler)
// Rebuilds a subject when its files change (rebuildOnChange) and runs each Worker in its own
// wrangler process; wrangler's dev registry connects the service bindings (vrtor.io/spc) like in production.
// (One process with several -c configs returns 500 for a bound Worker's static assets in
// wrangler 4.145.)
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, watch } from 'node:fs';
import { HOME, SUBJECTS, inspectorPort } from './apps.js';

const args = process.argv.slice(2);
const only = args.filter((a) => SUBJECTS.some((s) => s.code === a));
const homeArgs = args.filter((a) => !only.includes(a));
if (!homeArgs.includes('--port')) homeArgs.push('--port', String(HOME.port));
const subjects = only.length ? SUBJECTS.filter((s) => only.includes(s.code)) : SUBJECTS;

const first = spawnSync('node', ['scripts/each.js', 'build', ...subjects.map((s) => s.code)], { stdio: 'inherit' });
if (first.status !== 0) process.exit(first.status ?? 1);

const run = (cmd, cmdArgs) => spawn(cmd, cmdArgs, { stdio: 'inherit' });
const wrangler = (app, extra = []) =>
  run('npx', ['wrangler', 'dev', '-c', `apps/${app.code}/wrangler.jsonc`, '--inspector-port', String(inspectorPort(app)), ...extra]);

const children = [
  ...subjects.map((app) => wrangler(app, ['--port', String(app.port)])),
  // DEV stops home's canonical-host redirect: wrangler dev presents requests as http://vrtor.io.
  wrangler(HOME, ['--var', 'DEV:1', ...homeArgs]),
];
const rebuilds = rebuildOnChange();
const stop = () => {
  rebuilds.stop();
  children.forEach((c) => c.kill());
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { stop(); process.exitCode = code ?? 0; }));

/**
 * Builds a subject when one of its files changes, or a file of a package it uses, one build at a time.
 * Each build is a process that ends: a `vite build --watch` left running for every subject holds about
 * 700 MB each, which went to swap and filled the disk.
 */
function rebuildOnChange() {
  const codes = new Set(subjects.map((s) => s.code));
  const usersOf = (name) => [...codes].filter((code) => {
    try {
      const { dependencies, devDependencies } = JSON.parse(readFileSync(`apps/${code}/package.json`));
      return `@vrtor/${name}` in { ...dependencies, ...devDependencies };
    } catch {
      return false; // being written, or gone for a moment in a git checkout
    }
  });
  const queue = new Set();
  let timer;
  let building = null;
  let stopped = false;

  const next = () => {
    if (building || stopped || !queue.size) return;
    const [code] = queue;
    queue.delete(code);
    console.log(`\n▸ rebuild ${code}`);
    building = run('npm', ['run', 'build', '-w', `@vrtor/${code}`, '--', '--mode', 'development']);
    let ended = false;
    const done = (status) => {
      if (ended) return;
      ended = true;
      building = null;
      if (status !== 0 && !stopped) console.error(`▸ rebuild ${code} failed: still serving its last build`);
      next();
    };
    building.on('exit', done);
    building.on('error', () => done(1));
  };
  const changed = (root, file) => {
    if (!file) return;
    const [name, ...path] = file.split('/');
    // Not a source: the output, wrangler's state, hidden and editor files, notes. wrangler reloads worker/.
    if (!path.length || /^(dist|node_modules|worker)$/.test(path[0]) || path.some((p) => p.startsWith('.'))) return;
    if (/(~|\.md|\.sw[a-z]|\.tmp(\.\d+)*)$/.test(file)) return;
    for (const code of root === 'apps' ? [name] : usersOf(name)) if (codes.has(code)) queue.add(code);
    clearTimeout(timer);
    timer = setTimeout(next, 500);
  };
  const watchers = ['apps', 'packages'].map((root) => watch(root, { recursive: true }, (_, file) => changed(root, file)));
  watchers.forEach((w) => w.on('error', (e) => console.error(`▸ not watching for changes: ${e.message}`)));
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      watchers.forEach((w) => w.close());
      building?.kill();
    },
  };
}
