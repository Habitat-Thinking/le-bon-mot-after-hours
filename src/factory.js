/**
 * The factory's own readers, loaded from the workspace being watched.
 *
 * Why. The café must never disagree with the factory about what a run did.
 * So it does not parse the factory's records itself: it borrows the
 * factory's own pure readers (the same ones `record-progress.js` and
 * `show-progress.js` use) from the workspace it watches, at the version that
 * workspace carries. A factory that changes its record format changes the
 * café's reading with it.
 *
 * Key decisions
 * - Each reader is optional. A factory older or newer than the café expects
 *   loses only the part of the picture that reader draws, and the café says
 *   which part in its notes, rather than refusing to open.
 * - Only pure functions are borrowed: nothing here can write a file. The
 *   café is read-only by construction.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const READERS = [
	['generator/read-progress-lines.js', 'readProgressLines'],
	['generator/progress-lines-of.js', 'progressLinesOf'],
	['generator/run-progress-of.js', 'runProgressOf'],
	['generator/label-of-agent.js', 'labelOfAgent'],
	['generator/read-plan-steps.js', 'readPlanSteps'],
	['generator/read-execution-plan.js', 'readExecutionPlan'],
	['generator/held-steps-of.js', 'heldStepsOf'],
	['generator/ceiling-of.js', 'ceilingOf'],
	['generator/completed-steps-of.js', 'completedStepsOf'],
	['generator/lesson-lines.js', 'lessonLines']
];

/** Where a workspace keeps the factory's tooling, or `null` where it keeps none. */
export const workflowDirOf = (workspace) => {
	const directory = join(workspace, '.claude', 'workflow');

	return existsSync(join(directory, 'src', 'generator')) ? directory : null;
};

/**
 * The readers a factory offers: `{ readers, notes }`. `readers` holds each
 * function that loaded, by name; `notes` says, in plain words, which did not.
 */
export const loadFactory = async (workflowDir) => {
	const readers = {},
		notes = [];

	if (workflowDir === null) {
		return { readers, notes: ['This workspace holds no .claude/workflow/: the café can draw nothing of a run.'] };
	}
	for (const [path, name] of READERS) {
		try {
			const module = await import(pathToFileURL(join(workflowDir, 'src', path)).href);

			if (typeof module[name] === 'function') {
				readers[name] = module[name];
			} else {
				notes.push(`The factory's ${path} offers no ${name}.`);
			}
		} catch (thrown) {
			notes.push(`The factory's ${path} did not load (${thrown instanceof Error ? thrown.message.split('\n')[0] : thrown}).`);
		}
	}
	return { readers, notes };
};
