#!/usr/bin/env node
/**
 * A rehearsal of the lights-on factory: a real run of the factory's own
 * runner, on a small project of its own, with a stand-in where the model
 * would be. Watch it with Le Bon Mot After Hours.
 *
 * Why it exists. The café draws runs, so it needs one to draw. This makes one
 * that costs nothing and needs no sign-in, and every part of it is the
 * factory's own except the agents' answers: the plan is validated by the
 * factory, the sidecar is written by the factory, the workflow is generated
 * and run by the factory's Copilot runner, and the progress file is written by
 * `record-progress.js`. Only `copilot` itself is the stand-in
 * (`stand-in-copilot.mjs`), through the factory's own `FACTORY_COPILOT` hook.
 *
 * Usage:
 *   node rehearsal/rehearse.js --factory <path to the factory's workspace/> --into <new directory> [--pace 1] [--no-run]
 *
 * It copies the factory's `.claude/` and links its `node_modules/` into the
 * new directory, writes a small project and one plan (`plans/menu-board.md`),
 * then runs the plan. `--no-run` stops after the plan is written, so you can
 * start the café first. `--pace 2` makes every agent twice as slow.
 *
 * What it does NOT do: it never touches the factory's own workspace, and the
 * stand-in writes no project file. The plan's first step only asks for files;
 * nothing writes them.
 */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2),
	flag = (name, fallback) => {
		const at = args.indexOf(name);

		return at === -1 ? fallback : args[at + 1];
	},
	factory = flag('--factory'),
	into = flag('--into'),
	pace = flag('--pace', '1'),
	run = !args.includes('--no-run'),
	STAND_IN = resolve(import.meta.dirname, 'stand-in-copilot.mjs');

if (factory === undefined || into === undefined) {
	process.stderr.write('rehearse: name the factory and a new directory, for example: node rehearsal/rehearse.js --factory ~/code/russmiles/lights-on-software-factory/workspace --into /tmp/cafe-rehearsal\n');
	process.exit(1);
}
const workspace = resolve(into),
	factoryRoot = resolve(factory);

if (!existsSync(join(factoryRoot, '.claude', 'workflow', 'bin', 'run-copilot.js'))) {
	process.stderr.write(`rehearse: ${factoryRoot} holds no .claude/workflow/bin/run-copilot.js: name the factory's workspace/ directory\n`);
	process.exit(1);
}
if (existsSync(workspace)) {
	process.stderr.write(`rehearse: ${workspace} already exists: name a new directory\n`);
	process.exit(1);
}

const step = ({ number, title, stepClass = 'Undo', create = 'none', modify = 'none', uses = [] }) => [
		`#### Step ${number}: ${title}`,
		'',
		`**Class**: \`${stepClass}\``,
		'',
		`**Files to create**: ${create === 'none' ? '`none`' : `\`${create}\``}`,
		'',
		`**Files to modify**: ${modify === 'none' ? '`none`' : `\`${modify}\``}`,
		'',
		'**Files to delete**: `none`',
		'',
		...uses.length === 0 ? [] : [`**Files used**: ${uses.map((path) => `\`${path}\``).join(', ')}`, ''],
		'---',
		''
	],
	PLAN = [
		'# The menu board',
		'',
		'The café wants its menu on a board by the door: each dish with its price,',
		'in the order the menu lists them, and the prices rounded as the board',
		'shows them. The stored menu keeps its format for now.',
		'',
		'## Impact Analysis',
		'',
		'### Clarified Requirements',
		'',
		'- Each dish shows its name and its price, in menu order.',
		'- Prices are rounded to the nearest ten cents.',
		'',
		'### Affected Files',
		'',
		'#### Files to modify',
		'',
		'- `src/menu.js`',
		'- `src/board.js`',
		'',
		'#### New files needed',
		'',
		'- `src/prices.js`',
		'- `test/prices.test.js`',
		'',
		'## Implementation Plan',
		'',
		'### Phase 1: The menu knows its prices',
		'',
		...step({ number: '1.1', title: 'The menu model', modify: 'src/menu.js' }),
		...step({ number: '1.2', title: 'Rounding prices', create: 'src/prices.js' }),
		...step({ number: '1.3', title: 'The price tests', create: 'test/prices.test.js', uses: ['src/prices.js'] }),
		'### Phase 2: The board by the door',
		'',
		...step({ number: '2.1', title: 'The board, in menu order', modify: 'src/board.js', uses: ['src/menu.js', 'src/prices.js'] }),
		'### Phase 3: The stored menu',
		'',
		...step({ number: '3.1', title: 'Store prices in cents', stepClass: 'Migrate', modify: 'data/menu.json' })
	].join('\n'),
	PROJECT = {
		'src/menu.js': 'export const menu = [];\n',
		'src/board.js': 'export const board = (menu) => menu;\n',
		'data/menu.json': '[]\n',
		'boundary-map.yaml': [
			'# Decision4 boundary map (Decision4 1.0.1): where this project\'s ground changes.',
			'version: 1',
			'entries:',
			'  - select:',
			'      paths: ["data/**"]',
			'    floor: Migrate',
			'    put_right: Every reader of the stored menu moves with it, in the same release',
			'    answerer: The person who keeps the café\'s menu',
			''
		].join('\n')
	},
	factoryBin = (name) => join(workspace, '.claude', 'workflow', 'bin', name),
	env = {
		...process.env,
		COPILOT_HOME: join(workspace, '.copilot-home'),
		CLAUDE_TRANSIENT_DIR: join(workspace, '.transient'),
		FACTORY_COPILOT: STAND_IN,
		REHEARSAL_STATE: join(workspace, '.rehearsal-state'),
		REHEARSAL_PACE: pace,
		COPILOT_GITHUB_TOKEN: 'rehearsal-no-token',
		// Small groups, so a rehearsal shows a gate between groups and the barrier at the end.
		CLAUDE_WORKFLOW_GROUP_FILES: '2'
	},
	node = (name, extra) => spawnSync(process.execPath, [factoryBin(name), ...extra], { cwd: workspace, env, encoding: 'utf8' });

mkdirSync(join(workspace, 'plans'), { recursive: true });
cpSync(join(factoryRoot, '.claude'), join(workspace, '.claude'), { recursive: true });
if (existsSync(join(factoryRoot, 'node_modules'))) {
	symlinkSync(join(factoryRoot, 'node_modules'), join(workspace, 'node_modules'));
}
for (const [path, text] of Object.entries(PROJECT)) {
	mkdirSync(join(workspace, path, '..'), { recursive: true });
	writeFileSync(join(workspace, path), text);
}
writeFileSync(join(workspace, 'plans', 'menu-board.md'), `${PLAN}\n`);

for (const [name, extra] of [['write-sidecar.js', ['plans/menu-board.md']], ['validate-plan.js', ['plans/menu-board.md']], ['generate-workflow.js', ['--runner', 'copilot', 'plans/menu-board.md']]]) {
	const done = node(name, extra);

	process.stdout.write(done.stdout + done.stderr);
	if (done.status !== 0) {
		process.stderr.write(`rehearse: ${name} answered ${done.status}; stopping\n`);
		process.exit(1);
	}
}
process.stdout.write(`\nThe rehearsal workspace: ${workspace}\nWatch it: node bin/after-hours.js ${workspace}\n`);
if (run) {
	process.stdout.write('Running the plan with the stand-in…\n\n');
	const child = spawn(process.execPath, ['plans/menu-board.copilot.mjs'], { cwd: workspace, env, stdio: 'inherit' });

	child.on('close', (code) => process.exit(code ?? 1));
} else {
	process.stdout.write(`Run it when ready: cd ${workspace} && COPILOT_HOME=.copilot-home CLAUDE_TRANSIENT_DIR=.transient FACTORY_COPILOT=${STAND_IN} REHEARSAL_STATE=.rehearsal-state REHEARSAL_PACE=${pace} node plans/menu-board.copilot.mjs\n`);
}
