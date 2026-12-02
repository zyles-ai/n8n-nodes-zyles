import { describe, expect, it, vi } from 'vitest';
import type { IPollFunctions } from 'n8n-workflow';
import { ZylesTrigger } from '../nodes/ZylesTrigger/ZylesTrigger.node';

const ev = (id: string, event_type = 'lead.created') => ({ id, event_type });

function run(pages: unknown[], opts: { types?: string[]; mode?: string; cursor?: string } = {}) {
	const state: { cursor?: string } = opts.cursor === undefined ? {} : { cursor: opts.cursor };
	const request = vi.fn(async () => {
		const p = pages.shift();
		if (p instanceof Error) throw p;
		return p;
	});
	const ctx = {
		getNodeParameter: () => opts.types ?? [],
		getCredentials: async () => ({ baseUrl: 'https://z.test/', apiKey: 'k' }),
		getMode: () => opts.mode ?? 'trigger',
		getNode: () => ({ name: 'Zyles Trigger' }),
		getWorkflowStaticData: () => state,
		helpers: { httpRequestWithAuthentication: request },
	} as unknown as IPollFunctions;
	return { state, request, out: () => new ZylesTrigger().poll.call(ctx) };
}
const qs = (r: ReturnType<typeof vi.fn>, n: number) => (r.mock.calls[n] as unknown as [string, { qs: unknown; url: string }])[1];

describe('Zyles Trigger', () => {
	it('first poll stores the latest cursor and emits nothing', async () => {
		const t = run([{ events: [], next_cursor: 'c0' }]);
		expect(await t.out()).toBeNull();
		expect(t.state.cursor).toBe('c0');
		expect(qs(t.request, 0)).toMatchObject({ url: 'https://z.test/api/events', qs: { after_cursor: 'latest' } });
	});

	it('emits events and advances the cursor', async () => {
		const t = run([{ events: [ev('1'), ev('2')], next_cursor: 'c2' }, { events: [], next_cursor: 'c2' }], { cursor: 'c0' });
		const r = await t.out();
		expect(r![0].map((i) => i.json.id)).toEqual(['1', '2']);
		expect(t.state.cursor).toBe('c2');
		expect(qs(t.request, 0).qs).toEqual({ after_cursor: 'c0', limit: 500 });
	});

	it('empty page leaves the cursor and returns null', async () => {
		const t = run([{ events: [], next_cursor: 'c0' }], { cursor: 'c0' });
		expect(await t.out()).toBeNull();
		expect(t.state.cursor).toBe('c0');
	});

	it('filters by type client-side but still advances', async () => {
		const t = run([{ events: [ev('1'), ev('2', 'note.added')], next_cursor: 'c2' }, { events: [], next_cursor: 'c2' }], { cursor: 'c0', types: ['note.added'] });
		expect((await t.out())![0].map((i) => i.json.id)).toEqual(['2']);
		expect(t.state.cursor).toBe('c2');
	});

	it('collects multiple pages', async () => {
		const t = run([{ events: [ev('1')], next_cursor: 'c1' }, { events: [ev('2')], next_cursor: 'c2' }, { events: [], next_cursor: 'c2' }], { cursor: 'c0' });
		expect((await t.out())![0]).toHaveLength(2);
		expect(t.state.cursor).toBe('c2');
	});

	it('error on page 2 keeps the cursor and emits nothing', async () => {
		const t = run([{ events: [ev('1')], next_cursor: 'c1' }, new Error('boom')], { cursor: 'c0' });
		await expect(t.out()).rejects.toThrow('boom');
		expect(t.state.cursor).toBe('c0');
	});

	it('stops at 20 pages and stores the cursor reached', async () => {
		const pages = Array.from({ length: 25 }, (_, i) => ({ events: [ev(String(i))], next_cursor: `c${i + 1}` }));
		const t = run(pages, { cursor: 'c0' });
		expect((await t.out())![0]).toHaveLength(20);
		expect(t.state.cursor).toBe('c20');
	});

	it('manual mode uses the old path and leaves static data alone', async () => {
		const t = run([{ events: [ev('9')] }], { mode: 'manual', types: ['lead.created'] });
		expect((await t.out())![0][0].json.id).toBe('9');
		expect(qs(t.request, 0).qs).toEqual({ limit: 1, event_type: 'lead.created' });
		expect(t.state).toEqual({});
	});

	it('manual mode with no events throws', async () => {
		await expect(run([{ events: [] }], { mode: 'manual' }).out()).rejects.toThrow(/No events yet/);
	});
});
