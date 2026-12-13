/*
 * Le Bon Mot, after hours: the page.
 *
 * It draws the café once, then moves what changes: lamps, figures, glows and
 * tickets, from the picture the server streams (`/events`). Everything said on
 * screen comes from that picture; the page adds only where things stand.
 *
 * The room is laid out as a loop, clockwise from the door: the order, the
 * reading table, the planning desk, the back tables, the pass, the reader's
 * corner, the held table, the counter and the regulars' book, whose lessons go
 * back to the door with the next order. A lamp burns only where a person
 * decides; agents work by their own cool glow.
 */
(() => {
	'use strict';

	const SVG = 'http://www.w3.org/2000/svg',
		svg = document.getElementById('cafe'),
		el = (tag, attrs = {}, parent = svg) => {
			const node = document.createElementNS(SVG, tag);

			for (const [name, value] of Object.entries(attrs)) {
				node.setAttribute(name, String(value));
			}
			parent.appendChild(node);
			return node;
		},
		text = (content, attrs, parent) => {
			const node = el('text', attrs, parent);

			node.textContent = content;
			return node;
		},
		clip = (value, size) => value.length > size ? `${value.slice(0, size - 1)}…` : value;

	/* Where each station stands, and what it holds. */
	const PLACES = {
		order: { label: [128, 650], lamp: [205, 318], person: [150, 548], wallLamp: true },
		reading: { label: [330, 650], lamp: [330, 547], person: [268, 560], agent: [394, 560], table: [330, 572] },
		plan: { label: [628, 650], lamp: [688, 538], person: [628, 538] },
		work: { label: [990, 712], area: [770, 1210, 520, 680] },
		pass: { label: [1355, 560], agent: [1392, 418] },
		reader: { label: [1478, 792], agent: [1488, 708] },
		held: { label: [1190, 846], lamp: [1222, 748], table: [1190, 766] },
		counter: { label: [780, 846], lamp: [612, 734], person: [700, 736] },
		book: { label: [352, 818], lectern: [352, 756] }
	};

	const FLOW = [[150, 690], [330, 690], [628, 692], [800, 742], [1180, 742], [1352, 602], [1488, 830], [1190, 888], [780, 888], [352, 860], [120, 778]];

	/* Static scene */

	const defs = el('defs');
	const gradient = (id, kind, stops, attrs = {}) => {
		const node = el(kind, { id, ...attrs }, defs);

		for (const [offset, color, opacity = 1] of stops) {
			el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, node);
		}
		return node;
	};

	gradient('wall', 'linearGradient', [['0', '#1c1410'], ['1', '#0e0a08']], { x1: 0, y1: 0, x2: 0, y2: 1 });
	gradient('floor', 'linearGradient', [['0', '#21160f'], ['1', '#0c0806']], { x1: 0, y1: 0, x2: 0, y2: 1 });
	gradient('window', 'linearGradient', [['0', '#0b1422'], ['1', '#18273c']], { x1: 0, y1: 0, x2: 0, y2: 1 });
	gradient('lamp-glow', 'radialGradient', [['0', '#ffe6a8', 0.95], ['0.18', '#f2bd5c', 0.55], ['0.55', '#d9a441', 0.12], ['1', '#d9a441', 0]]);
	gradient('agent-glow', 'radialGradient', [['0', '#d8fff4', 0.85], ['0.3', '#7fd6c2', 0.35], ['1', '#7fd6c2', 0]]);
	gradient('ember-glow', 'radialGradient', [['0', '#ffd0c0', 0.85], ['0.3', '#c4553a', 0.4], ['1', '#c4553a', 0]]);
	gradient('brass', 'radialGradient', [['0', '#f1d48c'], ['0.7', '#b8893a'], ['1', '#5d4219']]);
	gradient('vignette', 'radialGradient', [['0.55', '#000', 0], ['1', '#000', 0.78]], { cx: '50%', cy: '48%', r: '75%' });
	const grain = el('filter', { id: 'grain', x: 0, y: 0, width: '100%', height: '100%' }, defs);

	el('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.85, numOctaves: 2, stitchTiles: 'stitch', result: 'noise' }, grain);
	el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0.85  0 0 0 0 0.72  0 0 0 0 0.52  0 0 0 0.06 0' }, grain);

	el('rect', { x: 0, y: 0, width: 1600, height: 432, fill: 'url(#wall)' });
	el('rect', { x: 0, y: 432, width: 1600, height: 468, fill: 'url(#floor)' });
	for (let x = -400; x <= 2000; x += 120) {
		el('line', { x1: 800 + (x - 800) * 0.42, y1: 432, x2: x, y2: 900, stroke: '#000', 'stroke-opacity': 0.35, 'stroke-width': 1 });
	}
	for (const y of [470, 525, 595, 680, 780, 895]) {
		el('line', { x1: 0, y1: y, x2: 1600, y2: y, stroke: '#000', 'stroke-opacity': 0.18 });
	}
	el('rect', { x: 0, y: 330, width: 1600, height: 4, fill: '#3a2818' });
	for (let x = 20; x < 1600; x += 110) {
		el('rect', { x, y: 348, width: 92, height: 68, fill: 'none', stroke: '#2a1c12', 'stroke-width': 2 });
	}
	el('rect', { x: 0, y: 428, width: 1600, height: 6, fill: '#3a2818' });

	const shelves = (x, width, top) => {
		el('rect', { x, y: top, width, height: 428 - top, fill: '#160f0b', stroke: '#2e2016', 'stroke-width': 3 });
		const colours = ['#4a2f22', '#2f3a2a', '#5a4428', '#3a2430', '#6b5232', '#2a2f3f', '#4d3a24'];
		let seed = x;

		for (let shelf = top + 14; shelf < 410; shelf += 46) {
			el('rect', { x: x + 3, y: shelf + 34, width: width - 6, height: 4, fill: '#2e2016' });
			for (let bx = x + 6; bx < x + width - 10;) {
				seed = (seed * 9301 + 49297) % 233280;
				const bw = 6 + (seed % 9),
					bh = 22 + (seed % 12);

				el('rect', { x: bx, y: shelf + 34 - bh, width: bw, height: bh, fill: colours[seed % colours.length], opacity: 0.8 });
				bx += bw + 1;
			}
		}
	};

	shelves(212, 178, 150);
	shelves(1050, 182, 150);
	shelves(1470, 112, 140);

	const windowAt = (x) => {
		const g = el('g');

		el('path', { d: `M${x} 330 V170 a55 55 0 0 1 110 0 V330 Z`, fill: 'url(#window)', stroke: '#3a2818', 'stroke-width': 6 }, g);
		el('line', { x1: x + 55, y1: 120, x2: x + 55, y2: 330, stroke: '#3a2818', 'stroke-width': 4 }, g);
		el('line', { x1: x, y1: 230, x2: x + 110, y2: 230, stroke: '#3a2818', 'stroke-width': 4 }, g);
		const rain = el('g', { class: 'rain', 'clip-path': `url(#clip-${x})` }, g),
			clipPath = el('clipPath', { id: `clip-${x}` }, defs);

		el('path', { d: `M${x} 330 V170 a55 55 0 0 1 110 0 V330 Z` }, clipPath);
		for (let i = 0; i < 16; i += 1) {
			const line = el('line', { x1: x + 4 + i * 7, y1: 110, x2: x + 1 + i * 7, y2: 130 }, rain);

			line.style.animationDelay = `${(i * 0.37) % 1.1}s`;
			line.style.animationDuration = `${0.9 + (i % 4) * 0.15}s`;
		}
	};

	windowAt(430);
	windowAt(905);

	// The door, where the order comes in.
	el('path', { d: 'M70 430 V250 a52 52 0 0 1 104 0 V430 Z', fill: '#1e140e', stroke: '#3a2818', 'stroke-width': 5 });
	el('rect', { x: 84, y: 262, width: 76, height: 70, fill: 'none', stroke: '#2e2016', 'stroke-width': 2 });
	el('rect', { x: 84, y: 344, width: 76, height: 70, fill: 'none', stroke: '#2e2016', 'stroke-width': 2 });
	el('circle', { cx: 160, cy: 352, r: 3.5, fill: '#b8893a' });

	// The boundary map, pinned above the planning desk.
	el('rect', { x: 572, y: 168, width: 120, height: 128, fill: '#2a1d12', stroke: '#3a2818', 'stroke-width': 4 });
	el('rect', { x: 584, y: 180, width: 96, height: 104, fill: '#cdbd98', opacity: 0.75, transform: 'rotate(-2 632 232)' });
	for (const [x1, y1, x2, y2] of [[592, 200, 670, 214], [596, 226, 660, 240], [590, 256, 672, 248]]) {
		el('line', { x1, y1, x2, y2, stroke: '#5a4428', 'stroke-width': 1.4, opacity: 0.8 });
	}
	el('rect', { x: 640, y: 232, width: 34, height: 40, fill: 'none', stroke: '#8a3a2a', 'stroke-width': 2, opacity: 0.8 });
	el('circle', { cx: 632, cy: 184, r: 4, fill: '#8a3a2a' });

	// The clock: brass, and three minutes late, as it always is.
	const clock = el('g', { class: 'clock' });

	el('circle', { cx: 800, cy: 108, r: 60, fill: 'url(#brass)' }, clock);
	el('circle', { cx: 800, cy: 108, r: 50, fill: '#e6d7b3', opacity: 0.9 }, clock);
	for (let i = 0; i < 12; i += 1) {
		const angle = (i * Math.PI) / 6;

		el('line', { x1: 800 + Math.sin(angle) * 42, y1: 108 - Math.cos(angle) * 42, x2: 800 + Math.sin(angle) * 47, y2: 108 - Math.cos(angle) * 47, stroke: '#3a2818', 'stroke-width': i % 3 === 0 ? 3 : 1.4 }, clock);
	}
	const hourHand = el('line', { x1: 800, y1: 108, x2: 800, y2: 82, stroke: '#2a1d12', 'stroke-width': 4, 'stroke-linecap': 'round' }, clock),
		minuteHand = el('line', { x1: 800, y1: 108, x2: 800, y2: 70, stroke: '#2a1d12', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, clock);

	el('circle', { cx: 800, cy: 108, r: 3.5, fill: '#2a1d12' }, clock);
	el('title', {}, clock).textContent = 'The café’s clock runs three minutes late. The ledger keeps the real time.';
	text('Le Bon Mot', { x: 800, y: 205, 'text-anchor': 'middle', fill: '#d9a441', 'font-family': 'var(--serif)', 'font-size': 30, 'font-style': 'italic', opacity: 0.85 });
	text('after hours', { x: 800, y: 228, 'text-anchor': 'middle', fill: '#b9a888', 'font-family': 'var(--serif)', 'font-size': 14, 'letter-spacing': 4, opacity: 0.75 });

	// The pass: the hatch to the kitchen, with its bell.
	el('rect', { x: 1268, y: 230, width: 172, height: 170, fill: '#050403', stroke: '#3a2818', 'stroke-width': 6 });
	el('rect', { x: 1258, y: 398, width: 192, height: 14, fill: '#3a2818' });
	el('rect', { x: 1262, y: 440, width: 186, height: 26, fill: '#2b1d13', stroke: '#3a2818', 'stroke-width': 2 });
	el('path', { d: 'M1418 440 a10 10 0 0 1 20 0 Z', fill: '#b8893a' });

	// The flow: the lifecycle, round the room.
	const smooth = (points) => {
		const n = points.length;
		let d = `M${points[0][0]} ${points[0][1]}`;

		for (let i = 0; i < n; i += 1) {
			const p0 = points[(i - 1 + n) % n],
				p1 = points[i],
				p2 = points[(i + 1) % n],
				p3 = points[(i + 2) % n];

			d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
		}
		return `${d} Z`;
	};

	el('path', { d: smooth(FLOW), class: 'flow' });

	/* Furniture */

	const furniture = el('g', { class: 'furniture' }),
		tableAt = (x, y, rx = 58, parent = furniture) => {
			el('rect', { x: x - 4, y, width: 8, height: 46, fill: '#1a110b' }, parent);
			el('ellipse', { cx: x, cy: y, rx, ry: rx * 0.28, fill: '#3a2818', stroke: '#4d3622', 'stroke-width': 1.5 }, parent);
		},
		chairAt = (x, y, parent = furniture) => {
			el('path', { d: `M${x - 14} ${y} v-46 h28 v46 M${x - 14} ${y - 18} h28`, fill: 'none', stroke: '#2e2016', 'stroke-width': 4 }, parent);
		};

	tableAt(330, 572);
	el('rect', { x: 552, y: 540, width: 152, height: 12, fill: '#3a2818' }, furniture);
	el('rect', { x: 560, y: 552, width: 10, height: 64, fill: '#1a110b' }, furniture);
	el('rect', { x: 686, y: 552, width: 10, height: 64, fill: '#1a110b' }, furniture);
	el('rect', { x: 1352, y: 690, width: 58, height: 8, fill: '#3a2818' }, furniture);
	el('rect', { x: 1376, y: 698, width: 8, height: 40, fill: '#1a110b' }, furniture);
	el('path', { d: 'M1446 742 v-74 q0 -26 40 -26 q40 0 40 26 v74 Z', fill: '#2e1a14', stroke: '#47281d', 'stroke-width': 2 }, furniture);
	el('rect', { x: 1438, y: 700, width: 98, height: 22, rx: 8, fill: '#3a2018' }, furniture);
	tableAt(1190, 766, 50);
	chairAt(1150, 768);
	el('rect', { x: 552, y: 746, width: 456, height: 18, fill: '#3e2a1a', stroke: '#4d3622', 'stroke-width': 1.5 }, furniture);
	el('rect', { x: 562, y: 764, width: 436, height: 56, fill: '#24170f' }, furniture);
	for (let x = 590; x < 1000; x += 70) {
		el('rect', { x, y: 772, width: 46, height: 40, fill: 'none', stroke: '#33231a', 'stroke-width': 2 }, furniture);
	}
	el('path', { d: 'M332 800 L344 756 h16 L372 800 Z', fill: '#2b1d13' }, furniture);
	el('path', { d: 'M318 758 l34 -16 l34 16 l-34 10 Z', fill: '#d8c8a2', opacity: 0.85 }, furniture);
	el('line', { x1: 352, y1: 742, x2: 352, y2: 768, stroke: '#8c7a5a', 'stroke-width': 1 }, furniture);

	/* Living things: lamps, people, agents */

	const lamps = {},
		people = {},
		lampAt = (id, [x, y], wall) => {
			const g = el('g', { class: 'lamp lamp-dark' });

			el('circle', { cx: x, cy: y - 10, r: 150, fill: 'url(#lamp-glow)', class: 'lamp-glow' }, g);
			el('circle', { cx: x, cy: y - 10, r: 22, class: 'lamp-ring' }, g);
			if (wall) {
				el('path', { d: `M${x - 10} ${y + 6} h20 l-4 -8 h-12 Z`, fill: '#b8893a' }, g);
			} else {
				el('ellipse', { cx: x, cy: y, rx: 11, ry: 5, fill: '#8a6a32' }, g);
				el('path', { d: `M${x - 7} ${y - 2} q7 -24 14 0`, fill: 'none', stroke: '#e9dcc0', 'stroke-opacity': 0.35, 'stroke-width': 1.4 }, g);
			}
			el('path', { d: `M${x} ${y - 20} q5 8 0 12 q-5 -4 0 -12`, fill: '#ffd98a', class: 'lamp-flame' }, g);
			lamps[id] = g;
		},
		figure = ({ x, y, seated = false, kind, parent }) => {
			const g = el('g', { class: kind }, parent),
				h = seated ? 40 : 62;

			if (kind.startsWith('agent')) {
				el('circle', { cx: x, cy: y - h + 6, r: 34, fill: 'url(#agent-glow)', class: 'agent-glow' }, g);
			}
			const body = `M${x - 21} ${y} L${x - 17} ${y - h + 30} Q${x} ${y - h + 18} ${x + 17} ${y - h + 30} L${x + 21} ${y} Z`;

			el('path', { d: body, class: kind.startsWith('agent') ? 'agent-body' : 'person-body' }, g);
			el('circle', { cx: x, cy: y - h + 8, r: 12, class: kind.startsWith('agent') ? 'agent-body' : 'person-body' }, g);
			el('path', { d: `${body} M${x + 12} ${y - h + 8} a12 12 0 1 1 0 -0.1`, class: kind.startsWith('agent') ? 'agent-rim' : 'person-rim' }, g);
			return g;
		};

	for (const [id, place] of Object.entries(PLACES)) {
		if (place.lamp) {
			lampAt(id, place.lamp, place.wallLamp);
		}
	}
	const figures = el('g', { class: 'figures' });

	people.order = figure({ x: PLACES.order.person[0], y: PLACES.order.person[1], kind: 'person absent', parent: figures });
	el('rect', { x: 162, y: 500, width: 14, height: 18, fill: '#e9dcc0', transform: 'rotate(12 169 509)' }, people.order);
	people.reading = figure({ x: PLACES.reading.person[0], y: PLACES.reading.person[1], seated: true, kind: 'person absent', parent: figures });
	people.plan = figure({ x: PLACES.plan.person[0], y: PLACES.plan.person[1], kind: 'person absent', parent: figures });
	people.counter = figure({ x: PLACES.counter.person[0], y: PLACES.counter.person[1], kind: 'person absent', parent: figures });
	const readingAgent = figure({ x: PLACES.reading.agent[0], y: PLACES.reading.agent[1], seated: true, kind: 'agent', parent: figures }),
		gateAgent = figure({ x: PLACES.pass.agent[0], y: PLACES.pass.agent[1], kind: 'agent', parent: figures }),
		checkAgent = figure({ x: PLACES.reader.agent[0], y: PLACES.reader.agent[1], seated: true, kind: 'agent', parent: figures });

	chairAt(PLACES.reading.person[0] - 2, 600, furniture);
	chairAt(PLACES.reading.agent[0] + 2, 600, furniture);

	const tablesLayer = el('g', { class: 'tables' }),
		workers = el('g', { class: 'workers' }),
		ticketsLayer = el('g', { class: 'tickets' }),
		labels = el('g', { class: 'labels' });

	el('rect', { x: 0, y: 0, width: 1600, height: 900, filter: 'url(#grain)', 'pointer-events': 'none' });
	el('rect', { x: 0, y: 0, width: 1600, height: 900, fill: 'url(#vignette)', 'pointer-events': 'none' });

	/* Labels, one per station, each a way into its record */

	const stationNodes = {};
	const STATION_IDS = ['order', 'reading', 'plan', 'work', 'pass', 'reader', 'held', 'counter', 'book'];

	for (const id of STATION_IDS) {
		const [x, y] = PLACES[id].label,
			g = el('g', { class: 'station', tabindex: 0, role: 'button', 'data-station': id }, labels);

		el('rect', { x: x - 110, y: y - 20, width: 220, height: 56, fill: 'transparent' }, g);
		const name = text('', { x, y, 'text-anchor': 'middle', class: 'station-label' }, g),
			sdlc = text('', { x, y: y + 15, 'text-anchor': 'middle', class: 'station-sdlc' }, g),
			line = text('', { x, y: y + 31, 'text-anchor': 'middle', class: 'station-line' }, g),
			mark = text('', { x: x + 104, y, class: 'status-mark' }, g);

		stationNodes[id] = { g, name, sdlc, line, mark };
		g.addEventListener('click', () => openPanel(id));
		g.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				openPanel(id);
			}
		});
	}

	/* Updating */

	let state = null;
	let openStation = null;
	const tickets = new Map(),
		tables = new Map();

	const workTables = (steps) => {
		const sent = steps.filter((one) => one.place !== 'held' && one.group !== null && (one.status !== 'planned' || one.place === 'work' || one.place === 'pass' || one.place === 'reader' || one.place === 'counter')),
			groups = [...new Set(sent.map((one) => one.group))],
			[left, right, top, bottom] = PLACES.work.area,
			rowHeight = groups.length <= 1 ? 0 : Math.min(90, (bottom - top - 40) / (groups.length - 1)),
			positions = new Map();

		groups.forEach((group, row) => {
			const inRow = sent.filter((one) => one.group === group),
				gap = (right - left) / (inRow.length + 1);

			inRow.forEach((one, index) => positions.set(one.step, [left + gap * (index + 1), top + row * rowHeight]));
		});
		return positions;
	};

	const ticketFor = (one) => {
		if (tickets.has(one.step)) {
			return tickets.get(one.step);
		}
		const g = el('g', { class: 'ticket' }, ticketsLayer);

		el('rect', { x: -11, y: -15, width: 22, height: 28, rx: 1.5, class: 'ticket-card' }, g);
		text(one.step, { x: 0, y: 3, class: 'ticket-text' }, g);
		el('circle', { cx: 9, cy: -12, r: 4.5, class: 'seal', opacity: 0 }, g);
		el('title', {}, g);
		g.style.transform = 'translate(628px, 540px)';
		g.style.opacity = '0';
		tickets.set(one.step, g);
		return g;
	};

	const placeTickets = (steps, positions) => {
		const counts = {};
		const slot = (place) => {
			counts[place] = (counts[place] ?? 0) + 1;
			return counts[place] - 1;
		};

		for (const one of steps) {
			const g = ticketFor(one),
				index = slot(one.place);
			let x = 628,
				y = 530;

			if (one.place === 'plan') {
				x = 576 + (index % 5) * 25;
				y = 528 - Math.floor(index / 5) * 8;
			} else if (one.place === 'work') {
				[x, y] = positions.get(one.step) ?? [990, 600];
				x -= 22;
				y -= 6;
			} else if (one.place === 'pass') {
				x = 1282 + index * 26;
				y = 446;
			} else if (one.place === 'reader') {
				x = 1362 + (index % 3) * 22;
				y = 676 - Math.floor(index / 3) * 30;
			} else if (one.place === 'held') {
				x = 1176 + index * 24;
				y = 748;
			} else if (one.place === 'counter') {
				x = 744 + (index % 9) * 27;
				y = 736 - Math.floor(index / 9) * 30;
			}
			g.style.transform = `translate(${x}px, ${y}px)`;
			g.style.opacity = '1';
			g.classList.toggle('working', one.working);
			const seal = g.querySelector('circle'),
				answer = one.claim?.answer,
				sealClass = answer !== undefined ? `seal-${answer}`
					: ['notDone', 'noTaskBody', 'noFilesNamed'].includes(one.status) ? 'seal-trouble'
						: one.deviation !== null ? 'seal-deviation' : null;

			seal.setAttribute('class', `seal ${sealClass ?? ''}`);
			seal.setAttribute('opacity', sealClass === null ? 0 : 1);
			g.querySelector('title').textContent = `Step ${one.step}: ${one.title} (${one.stepClass ?? 'no class'}) — ${say(one.status)}${one.claim ? `; the check: ${say(one.claim.answer)}` : ''}`;
		}
		for (const [step, g] of tickets) {
			if (!steps.some((one) => one.step === step)) {
				g.style.opacity = '0';
			}
		}
	};

	const drawTables = (positions, steps) => {
		for (const [step, [x, y]] of positions) {
			if (!tables.has(step)) {
				const t = el('g', {}, tablesLayer);

				tableAt(x, y + 22, 34, t);
				const agent = figure({ x: x + 4, y: y + 12, seated: true, kind: 'agent', parent: workers });

				tables.set(step, { t, agent });
			}
		}
		for (const [step, { t, agent }] of tables) {
			const one = steps.find((candidate) => candidate.step === step),
				live = state.live.find((candidate) => candidate.role === 'worker' && candidate.step === step);

			t.style.opacity = positions.has(step) ? '1' : '0';
			agent.style.opacity = one?.working ? '1' : positions.has(step) ? '0.18' : '0';
			agent.classList.toggle('working', Boolean(one?.working));
			agent.classList.toggle('stuck', Boolean(live?.stuck));
		}
	};

	const LAMP_BY_STATION = { order: 'order', reading: 'reading', plan: 'plan', held: 'held', counter: 'counter' };

	const formatSeconds = (seconds) => seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;

	const update = (next) => {
		state = next;
		if (state.error) {
			document.getElementById('notes').textContent = state.error;
			return;
		}
		const clockAt = new Date((state.clockAt ?? Date.now()) - 180000),
			hours = clockAt.getHours() % 12 + clockAt.getMinutes() / 60,
			minutes = clockAt.getMinutes() + clockAt.getSeconds() / 60;

		hourHand.setAttribute('transform', `rotate(${hours * 30} 800 108)`);
		minuteHand.setAttribute('transform', `rotate(${minutes * 6} 800 108)`);

		const run = state.run,
			elapsed = run?.startedAt ? Math.max(0, Math.round(((run.endedAt ? Date.parse(run.endedAt) : state.clockAt) - Date.parse(run.startedAt)) / 1000)) : null;

		document.getElementById('run-line').textContent = [
			state.plan?.title ? `“${state.plan.title}”` : 'No plan yet',
			run ? `${run.runner ?? 'a run'} · ${run.id}` : 'no run yet',
			elapsed === null ? null : `${run.endedAt ? 'took' : 'for'} ${formatSeconds(elapsed)}`,
			`${state.counts.answered} of ${state.counts.steps} steps answered${state.counts.held ? `, ${state.counts.held} held` : ''}`
		].filter(Boolean).join(' · ');
		document.getElementById('badges').innerHTML = [
			state.replay ? `<span class="badge">Replay ×${state.speed}</span>` : run?.live ? '<span class="badge live">Live</span>' : '<span class="badge">The record</span>',
			state.rehearsal ? '<span class="badge rehearsal">Rehearsal · no model</span>' : ''
		].join('');

		for (const station of state.stations) {
			const nodes = stationNodes[station.id];

			nodes.name.textContent = station.name;
			nodes.sdlc.textContent = station.sdlc;
			nodes.line.textContent = clip(station.line ?? '', 40);
			nodes.mark.textContent = station.status === 'trouble' ? '✕' : station.status === 'question' ? '?' : station.status === 'busy' ? '…' : '';
			nodes.mark.setAttribute('class', `status-mark status-${station.status}`);
			const lampId = LAMP_BY_STATION[station.id];

			if (lampId && lamps[lampId]) {
				lamps[lampId].setAttribute('class', `lamp lamp-${station.lamp ?? 'dark'}`);
			}
			if (people[station.id]) {
				people[station.id].classList.toggle('absent', !(station.lamp === 'kept' || (station.id === 'order' && station.status === 'done')));
			}
		}
		const liveRole = (role) => state.live.filter((one) => one.role === role);

		gateAgent.classList.toggle('working', liveRole('gate').length > 0);
		gateAgent.style.opacity = liveRole('gate').length > 0 ? '1' : '0.25';
		checkAgent.classList.toggle('working', liveRole('check').length > 0);
		checkAgent.style.opacity = liveRole('check').length > 0 ? '1' : '0.3';
		const reading = state.stations.find((one) => one.id === 'reading');

		readingAgent.style.opacity = reading.status === 'done' ? '0.35' : reading.status === 'busy' ? '0.9' : '0.15';

		const positions = workTables(state.steps);

		drawTables(positions, state.steps);
		placeTickets(state.steps, positions);

		document.getElementById('live').innerHTML = state.live.map((agent) => `<span class="chip${agent.stuck ? ' stuck' : ''}">${escape(agent.label || agent.role)} · ${escape(agent.lastTool ? clip(agent.lastTool.what || agent.lastTool.name, 48) : 'at work')}${agent.silentSeconds === null ? '' : ` · quiet ${formatSeconds(agent.silentSeconds)}${agent.stuck ? ' · stuck' : ''}`}</span>`).join('');
		document.getElementById('notes').textContent = [`Watching ${state.run?.watching ?? 'the plan'}.`, ...state.notes].join(' ');
		if (openStation !== null) {
			fillPanel(openStation);
		}
	};

	/* The panel: each station's own record */

	const WORDS = {
		held: 'held', notHeld: 'not held', notProvable: 'not provable',
		resendStep: 'send the step to a worker again', needsAssertion: 'add the test that states it', needsNewStep: 'the plan needs a new step first',
		planDisagreement: 'repair the plan, not the code', aboveItsClass: 'it reaches above its class: a person decides',
		done: 'done', doneWithDeviation: 'done, with a deviation', notDone: 'not done', noTaskBody: 'sent no task', noFilesNamed: 'named no files',
		waiting: 'waiting', planned: 'planned'
	},
		say = (word) => WORDS[word] ?? word;
	const escape = (value) => String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
	const record = (name, label) => `<p><a href="/record?name=${name}" target="_blank" rel="noopener">${label}</a></p>`;

	const bodyOf = (id) => {
		const station = state.stations.find((one) => one.id === id),
			steps = state.steps;

		switch (id) {
		case 'order':
			return `${station.detail ? `<pre>${escape(station.detail)}</pre>` : ''}${record('plan', 'Open the plan')}`;
		case 'reading':
			return `${station.detail ? `<pre>${escape(station.detail)}</pre>` : ''}${record('plan', 'Open the plan')}`;
		case 'plan':
			return `<h3>The steps, and the class of each</h3><ul>${steps.map((one) => `<li><strong>${escape(one.step)}</strong> ${escape(one.title)} — <em>${escape(one.stepClass ?? 'no class')}</em>${one.group ? `, group ${escape(one.group)}` : ''}</li>`).join('')}</ul>
				<p>The ceiling of an unattended run: <strong>${escape(station.ceiling ?? 'Undo')}</strong>. ${station.boundaryMap ? 'A boundary map is pinned on the wall.' : 'No boundary map.'}</p>
				${record('sidecar', 'Open the sidecar')}${station.boundaryMap ? record('boundary-map', 'Open the boundary map') : ''}`;
		case 'work':
			return `<ul>${steps.filter((one) => one.place !== 'plan' && one.place !== 'held').map((one) => {
				const live = state.live.find((agent) => agent.role === 'worker' && agent.step === one.step);

				return `<li><strong>${escape(one.step)}</strong> ${escape(one.title)} — ${escape(say(one.status))}${one.attempts > 1 ? ` (${one.attempts} attempts)` : ''}${live ? ` · now: ${escape(live.lastTool?.what ?? 'starting')}` : ''}
					${one.summary ? `<br><em>${escape(one.summary)}</em>` : ''}${one.deviation ? `<br>Deviation: ${escape(one.deviation)}` : ''}${one.blocker ? `<br>Blocker: ${escape(one.blocker)}` : ''}
					${one.reworks.map((said) => `<br>Sent back: ${escape(said)}`).join('')}</li>`;
			}).join('') || '<li>No step has reached the tables yet.</li>'}</ul>${record('progress', 'Open the progress record')}`;
		case 'pass':
			return `<ul>${(station.gates ?? []).map((gate) => `<li><strong>${gate.kind === 'barrier' ? 'The barrier' : `Gate ${escape(gate.group)}`}</strong>: ${gate.green ? 'green' : 'not green'}${gate.needsRework.length ? ` — sent back ${gate.needsRework.map((one) => escape(one.step)).join(', ')}` : ''}${gate.blocked && gate.blocked !== 'none' ? ` — blocked: ${escape(gate.blocked)}` : ''}<br><em>${escape(gate.summary)}</em>${gate.statusAnswer ? `<br>${escape(gate.statusAnswer)}` : ''}</li>`).join('') || '<li>No gate yet.</li>'}</ul>${record('progress', 'Open the progress record')}`;
		case 'reader':
			return `<p>The check reads every claim, and tries to refute it. It holds no pen: it writes and repairs nothing.</p><ul>${steps.filter((one) => one.claim).map((one) => `<li><strong>${escape(one.step)}</strong> ${escape(one.claim.claim)} — <span class="answer-${escape(one.claim.answer)}">${escape(say(one.claim.answer))}</span><br><em>${escape(one.claim.evidence)}</em>${one.claim.repair ? `<br>Repair, for a person: ${escape(say(one.claim.repair))}` : ''}${one.claim.inspect ? `<br>See it: ${escape(one.claim.inspect)}` : ''}</li>`).join('') || '<li>No claim read yet.</li>'}</ul>
				${(station.planFaults ?? []).map((fault) => `<p>Plan fault: ${escape(fault.fault)}</p>`).join('')}${record('progress', 'Open the progress record')}`;
		case 'held':
			return `${station.detail ? `<pre>${escape(station.detail)}</pre>` : '<p>Nothing is held.</p>'}${station.detail ? record('handback', 'Open the handback') : ''}`;
		case 'counter':
			return `<p>Final cut: what goes out, and what is sent back, is a person’s call.</p><ul>${steps.filter((one) => one.place === 'counter').map((one) => `<li><strong>${escape(one.step)}</strong> ${escape(one.title)} — ${escape(say(one.status))}${one.claim ? `; the check: <span class="answer-${escape(one.claim.answer)}">${escape(say(one.claim.answer))}</span>` : ''}</li>`).join('') || '<li>Nothing at the counter yet.</li>'}</ul>`;
		case 'book':
			return `<p>What the run learned, for the next order.</p>${(station.lessons ?? []).map((one) => `<h3>${escape(one.heading)}</h3><p>${escape(one.body)}</p>`).join('') || '<p>No lesson yet.</p>'}`;
		default:
			return '';
		}
	};

	const panel = document.getElementById('panel'),
		fillPanel = (id) => {
			const station = state.stations.find((one) => one.id === id);

			panel.querySelector('.panel-sdlc').textContent = `${station.sdlc} · ${station.role}`;
			panel.querySelector('h2').textContent = station.name;
			panel.querySelector('.panel-line').textContent = station.line ?? '';
			panel.querySelector('.panel-body').innerHTML = bodyOf(id);
		},
		openPanel = (id) => {
			if (state === null) {
				return;
			}
			openStation = id;
			fillPanel(id);
			panel.hidden = false;
		};

	document.getElementById('close').addEventListener('click', () => {
		openStation = null;
		panel.hidden = true;
	});
	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') {
			openStation = null;
			panel.hidden = true;
		}
	});

	/* The stream */

	const connect = () => {
		const source = new EventSource('/events');

		source.onmessage = (message) => update(JSON.parse(message.data));
		source.onerror = () => {
			source.close();
			setTimeout(connect, 2000);
		};
	};

	connect();
})();
