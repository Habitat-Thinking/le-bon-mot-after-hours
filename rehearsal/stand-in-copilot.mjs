#!/usr/bin/env node
/**
 * A stand-in for the `copilot` command, so the factory can run a rehearsal
 * with no model and no credentials.
 *
 * Why it exists. Le Bon Mot After Hours draws a real factory run. To try it,
 * show it, or work on it, you need a run, and a real one costs a model, a
 * token and a few minutes of a person's attention. The factory already lets a
 * run start any command in place of `copilot` (`FACTORY_COPILOT`), and its own
 * tests use a stand-in that answers at once. This one answers slowly and
 * unevenly, as a real run does, so there is something to watch: a worker that
 * reports a deviation, a gate that sends a step back once, and a check that
 * cannot prove one claim.
 *
 * What it does NOT do: it writes no file of the project and runs no command.
 * Every answer says so in its summary. The café shows a rehearsal as a
 * rehearsal, because every transcript line it writes names no model.
 *
 * It speaks Copilot CLI's JSON event stream on stdout, as the factory's own
 * stand-in does (`tests/copilot/fixtures/fake-copilot.mjs`), and keeps its
 * memory between agents in `REHEARSAL_STATE`, a directory the rehearsal makes.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2),
	valueOf = (flag) => args[args.indexOf(flag) + 1] ?? '',
	prompt = valueOf('-p'),
	agentType = valueOf('--agent'),
	pace = Number(process.env.REHEARSAL_PACE ?? '1') || 1,
	state = process.env.REHEARSAL_STATE ?? join(process.cwd(), '.rehearsal-state'),
	schemaText = prompt.split('It follows this JSON Schema:\n\n')[1] ?? '{}',
	schema = (() => {
		try {
			return JSON.parse(schemaText);
		} catch {
			return {};
		}
	})(),
	stepOf = () => /Source:\s*(\d+(?:\.\d+)*)\s+of\s/u.exec(prompt)?.[1] ?? '',
	sentBack = /sent the step back|sent this step back|gate sent/iu.test(prompt),
	sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000 * pace)),
	at = () => new Date().toISOString(),
	emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`),
	seenOnce = (name) => {
		mkdirSync(state, { recursive: true });
		const mark = join(state, name);

		if (existsSync(mark)) {
			return true;
		}
		writeFileSync(mark, at());
		return false;
	},
	SECONDS = { 'workflow-worker': 9, 'workflow-gate': 6, 'workflow-check': 12 },
	TOOLS = {
		'workflow-worker': ['git status --short', 'read the files the step names', 'edit the step\'s files', 'run the step\'s own tests'],
		'workflow-gate': ['make workflow-gate', 'read the gate log'],
		'workflow-check': ['git diff', 'read a test file', 'node .claude/workflow/bin/validate-plan.js']
	},
	workerAnswer = () => {
		const step = stepOf();

		if (step === '1.2' && !sentBack) {
			return {
				kind: 'step', step, status: 'doneWithDeviation',
				summary: `Rehearsal: no model, nothing written. Step ${step} answered as a worker would.`,
				filesWritten: [],
				deviation: 'Rounded prices half up, as the menu board shows them, not half even as the step said.'
			};
		}
		return {
			kind: 'step', step, status: 'done',
			summary: `Rehearsal: no model, nothing written. Step ${step} answered as a worker would${sentBack ? ', after the gate sent it back' : ''}.`,
			filesWritten: []
		};
	},
	gateAnswer = () => {
		const kind = schema.properties?.kind?.enum?.[0] ?? 'gate',
			group = schema.properties?.group?.enum?.[0] ?? '',
			firstOfA = kind === 'gate' && group === 'A' && !seenOnce('gate-A');

		return {
			kind, group,
			green: !firstOfA,
			needsRework: firstOfA ? [{ step: '1.3', said: 'The price test asserts nothing about rounding, so the deviation in 1.2 goes unchecked.' }] : [],
			blocked: 'none',
			summary: firstOfA ? 'Rehearsal: one step sent back for rework.' : 'Rehearsal: the tree is green.',
			...kind === 'barrier' ? { statusAnswer: 'Rehearsal: tests 12 passed, 12 total' } : {}
		};
	},
	checkAnswer = () => {
		const steps = schema.properties?.claims?.items?.properties?.step?.enum ?? [];

		return {
			claims: steps.map((step) => step === '2.1'
				? {
					step, claim: 'The board lists dishes in menu order.', answer: 'notProvable',
					evidence: 'src/board.js permits the order, and no test reads the order of the board.',
					repair: 'needsAssertion', inspect: 'Reverse the order in src/board.js and run the tests: they stay green.'
				}
				: { step, claim: `Step ${step} is done.`, answer: 'held', evidence: `Rehearsal: the step's file and the test that asserts it (step ${step}).` }),
			planFaults: []
		};
	},
	ANSWERS = { 'workflow-worker': workerAnswer, 'workflow-gate': gateAnswer, 'workflow-check': checkAnswer };

writeFileSync(valueOf('--usage-output-file'), JSON.stringify({ tokenDetails: { cache_read: { tokenCount: 0 } } }));
emit({ type: 'user.message', timestamp: at(), data: { content: prompt } });

const tools = TOOLS[agentType] ?? ['git status --short'],
	share = (SECONDS[agentType] ?? 6) / tools.length;

for (const [index, command] of tools.entries()) {
	await sleep(share * (0.6 + Math.random() * 0.8));
	emit({ type: 'assistant.message', timestamp: at(), data: { messageId: `m${index}`, requestId: `r${index}`, content: '', outputTokens: 0, model: '', toolRequests: [{ toolCallId: `t${index}`, name: 'bash', arguments: { command } }] } });
	emit({ type: 'tool.execution_complete', timestamp: at(), data: { toolCallId: `t${index}`, success: true } });
}
const answer = (ANSWERS[agentType] ?? gateAnswer)();

emit({ type: 'assistant.message', timestamp: at(), data: { messageId: 'mz', requestId: 'rz', content: JSON.stringify(answer), outputTokens: 0, model: '' } });
emit({ type: 'result', timestamp: at(), sessionId: 'rehearsal', exitCode: 0 });
