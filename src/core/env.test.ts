import { afterEach, beforeEach, expect, test } from 'bun:test';
import { join } from 'node:path';
import { buildPtyEnv, getCleanSpawnEnv } from './env.js';

const saved = { ...process.env };

beforeEach(() => {
	process.env.npm_config_foo = 'x';
	process.env.VITE_SECRET = 'y';
	process.env._BUN_WATCHER_CHILD = '1';
	process.env.MY_REAL_VAR = 'keep-me';
	process.env.PATH = '/usr/bin:/repo/node_modules/.bin:/bin';
});

afterEach(() => {
	for (const k of Object.keys(process.env)) delete process.env[k];
	Object.assign(process.env, saved);
});

test('getCleanSpawnEnv strips runtime pollution but keeps real vars', () => {
	const env = getCleanSpawnEnv();
	expect(env.npm_config_foo).toBeUndefined();
	expect(env.VITE_SECRET).toBeUndefined();
	expect(env._BUN_WATCHER_CHILD).toBeUndefined();
	expect(env.MY_REAL_VAR).toBe('keep-me');
});

test('getCleanSpawnEnv removes node_modules/.bin from PATH', () => {
	const env = getCleanSpawnEnv();
	expect(env.PATH).toBe('/usr/bin:/bin');
});

test('buildPtyEnv injects terminal defaults and PTY size', () => {
	const env = buildPtyEnv({ sanitize: true }, { cols: 120, rows: 40 });
	expect(env.TERM).toBe('xterm-256color');
	expect(env.COLORTERM).toBe('truecolor');
	expect(env.FORCE_COLOR).toBe('1');
	expect(env.TERM_PROGRAM).toBe('xterm.js');
	expect(env.COLUMNS).toBe('120');
	expect(env.LINES).toBe('40');
});

test('buildPtyEnv honors caller overrides but size always wins', () => {
	const env = buildPtyEnv(
		{ inject: { TERM: 'screen-256color', COLUMNS: '999' } },
		{ cols: 80, rows: 24 },
	);
	expect(env.TERM).toBe('screen-256color');
	// COLUMNS/LINES are always set from the actual PTY size, after injects.
	expect(env.COLUMNS).toBe('80');
	expect(env.LINES).toBe('24');
});

test('buildPtyEnv drops excluded names, sanitized or not', () => {
	process.env.HOST_PORT = '9141';
	for (const sanitize of [true, false]) {
		const env = buildPtyEnv({ sanitize, exclude: ['HOST_PORT'] }, { cols: 80, rows: 24 });
		expect(env.HOST_PORT).toBeUndefined();
		expect(env.MY_REAL_VAR).toBe('keep-me');
	}
});

test('buildPtyEnv lets inject set an excluded name', () => {
	process.env.HOST_PORT = '9141';
	const env = buildPtyEnv(
		{ exclude: ['HOST_PORT'], inject: { HOST_PORT: '3000' } },
		{ cols: 80, rows: 24 },
	);
	expect(env.HOST_PORT).toBe('3000');
});

/**
 * The env map must be the shell's WHOLE environment. bun-pty before 0.5.0
 * merged it over the environment the process STARTED with, so every startup
 * name `sanitize` or `exclude` left out came back in the shell while the
 * tests above still passed. Hence a child process that starts with them.
 */
test('a real shell does not see variables left out of its env', () => {
	const windows = process.platform === 'win32';
	// The markers are split in the typed line, so only the output matches.
	const line = windows
		? 'if defined PTYKIT_HOST_VAR (echo SEEN^_HOST) & if defined VITE_LEAK (echo SEEN^_VITE) & echo END^_ENV\r'
		: '[ -n "${PTYKIT_HOST_VAR+x}" ] && echo SEEN"_"HOST; [ -n "${VITE_LEAK+x}" ] && echo SEEN"_"VITE; echo END"_"ENV\n';
	const script = `
		const { PtyKitManager } = await import(${JSON.stringify(join(import.meta.dir, 'pty-kit.ts'))});
		const manager = new PtyKitManager({ retainExitedMs: null, env: { exclude: ['PTYKIT_HOST_VAR'] } });
		await manager.createSession({ sessionId: 'env', namespace: 'env', cwd: process.cwd(), shell: ${JSON.stringify(windows ? 'cmd.exe' : '/bin/sh')} });
		manager.write('env', ${JSON.stringify(line)});
		let screen = '';
		for (let i = 0; i < 50 && !screen.includes('END_ENV'); i++) {
			await Bun.sleep(100);
			screen = manager.getSerializedState('env');
		}
		manager.dispose();
		process.stdout.write(screen);
		process.exit(0);
	`;
	const child = Bun.spawnSync([process.execPath, '-e', script], {
		env: { ...process.env, PTYKIT_HOST_VAR: '9141', VITE_LEAK: '1' },
	});
	const screen = child.stdout.toString();
	expect(screen).toContain('END_ENV');
	expect(screen).not.toContain('SEEN_HOST');
	expect(screen).not.toContain('SEEN_VITE');
});
