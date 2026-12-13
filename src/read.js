/**
 * What the café reads from disk, gathered into one plain snapshot.
 *
 * Why. Deriving the picture (`derive.js`) should be a pure function of what
 * the files say, so that it can be tested with text and replayed. This file
 * is the only part that touches the disk, and it only reads.
 *
 * What it reads, all beside the plan unless said otherwise:
 * - `plans/<name>.md`: the order, the impact analysis and the plan;
 * - `<name>.plan.json`: the groups, dependencies and classes;
 * - `<name>.progress.jsonl`: the record `record-progress.js` keeps;
 * - `<name>.handback.md`: what a held step hands to a person;
 * - `boundary-map.yaml` at the workspace root;
 * - the run's transcript directory, where one is found: `journal.jsonl` and
 *   each agent's `agent-<id>.jsonl` and `.meta.json`. Claude Code keeps it
 *   under `~/.claude/projects/<project>/subagents/workflows/wf_<id>/`; the
 *   factory's Copilot runner under `$COPILOT_HOME/factory-runs/cp_<time>/`.
 *   When the factory runs in its own container, its makefile keeps both
 *   homes beside `workspace/` (`.claude-home/`, `.copilot-home/`), and the
 *   café looks there too.
 *
 * What it does NOT do: run any factory command (`record-progress.js` writes
 * the record, so the café never runs it), or follow a path outside the
 * workspace and the transcript directories.
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const TAIL_BYTES = 65536,
	textOrNull = (path) => {
		try {
			return readFileSync(path, 'utf8');
		} catch {
			return null;
		}
	},
	mtimeOf = (path) => {
		try {
			return statSync(path).mtimeMs;
		} catch {
			return 0;
		}
	},
	edgeOf = ({ path, fromEnd }) => {
		try {
			const size = statSync(path).size,
				from = fromEnd ? Math.max(0, size - TAIL_BYTES) : 0,
				handle = openSync(path, 'r'),
				buffer = Buffer.alloc(Math.min(TAIL_BYTES, size));

			try {
				return buffer.toString('utf8', 0, readSync(handle, buffer, 0, buffer.length, from));
			} finally {
				closeSync(handle);
			}
		} catch {
			return '';
		}
	},
	beside = (planPath, suffix) => planPath.replace(/\.md$/u, suffix);

/** The plan a workspace's café should watch: the one named, or the most recently touched. */
export const findPlan = ({ workspace, named }) => {
	if (named !== undefined) {
		const path = resolve(workspace, named);

		return existsSync(path) ? path : null;
	}
	const plans = join(workspace, 'plans');

	if (!existsSync(plans)) {
		return null;
	}
	const candidates = readdirSync(plans)
		.filter((name) => name.endsWith('.md') && !name.endsWith('.handback.md'))
		.map((name) => join(plans, name))
		.map((path) => ({
			path,
			touched: Math.max(mtimeOf(path), mtimeOf(beside(path, '.plan.json')), mtimeOf(beside(path, '.progress.jsonl')))
		}))
		.sort((a, b) => b.touched - a.touched);

	return candidates[0]?.path ?? null;
};

/** Claude Code's folder name for a project: its path with each `/` and `.` as `-`. */
export const claudeProjectNameOf = (workspace) => resolve(workspace).replace(/[/.\\:]/gu, '-');

/**
 * Where Claude Code keeps workflow transcripts under a `projects/` folder:
 * `<project>/subagents/workflows/`, or one level deeper, under the session
 * (`<project>/<session>/subagents/workflows/`). `only` names the one project
 * folder to look in, or `null` for every one.
 */
const workflowRootsOf = ({ projects, only }) => {
	if (!existsSync(projects)) {
		return [];
	}
	const names = only === null ? readdirSync(projects) : [only],
		roots = [];

	for (const name of names) {
		const folder = join(projects, name);

		if (!existsSync(folder)) {
			continue;
		}
		roots.push(join(folder, 'subagents', 'workflows'));
		for (const session of readdirSync(folder)) {
			if (existsSync(join(folder, session, 'subagents', 'workflows'))) {
				roots.push(join(folder, session, 'subagents', 'workflows'));
			}
		}
	}
	return roots;
};

/** Every directory a run of this workspace may have written its transcripts to, newest first. */
export const transcriptCandidatesOf = ({ workspace, env = process.env }) => {
	// The host's own homes; the factory's container homes, which its makefile
	// keeps beside workspace/ and mounts the project at the same path, so the
	// project's folder name is the same inside and out; and a rehearsal's.
	const project = claudeProjectNameOf(workspace),
		claudeHomes = [env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), join(workspace, '..', '.claude-home')],
		roots = [
			...claudeHomes.flatMap((home) => workflowRootsOf({ projects: join(home, 'projects'), only: project })),
			// A home named for this café alone (CLAUDE_CONFIG_DIR set, as the demo kit's
			// harness home is) may hold the project under the container's path for it.
			...env.CLAUDE_CONFIG_DIR === undefined ? [] : workflowRootsOf({ projects: join(env.CLAUDE_CONFIG_DIR, 'projects'), only: null }),
			join(env.COPILOT_HOME ?? join(homedir(), '.copilot'), 'factory-runs'),
			join(workspace, '..', '.copilot-home', 'factory-runs'),
			join(workspace, '.copilot-home', 'factory-runs')
		],
		found = [];

	for (const root of roots) {
		if (!existsSync(root)) {
			continue;
		}
		for (const name of readdirSync(root)) {
			const path = join(root, name);

			if (existsSync(join(path, 'journal.jsonl'))) {
				found.push({ path, run: name, touched: mtimeOf(join(path, 'journal.jsonl')) });
			}
		}
	}
	return found.sort((a, b) => b.touched - a.touched);
};

/**
 * The transcript directory to watch. The one named wins. Otherwise the newest
 * whose run the record names, or the newest touched in the last twelve hours
 * (a run whose first poll has not been recorded yet). A Copilot run's
 * directory is shared by every workspace on the machine, so it counts only
 * when the record names it, or its first agent names this plan.
 */
export const findTranscripts = ({ workspace, named, recordedRuns, planPath, now = Date.now(), env = process.env }) => {
	if (named !== undefined) {
		return existsSync(join(named, 'journal.jsonl')) ? resolve(named) : null;
	}
	const candidates = transcriptCandidatesOf({ workspace, env }),
		recorded = candidates.find((one) => recordedRuns.includes(one.run));

	if (recorded !== undefined && recorded.run === recordedRuns.at(-1)) {
		return recorded.path;
	}
	const fresh = candidates.find((one) => now - one.touched < 12 * 3600 * 1000 && (one.run.startsWith('wf_') || namesPlan({ directory: one.path, planPath, workspace })));

	return fresh?.path ?? recorded?.path ?? null;
};

const namesPlan = ({ directory, planPath, workspace }) => {
	const first = readdirSync(directory).find((name) => name.startsWith('agent-') && name.endsWith('.jsonl'));

	if (first === undefined || planPath === null) {
		return false;
	}
	const head = edgeOf({ path: join(directory, first), fromEnd: false }),
		relative = planPath.startsWith(`${resolve(workspace)}/`) ? planPath.slice(resolve(workspace).length + 1) : planPath;

	return head.includes(relative);
};

/** What one agent's transcript shows at its end: its model and its last tool call. */
const lastMovesOf = (path) => {
	const lines = edgeOf({ path, fromEnd: true }).split('\n').filter((line) => line.trim() !== ''),
		moves = { model: null, lastTool: null, lastAt: null };

	for (const line of lines) {
		let held;

		try {
			held = JSON.parse(line);
		} catch {
			continue;
		}
		if (typeof held.timestamp === 'string') {
			moves.lastAt = held.timestamp;
		}
		const message = held.message;

		if (held.type === 'assistant' && message !== undefined) {
			if (typeof message.model === 'string') {
				moves.model = message.model;
			}
			const tools = Array.isArray(message.content) ? message.content.filter((part) => part?.type === 'tool_use') : [];

			if (tools.length > 0) {
				const tool = tools.at(-1),
					input = tool.input ?? {},
					what = input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.description ?? '';

				moves.lastTool = { name: tool.name ?? '', what: String(what).split('\n')[0].slice(0, 120) };
			}
		}
	}
	return moves;
};

/** Every agent of a transcript directory: id, type, the head of its transcript, when it last wrote, and its last moves. */
const agentsOf = (directory) => {
	const agents = [];

	for (const name of readdirSync(directory)) {
		if (!name.startsWith('agent-') || !name.endsWith('.meta.json')) {
			continue;
		}
		const agentId = name.slice('agent-'.length, -'.meta.json'.length),
			transcript = join(directory, `agent-${agentId}.jsonl`);
		let meta = {};

		try {
			meta = JSON.parse(readFileSync(join(directory, name), 'utf8'));
		} catch {
			meta = {};
		}
		agents.push({
			agentId,
			agentType: typeof meta.agentType === 'string' ? meta.agentType : '',
			description: typeof meta.description === 'string' ? meta.description : '',
			runner: typeof meta.runner === 'string' ? meta.runner : '',
			head: existsSync(transcript) ? edgeOf({ path: transcript, fromEnd: false }) : '',
			modifiedAt: existsSync(transcript) ? mtimeOf(transcript) : null,
			...existsSync(transcript) ? lastMovesOf(transcript) : { model: null, lastTool: null, lastAt: null }
		});
	}
	return agents;
};

/** The run ids a progress record names, in the order they first appear. */
export const recordedRunsOf = (progressText) => [...new Set((progressText ?? '').split('\n').flatMap((line) => {
	try {
		const held = JSON.parse(line);

		return typeof held?.run === 'string' ? [held.run] : [];
	} catch {
		return [];
	}
}))];

/** One reading of everything the café draws from. */
export const snapshotOf = ({ workspace, planNamed, transcriptsNamed, env = process.env, now = Date.now() }) => {
	const planPath = findPlan({ workspace, named: planNamed }),
		progressText = planPath === null ? null : textOrNull(beside(planPath, '.progress.jsonl')),
		transcripts = planPath === null
			? null
			: findTranscripts({ workspace, named: transcriptsNamed, recordedRuns: recordedRunsOf(progressText), planPath, now, env });

	return {
		workspace: resolve(workspace),
		now,
		planPath,
		planText: planPath === null ? null : textOrNull(planPath),
		sidecarText: planPath === null ? null : textOrNull(beside(planPath, '.plan.json')),
		sidecarPath: planPath === null ? null : beside(planPath, '.plan.json'),
		progressText,
		handbackPath: planPath === null ? null : beside(planPath, '.handback.md'),
		handbackText: planPath === null ? null : textOrNull(beside(planPath, '.handback.md')),
		boundaryMapText: textOrNull(join(workspace, 'boundary-map.yaml')),
		transcripts: transcripts === null
			? null
			: { directory: transcripts, run: basename(transcripts), journalText: textOrNull(join(transcripts, 'journal.jsonl')) ?? '', agents: agentsOf(transcripts) }
	};
};
