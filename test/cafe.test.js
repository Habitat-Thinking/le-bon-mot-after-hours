/**
 * Tests for Le Bon Mot After Hours.
 *
 * They need a checkout of the lights-on factory, because the café reads runs
 * with the factory's own readers and makes its rehearsals with the factory's
 * own runner. Name its workspace in FACTORY_WORKSPACE, or keep the factory
 * beside this repo (`../lights-on-software-factory/workspace`). Without one,
 * the tests that need it are skipped and say so.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { derive } from '../src/derive.js';
import { loadFactory, workflowDirOf } from '../src/factory.js';
import { claudeProjectNameOf, recordedRunsOf, snapshotOf } from '../src/read.js';
import { replayClockOf, startServer } from '../src/server.js';

const ROOT = resolve(import.meta.dirname, '..'),
	FACTORY = resolve(process.env.FACTORY_WORKSPACE ?? join(ROOT, '..', 'lights-on-software-factory', 'workspace')),
	HAS_FACTORY = existsSync(join(FACTORY, '.claude', 'workflow', 'bin', 'run-copilot.js')),
	SKIP = HAS_FACTORY ? false : `no factory at ${FACTORY}: set FACTORY_WORKSPACE`,
	rehearse = (extra = []) => {
		const into = join(mkdtempSync(join(tmpdir(), 'after-hours-')), 'workspace'),
			done = spawnSync(process.execPath, [join(ROOT, 'rehearsal', 'rehearse.js'), '--factory', FACTORY, '--into', into, '--pace', '0.02', ...extra], { encoding: 'utf8', timeout: 120000 });

		assert.equal(done.status, 0, done.stderr + done.stdout);
		return into;
	},
	pictureOf = async (workspace) => {
		const factory = await loadFactory(workflowDirOf(workspace));

		return derive({ snapshot: snapshotOf({ workspace }), readers: factory.readers, factoryNotes: factory.notes });
	},
	station = (picture, id) => picture.stations.find((one) => one.id === id),
	fingerprintOf = (directory) => {
		const hash = createHash('sha256');
		const walk = (path) => {
			for (const name of readdirSync(path).sort()) {
				const full = join(path, name),
					stat = statSync(full, { throwIfNoEntry: false });

				if (stat === undefined || name === 'node_modules') {
					continue;
				}
				if (stat.isDirectory()) {
					walk(full);
				} else {
					hash.update(`${full}:${stat.size}:${stat.mtimeMs}:`);
					hash.update(readFileSync(full));
				}
			}
		};

		walk(directory);
		return hash.digest('hex');
	};

describe('reading the workspace', () => {
	test('names a Claude Code project folder as Claude Code does', () => {
		assert.equal(claudeProjectNameOf('/Users/russ/code/a.b/workspace'), '-Users-russ-code-a-b-workspace');
	});

	test('lists the runs a record names, in the order they first appear', () => {
		const text = ['{"at":"1","run":"wf_1"}', 'not json', '{"at":"2","run":"wf_2"}', '{"at":"3","run":"wf_1"}'].join('\n');

		assert.deepEqual(recordedRunsOf(text), ['wf_1', 'wf_2']);
	});
});

describe('the replay clock', () => {
	test('starts just before the first line and stops at the last', () => {
		const text = ['{"at":"2026-12-13T09:00:00.000Z","run":"r"}', '{"at":"2026-12-13T09:00:10.000Z","run":"r"}'].join('\n'),
			clock = replayClockOf({ progressText: text, speed: 1000, startedAt: Date.now() - 60000 });

		assert.equal(clock.at(), Date.parse('2026-12-13T09:00:10.000Z'));
		assert.equal(clock.span, 13000);
	});
});

describe('a finished rehearsal, read with the factory\'s own readers', { skip: SKIP }, () => {
	let workspace, picture;

	before(async () => {
		workspace = rehearse();
		picture = await pictureOf(workspace);
	});

	test('reads the run, its runner, and that it was a rehearsal with no model', () => {
		assert.equal(picture.run.outcome, 'completed');
		assert.equal(picture.run.runner, 'Copilot CLI');
		assert.equal(picture.rehearsal, true);
		assert.deepEqual(picture.notes, []);
	});

	test('lays out the nine stations of the lifecycle, in order', () => {
		assert.deepEqual(picture.stations.map((one) => one.sdlc), ['Requirements', 'Analysis', 'Design', 'Build', 'Verify', 'Review', 'Decide', 'Release', 'Learn']);
	});

	test('keeps a lamp burning where a person must still decide: the held step and final cut', () => {
		assert.equal(station(picture, 'held').lamp, 'waiting');
		assert.equal(station(picture, 'counter').lamp, 'waiting');
		assert.equal(station(picture, 'plan').lamp, 'kept');
	});

	test('holds the Migrate step for a person, with its handback', () => {
		const held = picture.steps.find((one) => one.step === '3.1');

		assert.equal(held.place, 'held');
		assert.equal(held.stepClass, 'Migrate');
		assert.match(station(picture, 'held').detail, /Migrate/u);
	});

	test('shows the gate sending a step back, and the step coming back', () => {
		const step = picture.steps.find((one) => one.step === '1.3');

		assert.equal(step.reworks.length, 1);
		assert.equal(step.attempts, 2);
		assert.equal(station(picture, 'pass').gates.filter((gate) => gate.needsRework.length > 0).length, 1);
	});

	test('carries the deviation a worker reported', () => {
		assert.match(picture.steps.find((one) => one.step === '1.2').deviation, /half up/u);
	});

	test('marks the reader\'s corner with a question where a claim is not provable', () => {
		assert.equal(picture.steps.find((one) => one.step === '2.1').claim.answer, 'notProvable');
		assert.equal(station(picture, 'reader').status, 'question');
	});

	test('serves the café and the five records, and nothing else', async () => {
		const factory = await loadFactory(workflowDirOf(workspace)),
			cafe = startServer({ workspace, factory, port: 4199 });

		try {
			await new Promise((ready) => setTimeout(ready, 300));
			const state = await (await fetch('http://127.0.0.1:4199/state')).json(),
				plan = await fetch('http://127.0.0.1:4199/record?name=plan'),
				outside = await fetch('http://127.0.0.1:4199/record?name=../../etc/passwd'),
				stray = await fetch('http://127.0.0.1:4199/../package.json');

			assert.equal(state.plan.title, 'The menu board');
			assert.equal(plan.status, 200);
			assert.equal(outside.status, 404);
			assert.equal(stray.status, 404);
		} finally {
			cafe.close();
		}
	});

	test('changes nothing in the workspace while it watches', async () => {
		const factory = await loadFactory(workflowDirOf(workspace)),
			beforeWatching = fingerprintOf(workspace),
			cafe = startServer({ workspace, factory, port: 4198, interval: 100 });

		await new Promise((done) => setTimeout(done, 800));
		cafe.close();
		assert.equal(fingerprintOf(workspace), beforeWatching);
	});
});

describe('a rehearsal before its run', { skip: SKIP }, () => {
	let picture;

	before(async () => {
		picture = await pictureOf(rehearse(['--no-run']));
	});

	test('waits for a person at the planning desk, and leaves the held table dark until a run', () => {
		assert.equal(picture.run, null);
		assert.equal(station(picture, 'plan').lamp, 'waiting');
		assert.equal(station(picture, 'held').lamp, 'dark');
	});

	test('keeps every ticket on the desk, but the one that will be held', () => {
		assert.deepEqual(picture.steps.map((one) => one.place), ['plan', 'plan', 'plan', 'plan', 'held']);
	});
});

describe('a workspace with no plan', () => {
	let picture;

	before(async () => {
		const workspace = mkdtempSync(join(tmpdir(), 'after-hours-empty-'));

		picture = derive({ snapshot: snapshotOf({ workspace }), readers: {}, factoryNotes: [] });
	});

	test('waits at the door for an order', () => {
		assert.equal(picture.plan, null);
		assert.equal(station(picture, 'order').lamp, 'waiting');
	});
});

after(() => {
	// Rehearsals live under the system's temporary directory; nothing to tidy in the repo.
});

describe('finding a run\'s transcripts', () => {
	test('looks under a session folder too, and in every project of a café-only Claude home', async () => {
		const { mkdirSync, writeFileSync } = await import('node:fs'),
			{ transcriptCandidatesOf } = await import('../src/read.js'),
			home = mkdtempSync(join(tmpdir(), 'after-hours-home-')),
			run = join(home, 'projects', '-elsewhere-promote', 'session-1', 'subagents', 'workflows', 'wf_abc');

		mkdirSync(run, { recursive: true });
		writeFileSync(join(run, 'journal.jsonl'), '');
		const found = transcriptCandidatesOf({ workspace: '/Users/someone/demo-work/promote', env: { CLAUDE_CONFIG_DIR: home, COPILOT_HOME: join(home, 'none') } });

		assert.deepEqual(found.map((one) => one.run), ['wf_abc']);
	});
});
