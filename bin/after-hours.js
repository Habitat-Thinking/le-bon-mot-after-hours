#!/usr/bin/env node
/**
 * Le Bon Mot After Hours: watch the lights-on factory work, drawn as the café
 * at night.
 *
 * Usage:
 *   node bin/after-hours.js <workspace> [--plan plans/<name>.md] [--transcripts <dir>]
 *                           [--port 4170] [--host 127.0.0.1] [--open]
 *                           [--replay] [--speed 20]
 *
 * <workspace> is the directory the factory runs in: the one that holds
 * `plans/` and `.claude/workflow/`. With no `--plan`, the café watches the
 * plan touched most recently. With no `--transcripts`, it looks for the run's
 * transcripts where Claude Code and the factory's Copilot runner keep them,
 * and draws from the record alone when it finds none.
 *
 * `--replay` plays a finished run back from its record, `--speed` times
 * faster than it happened.
 *
 * The café only reads. It never runs a factory command and never writes a
 * file.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { loadFactory, workflowDirOf } from '../src/factory.js';
import { startServer } from '../src/server.js';

const args = process.argv.slice(2),
	flag = (name) => {
		const at = args.indexOf(name);

		return at === -1 ? undefined : args[at + 1];
	},
	FLAGS_WITH_VALUES = ['--plan', '--transcripts', '--port', '--host', '--speed'],
	positional = args.filter((arg, index) => !arg.startsWith('--') && !FLAGS_WITH_VALUES.includes(args[index - 1] ?? '')),
	USAGE = 'after-hours: name the factory workspace to watch, for example: node bin/after-hours.js ~/code/russmiles/lights-on-software-factory/workspace [--open]';

if (positional.length !== 1 || args.includes('--help')) {
	process.stderr.write(`${USAGE}\n`);
	process.exit(positional.length === 1 ? 0 : 1);
}
const workspace = resolve(positional[0]);

if (!existsSync(workspace)) {
	process.stderr.write(`after-hours: ${workspace} does not exist\n`);
	process.exit(1);
}
const factory = await loadFactory(workflowDirOf(workspace)),
	replay = args.includes('--replay'),
	cafe = startServer({
		workspace,
		planNamed: flag('--plan'),
		transcriptsNamed: flag('--transcripts') === undefined ? undefined : resolve(flag('--transcripts')),
		factory,
		port: Number(flag('--port') ?? '4170'),
		host: flag('--host') ?? '127.0.0.1',
		replay,
		speed: Number(flag('--speed') ?? '20')
	});

process.stdout.write(`Le Bon Mot, after hours: ${cafe.url}\n`);
process.stdout.write(`Watching ${workspace}${replay ? ', replaying its record' : ''}. The café only reads.\n`);
for (const note of factory.notes) {
	process.stdout.write(`note: ${note}\n`);
}
if (args.includes('--open')) {
	spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [cafe.url], { stdio: 'ignore', detached: true }).unref();
}
process.on('SIGINT', () => {
	cafe.close();
	process.exit(0);
});
