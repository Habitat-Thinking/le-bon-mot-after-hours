/**
 * The café's server: it reads the workspace on a short interval, derives the
 * picture, and streams it to the page. It binds to this machine only.
 *
 * Why polling, not file events. A factory often runs in a container with the
 * workspace mounted from the host, and file events do not cross that mount
 * reliably. A read every second costs little: the readers take the edges of
 * the transcripts, not the whole files.
 *
 * Two modes:
 * - live: every second, the record plus the live transcripts, as they stand;
 * - replay: the record alone, played back on a clock of its own, `speed`
 *   times faster than it happened, so a finished run can be watched again.
 *
 * What it does NOT do: write anything, serve any file but its own page and
 * the five records it names, or listen beyond 127.0.0.1 unless told to.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

import { derive } from './derive.js';
import { snapshotOf } from './read.js';

const PUBLIC = join(import.meta.dirname, '..', 'public'),
	TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' },
	PAGES = ['index.html', 'cafe.js', 'cafe.css'],
	RECORDS = {
		plan: (snapshot) => snapshot.planPath,
		sidecar: (snapshot) => snapshot.sidecarPath,
		progress: (snapshot) => snapshot.planPath?.replace(/\.md$/u, '.progress.jsonl') ?? null,
		handback: (snapshot) => snapshot.handbackPath,
		'boundary-map': (snapshot) => join(snapshot.workspace, 'boundary-map.yaml')
	},
	timesOf = (progressText) => (progressText ?? '').split('\n').flatMap((line) => {
		try {
			const at = Date.parse(JSON.parse(line).at);

			return Number.isNaN(at) ? [] : [at];
		} catch {
			return [];
		}
	});

/** A replay clock over a finished record: `at()` moves from just before the first line to the last, `speed` times faster than life. */
export const replayClockOf = ({ progressText, speed, startedAt = Date.now(), lead = 3000, hold = 15000 }) => {
	const times = timesOf(progressText);

	if (times.length === 0) {
		return { at: () => Date.now(), done: () => true, span: 0 };
	}
	const first = Math.min(...times) - lead,
		last = Math.max(...times);

	return {
		at: () => Math.min(last, first + (Date.now() - startedAt) * speed),
		done: () => first + (Date.now() - startedAt) * speed >= last + hold * speed,
		span: last - first
	};
};

export const startServer = ({ workspace, planNamed, transcriptsNamed, factory, port = 4170, host = '127.0.0.1', replay = false, speed = 20, interval = 1000 }) => {
	const clients = new Set();
	let clock = null,
		latest = null;

	const read = () => snapshotOf({ workspace, planNamed, transcriptsNamed }),
		picture = () => {
			const snapshot = read();

			if (replay && clock === null) {
				clock = replayClockOf({ progressText: snapshot.progressText, speed });
			}
			if (replay && clock.done()) {
				clock = replayClockOf({ progressText: snapshot.progressText, speed });
			}
			const state = derive({ snapshot, readers: factory.readers, factoryNotes: factory.notes, at: replay ? clock.at() : snapshot.now, replay });

			return { ...state, speed: replay ? speed : 1, clockAt: replay ? clock.at() : snapshot.now };
		},
		tick = () => {
			try {
				latest = JSON.stringify(picture());
			} catch (thrown) {
				latest = JSON.stringify({ error: thrown instanceof Error ? thrown.message : String(thrown) });
			}
			for (const client of clients) {
				client.write(`data: ${latest}\n\n`);
			}
		},
		server = createServer((request, response) => {
			const url = new URL(request.url ?? '/', 'http://localhost');

			if (url.pathname === '/favicon.ico') {
				response.writeHead(204);
				response.end();
				return;
			}
			if (url.pathname === '/events') {
				response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
				clients.add(response);
				if (latest !== null) {
					response.write(`data: ${latest}\n\n`);
				}
				request.on('close', () => clients.delete(response));
				return;
			}
			if (url.pathname === '/state') {
				response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
				response.end(latest ?? JSON.stringify(picture()));
				return;
			}
			if (url.pathname === '/record') {
				const which = RECORDS[url.searchParams.get('name') ?? ''],
					path = which === undefined ? null : which(read());
				let text = null;

				try {
					text = path === null ? null : readFileSync(path, 'utf8');
				} catch {
					text = null;
				}
				response.writeHead(text === null ? 404 : 200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
				response.end(text ?? 'Not there yet.');
				return;
			}
			const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);

			if (!PAGES.includes(name)) {
				response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
				response.end('Not here.');
				return;
			}
			response.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
			response.end(readFileSync(join(PUBLIC, name)));
		}),
		timer = setInterval(tick, interval);

	tick();
	server.listen(port, host);
	return {
		server,
		url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/`,
		close: () => {
			clearInterval(timer);
			for (const client of clients) {
				client.end();
			}
			server.close();
		}
	};
};
