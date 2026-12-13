/**
 * The picture of a run, derived from one snapshot with the factory's own
 * readers. Pure: no disk, no clock but the one in the snapshot.
 *
 * Why the picture is a lifecycle. The lights-on factory is called a factory,
 * but what runs through it is not an assembly line. It is a software
 * development lifecycle with agents in it: an order (requirements), a reading
 * of the house (analysis), a plan with a class on every step (design), work
 * at many tables (build), the pass (verify), the reader's corner (review), a
 * table held for a person (decide), the counter (release), and the regulars'
 * book (learn), whose lessons come back to the door with the next order. So
 * the café lays out nine stations around the room, in that order, as a loop.
 *
 * Why lamps. A lamp burns only where a person decides: the order, the
 * reading (a person answers its questions), the plan's approval, a held step,
 * and final cut. Everywhere else the café is dark, and the agents work by the
 * cool glow of their own work. A lamp is `dark` before the run reaches it,
 * `waiting` when a person is needed there now, and `kept` once a person has
 * decided there.
 *
 * What it does NOT do: judge the run. Every word on a station is copied or
 * counted from the record; the café adds only where things stand.
 */

export const STATIONS = [
	{ id: 'order', name: 'The door', sdlc: 'Requirements', role: 'person', lamp: true },
	{ id: 'reading', name: 'The reading table', sdlc: 'Analysis', role: 'agent and person', lamp: true },
	{ id: 'plan', name: 'The planning desk', sdlc: 'Design', role: 'agent and person', lamp: true },
	{ id: 'work', name: 'The back tables', sdlc: 'Build', role: 'agents', lamp: false },
	{ id: 'pass', name: 'The pass', sdlc: 'Verify', role: 'agents', lamp: false },
	{ id: 'reader', name: 'The reader’s corner', sdlc: 'Review', role: 'agent', lamp: false },
	{ id: 'held', name: 'The held table', sdlc: 'Decide', role: 'person', lamp: true },
	{ id: 'counter', name: 'The counter', sdlc: 'Release', role: 'person', lamp: true },
	{ id: 'book', name: 'The regulars’ book', sdlc: 'Learn', role: 'everyone', lamp: false }
];

const STUCK_SECONDS = 600,
	safely = (notes, what, work, fallback) => {
		try {
			return work();
		} catch (thrown) {
			notes.push(`${what}: ${thrown instanceof Error ? thrown.message : String(thrown)}`);
			return fallback;
		}
	},
	titleOf = (planText) => /^#\s+(.+)$/mu.exec(planText ?? '')?.[1]?.trim() ?? null,
	orderOf = (planText) => {
		const lines = (planText ?? '').split('\n'),
			end = lines.findIndex((line, index) => index > 0 && /^##\s/u.test(line));

		return lines.slice(0, end === -1 ? lines.length : end)
			.filter((line) => !/^#\s/u.test(line))
			.join('\n')
			.trim();
	},
	hasSection = (planText, heading) => new RegExp(`^##\\s+${heading}\\s*$`, 'mu').test(planText ?? ''),
	sectionOf = (planText, heading) => {
		const lines = (planText ?? '').split('\n'),
			from = lines.findIndex((line) => new RegExp(`^##\\s+${heading}\\s*$`, 'u').test(line));

		if (from === -1) {
			return '';
		}
		const to = lines.findIndex((line, index) => index > from && /^##\s/u.test(line));

		return lines.slice(from + 1, to === -1 ? lines.length : to).join('\n').trim();
	},
	stepClassOf = ({ body, classes, step }) => classes?.[step] ?? /\*\*Class\*\*:\s*`?(\w+)`?/u.exec(body ?? '')?.[1] ?? null,
	lessonsOf = (lines) => {
		const lessons = [];

		for (const line of lines) {
			if (line.startsWith('### ')) {
				lessons.push({ heading: line.slice(4), body: '' });
			} else if (lessons.length > 0 && line.trim() !== '') {
				lessons.at(-1).body = `${lessons.at(-1).body} ${line}`.trim();
			}
		}
		return lessons;
	},
	labelOf = ({ agent, labelOfAgent }) => {
		const described = agent.description ?? '';

		if (/^(step:|gate:|barrier|check)/u.test(described)) {
			return described.replace(':', ' ');
		}
		return labelOfAgent === undefined ? described : labelOfAgent(agent.head ?? '');
	},
	roleOf = (agent) => ({ 'workflow-worker': 'worker', 'workflow-gate': 'gate', 'workflow-check': 'check' })[agent.agentType] ?? 'agent',
	stepOfLabel = (label) => /^step[ :](\S+)/u.exec(label ?? '')?.[1] ?? null;

/** The record as it stands now: the lines kept in the progress file, and the lines a poll would add from the live transcripts. */
export const recordOf = ({ snapshot, readers, notes }) => {
	const kept = readers.readProgressLines === undefined || snapshot.progressText === null
			? []
			: readers.readProgressLines(snapshot.progressText),
		live = snapshot.transcripts;

	if (live === null || readers.progressLinesOf === undefined) {
		return kept;
	}
	const agents = live.agents.map((agent) => ({ agentId: agent.agentId, agentType: agent.agentType, at: agent.lastAt ?? new Date(snapshot.now).toISOString() })),
		added = safely(notes, 'The live transcripts could not be read as a record yet', () => readers.progressLinesOf({
			journalText: live.journalText,
			run: live.run,
			agents,
			root: snapshot.workspace,
			held: kept
		}), []);

	return [...kept, ...added];
};

/** The picture of the run: stations, steps, the run, live agents and notes. */
export const derive = ({ snapshot, readers, factoryNotes = [], at = snapshot.now, replay = false }) => {
	const notes = [...factoryNotes],
		allLines = recordOf({ snapshot: replay ? { ...snapshot, transcripts: null } : snapshot, readers, notes }),
		lines = allLines.filter((line) => Date.parse(line.at) <= at || Number.isNaN(Date.parse(line.at))),
		planText = snapshot.planText,
		planSteps = planText === null || readers.readPlanSteps === undefined ? [] : safely(notes, 'The plan could not be read', () => readers.readPlanSteps(planText), []),
		block = snapshot.sidecarText === null || readers.readExecutionPlan === undefined
			? null
			: safely(notes, 'The sidecar could not be read', () => readers.readExecutionPlan({ path: snapshot.sidecarPath, text: snapshot.sidecarText }), null),
		ceiling = planText === null || readers.ceilingOf === undefined ? { name: 'Undo', stated: false } : safely(notes, 'The ceiling could not be read', () => readers.ceilingOf(planText), { name: 'Undo', stated: false }),
		completed = readers.completedStepsOf === undefined ? [] : safely(notes, 'Completed steps', () => readers.completedStepsOf(lines), []),
		held = block === null || readers.heldStepsOf === undefined ? [] : safely(notes, 'Held steps', () => readers.heldStepsOf({ block, ceiling: ceiling.name, completed }), []),
		runs = [...new Set(lines.map((line) => line.run))],
		liveRun = !replay && snapshot.transcripts !== null ? snapshot.transcripts.run : null,
		run = liveRun !== null && (runs.includes(liveRun) || runs.length === 0 || snapshot.transcripts.agents.length > 0) ? liveRun : runs.at(-1) ?? null,
		ofRun = lines.filter((line) => line.run === run),
		started = ofRun.find((line) => line.event.kind === 'runStarted'),
		// The last word stands: a person may record final cut after the run ended (`--said`).
		ended = ofRun.filter((line) => line.event.kind === 'runEnded').at(-1),
		groupOf = (step) => block?.groups?.find((group) => group.steps.includes(step))?.name ?? null,
		liveAgents = (() => {
			if (replay || snapshot.transcripts === null) {
				return [];
			}
			const settled = new Set(),
				startedIds = new Set();

			for (const line of snapshot.transcripts.journalText.split('\n')) {
				try {
					const entry = JSON.parse(line);

					if (entry?.type === 'started') {
						startedIds.add(entry.agentId);
					} else if (entry?.type === 'result' || entry?.type === 'failed') {
						settled.add(entry.agentId);
					}
				} catch {
					// A line being appended as we read it: the next reading has it whole.
				}
			}
			return snapshot.transcripts.agents
				.filter((agent) => startedIds.has(agent.agentId) && !settled.has(agent.agentId))
				.map((agent) => {
					const label = labelOf({ agent, labelOfAgent: readers.labelOfAgent }),
						silent = agent.modifiedAt === null ? null : Math.max(0, Math.floor((snapshot.now - agent.modifiedAt) / 1000));

					return {
						agentId: agent.agentId,
						role: roleOf(agent),
						label,
						step: stepOfLabel(label),
						group: /^gate (\S+)/u.exec(label)?.[1] ?? null,
						silentSeconds: silent,
						stuck: silent !== null && silent >= STUCK_SECONDS,
						model: agent.model,
						lastTool: agent.lastTool
					};
				});
		})(),
		lastOf = (filter) => ofRun.filter(filter).at(-1),
		steps = planSteps.map(({ step, title, body }) => {
			const workerLines = ofRun.filter((line) => line.agentType === 'workflow-worker' && line.step === step),
				answer = workerLines.at(-1),
				claim = lastOf((line) => line.event.kind === 'claim' && line.step === step),
				reworks = ofRun.filter((line) => (line.event.kind === 'gate' || line.event.kind === 'barrier'))
					.flatMap((line) => line.event.needsRework.filter((one) => one.step === step).map((one) => one.said)),
				isHeld = held.find((one) => one.step === step),
				sent = started?.event.groups?.some((group) => group.steps.includes(step)) ?? workerLines.length > 0,
				working = liveAgents.some((agent) => agent.role === 'worker' && agent.step === step),
				doneBefore = completed.includes(step) && !sent,
				place = isHeld ? 'held'
					: doneBefore ? 'counter'
						: run === null || !sent ? 'plan'
							: working || answer === undefined ? 'work'
								: claim !== undefined ? ended === undefined ? 'reader' : 'counter'
									: 'pass';

			return {
				step,
				title,
				group: groupOf(step),
				stepClass: stepClassOf({ body, classes: block?.classes, step }),
				place,
				working,
				status: isHeld ? 'held' : answer?.event.status ?? (doneBefore ? 'done' : sent ? 'waiting' : 'planned'),
				summary: answer?.event.summary ?? null,
				deviation: answer?.event.deviation ?? null,
				blocker: answer?.event.blocker ?? null,
				attempts: workerLines.length,
				reworks,
				heldFor: isHeld?.heldFor ?? null,
				claim: claim === undefined ? null : {
					claim: claim.event.claim,
					answer: claim.event.answer,
					evidence: claim.event.evidence,
					repair: claim.event.repair ?? null,
					inspect: claim.event.inspect ?? null
				}
			};
		}),
		gates = ofRun.filter((line) => line.event.kind === 'gate' || line.event.kind === 'barrier').map((line) => ({
			kind: line.event.kind,
			group: line.group,
			green: line.event.green,
			needsRework: line.event.needsRework,
			blocked: line.event.blocked,
			summary: line.event.summary,
			statusAnswer: line.event.statusAnswer ?? null
		})),
		claims = steps.filter((one) => one.claim !== null),
		planFaults = lastOf((line) => line.event.kind === 'planFaults')?.event.faults ?? [],
		lessons = readers.lessonLines === undefined ? [] : lessonsOf(safely(notes, 'Lessons', () => readers.lessonLines(lines), [])).filter((one) => one.heading !== ''),
		hasPlan = planSteps.length > 0,
		hasAnalysis = hasSection(planText, 'Impact Analysis'),
		liveOf = (role) => liveAgents.filter((agent) => agent.role === role),
		models = snapshot.transcripts?.agents.map((agent) => agent.model).filter((model) => model !== null) ?? [],
		rehearsal = (models.length > 0 && models.every((model) => model === ''))
			|| (steps.some((one) => one.summary !== null) && steps.filter((one) => one.summary !== null).every((one) => one.summary.startsWith('Rehearsal:'))),
		count = (filter) => steps.filter(filter).length,
		stations = {
			order: planText === null
				? { status: 'quiet', lamp: 'waiting', line: 'No order yet: a person writes one in plans/.' }
				: { status: 'done', lamp: 'kept', line: titleOf(planText) ?? 'An order', detail: orderOf(planText) },
			reading: hasAnalysis
				? { status: 'done', lamp: 'kept', line: 'Read, and a person answered its questions.', detail: sectionOf(planText, 'Impact Analysis') }
				: hasPlan
					? { status: 'skipped', lamp: 'dark', line: 'This plan went to the desk without a reading.' }
					: { status: planText === null ? 'quiet' : 'busy', lamp: planText === null ? 'dark' : 'waiting', line: planText === null ? 'Nothing to read yet.' : 'Waiting for /impact-analysis, and a person’s answers.' },
			plan: !hasPlan
				? { status: 'quiet', lamp: 'dark', line: 'No plan yet.' }
				: {
					status: block === null ? 'busy' : 'done',
					lamp: run === null ? 'waiting' : 'kept',
					line: run === null
						? block === null ? 'A plan without its sidecar yet.' : 'The plan waits for a person to approve it and start the run.'
						: `A person approved ${planSteps.length} step${planSteps.length === 1 ? '' : 's'}; the ceiling is ${ceiling.name}.`,
					ceiling: ceiling.name,
					boundaryMap: snapshot.boundaryMapText !== null,
					groups: block?.groups ?? []
				},
			work: {
				status: liveOf('worker').length > 0 ? 'busy'
					: steps.some((one) => ['notDone', 'noTaskBody', 'noFilesNamed'].includes(one.status)) ? 'trouble'
						: run !== null && steps.filter((one) => one.place !== 'held' && one.place !== 'plan').every((one) => one.summary !== null || one.status === 'done') && count((one) => one.summary !== null) > 0 ? 'done'
							: 'quiet',
				lamp: null,
				line: run === null ? 'The tables wait for a run.'
					: `${count((one) => one.summary !== null)} answered${liveOf('worker').length > 0 ? `, ${liveOf('worker').length} at work` : ''}${count((one) => one.deviation !== null) > 0 ? `, ${count((one) => one.deviation !== null)} with a deviation` : ''}.`
			},
			pass: {
				status: liveOf('gate').length > 0 ? 'busy'
					: gates.length === 0 ? 'quiet'
						: gates.at(-1).green ? (gates.at(-1).kind === 'barrier' ? 'done' : 'quiet') : 'trouble',
				lamp: null,
				line: gates.length === 0 ? 'No gate has run yet.'
					: `${gates.filter((gate) => gate.kind === 'gate').length} gate${gates.filter((gate) => gate.kind === 'gate').length === 1 ? '' : 's'}, ${gates.filter((gate) => gate.needsRework.length > 0).length} sent work back${gates.some((gate) => gate.kind === 'barrier') ? `; the barrier ${gates.filter((gate) => gate.kind === 'barrier').at(-1).green ? 'is green' : 'is not green'}` : ''}.`,
				gates
			},
			reader: {
				status: liveOf('check').length > 0 ? 'busy'
					: claims.length === 0 ? 'quiet'
						: claims.some((one) => one.claim.answer === 'notHeld') || planFaults.length > 0 ? 'trouble'
							: claims.some((one) => one.claim.answer === 'notProvable') ? 'question' : 'done',
				lamp: null,
				line: claims.length === 0 ? 'The reader has nothing to read yet.'
					: `${claims.filter((one) => one.claim.answer === 'held').length} held, ${claims.filter((one) => one.claim.answer === 'notHeld').length} not held, ${claims.filter((one) => one.claim.answer === 'notProvable').length} not provable.`,
				planFaults
			},
			held: held.length === 0
				? { status: 'quiet', lamp: 'dark', line: 'Nothing held for a person.' }
				: run === null
					? { status: 'quiet', lamp: 'dark', line: `${held.map((one) => `${one.step} (${one.stepClass})`).join(', ')} will wait here for a person.` }
					: {
					status: 'waiting',
					lamp: 'waiting',
					line: `${held.length} step${held.length === 1 ? '' : 's'} held for a person: ${held.map((one) => `${one.step} (${one.stepClass})`).join(', ')}.`,
					detail: snapshot.handbackText ?? null
				},
			counter: ended === undefined
				? { status: run === null ? 'quiet' : 'busy', lamp: 'dark', line: run === null ? 'Nothing to serve yet.' : 'The run is still going.' }
				: {
					status: 'done',
					lamp: ended.event.said === undefined ? 'waiting' : 'kept',
					line: ended.event.said === undefined
						? `The run ended ${ended.event.outcome}. Final cut is a person’s.`
						: `The run ended ${ended.event.outcome}. A person said: “${ended.event.said}”`,
					outcome: ended.event.outcome
				},
			book: { status: lessons.length === 0 ? 'quiet' : 'done', lamp: null, line: lessons.length === 0 ? 'No lesson written yet.' : `${lessons.length} lesson${lessons.length === 1 ? '' : 's'} for the next order.`, lessons }
		};

	return {
		workspace: snapshot.workspace,
		at,
		replay,
		rehearsal,
		plan: snapshot.planPath === null ? null : { path: snapshot.planPath, title: titleOf(planText), ceiling: ceiling.name },
		run: run === null ? null : {
			id: run,
			runner: run.startsWith('cp_') ? 'Copilot CLI' : run.startsWith('wf_') ? 'Claude Code' : null,
			startedAt: started?.at ?? null,
			endedAt: ended?.at ?? null,
			outcome: ended?.event.outcome ?? null,
			live: liveRun === run && ended === undefined,
			watching: snapshot.transcripts === null || replay ? 'the record' : 'the record and the live transcripts'
		},
		stations: STATIONS.map((station) => ({ ...station, ...stations[station.id] })),
		steps,
		live: liveAgents,
		counts: {
			steps: steps.length,
			answered: count((one) => one.summary !== null),
			held: held.length,
			claims: claims.length
		},
		notes
	};
};
