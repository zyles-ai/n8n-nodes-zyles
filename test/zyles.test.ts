import { describe, expect, it, vi } from 'vitest';
import type { IExecuteFunctions } from 'n8n-workflow';
import { Zyles } from '../nodes/Zyles/Zyles.node';
import { ZylesApi } from '../credentials/ZylesApi.credentials';

function run(params: Record<string, unknown>, response: unknown, fail = false) {
	const request = vi.fn(async (_c: string, o: { body: unknown }) => {
		if (fail) throw Object.assign(new Error('HTTP 400'), { cause: { response: { data: { message: 'bad filter' } } } });
		return typeof response === 'function' ? response(o.body) : response;
	});
	const ctx = {
		getInputData: () => [{ json: {} }],
		getCredentials: async () => ({ baseUrl: 'https://z.test/', apiKey: 'k' }),
		getNodeParameter: (n: string, _i: number, d?: unknown) => (n in params ? params[n] : d),
		getNode: () => ({ name: 'Zyles' }),
		continueOnFail: () => fail && params.coF === true,
		helpers: { httpRequestWithAuthentication: request },
	} as unknown as IExecuteFunctions;
	return { request, out: new Zyles().execute.call(ctx) };
}

const call = (r: ReturnType<typeof vi.fn>) => r.mock.calls[0] as unknown as [string, Record<string, unknown>];

const page1 = () => [{ id: '1' }];

describe('Zyles node', () => {
	it('creates one lead as an array with on_duplicate', async () => {
		const { request, out } = run(
			{ resource: 'lead', operation: 'create', fields: { email: 'a@b.de', company: '' }, onDuplicate: 'return_existing' },
			{ leads: [{ id: '1' }] },
		);
		expect((await out)[0][0].json).toEqual({ id: '1' });
		const [cred, opts] = call(request);
		expect(cred).toBe('zylesApi');
		expect(opts).toMatchObject({ method: 'POST', url: 'https://z.test/api/leads/add', body: [{ email: 'a@b.de', on_duplicate: 'return_existing' }] });
	});

	it('updates only the set fields', async () => {
		const { request, out } = run({ resource: 'lead', operation: 'update', leadId: 'L 1', updateFields: { status: 'new', email: '' } }, { lead: { id: 'L 1' } });
		await out;
		expect(call(request)[1]).toMatchObject({ method: 'PUT', url: 'https://z.test/api/leads/L%201', body: { status: 'new' } });
	});

	it('gets a lead', async () => {
		const { request, out } = run({ resource: 'lead', operation: 'get', leadId: 'L1' }, { lead: { id: 'L1' } });
		expect((await out)[0][0].json).toEqual({ id: 'L1' });
		expect(call(request)[1]).toMatchObject({ method: 'GET', url: 'https://z.test/api/leads/L1' });
	});

	it('finds leads with filters, archived as boolean or "any"', async () => {
		const a = run({ resource: 'lead', operation: 'find', filters: { email: 'a@b.de', archived: 'true' }, limit: 5 }, { leads: [{ id: '1' }, { id: '2' }] });
		expect((await a.out)[0]).toHaveLength(2);
		expect(call(a.request)[1]).toMatchObject({ method: 'POST', url: 'https://z.test/api/leads', body: { filters: { email: 'a@b.de', archived: true }, limit: 5 } });
		const b = run({ resource: 'lead', operation: 'find', filters: { archived: 'any' }, limit: 100 }, { leads: [] });
		await b.out;
		expect(call(b.request)[1]).toMatchObject({ body: { filters: { archived: 'any' }, limit: 100 } });
	});

	describe('find with Return All', () => {
		const page = (from: number, n: number) => Array.from({ length: n }, (_, k) => ({ id: String(from + k) }));
		const find = (response: (b: { offset: number }) => unknown) =>
			run({ resource: 'lead', operation: 'find', returnAll: true, filters: {} }, response);
		const offsets = (r: ReturnType<typeof vi.fn>) => r.mock.calls.map((c) => (c[1] as { body: { offset: number; limit: number } }).body);

		it('collects pages and stops at total', async () => {
			const { request, out } = find((b) => ({ leads: page(b.offset, b.offset === 2000 ? 500 : 1000), total: 2500 }));
			expect((await out)[0]).toHaveLength(2500);
			expect(offsets(request)).toMatchObject([{ offset: 0, limit: 1000 }, { offset: 1000 }, { offset: 2000 }]);
		});

		it('stops on total without an extra request', async () => {
			const { request, out } = find((b) => ({ leads: page(b.offset, 1000), total: 2000 }));
			expect((await out)[0]).toHaveLength(2000);
			expect(request).toHaveBeenCalledTimes(2);
		});

		it('stops on a short page even if total is larger', async () => {
			const { request, out } = find(() => ({ leads: page(0, 3), total: 99 }));
			expect((await out)[0]).toHaveLength(3);
			expect(request).toHaveBeenCalledTimes(1);
		});

		it('drops duplicates across pages', async () => {
			const { out } = find((b) => ({ leads: b.offset === 0 ? page(0, 1000) : page(999, 2), total: 1001 }));
			expect((await out)[0]).toHaveLength(1001);
		});
	});

	it('limit mode sends exactly one request with the limit', async () => {
		const { request, out } = run({ resource: 'lead', operation: 'find', returnAll: false, filters: {}, limit: 7 }, { leads: page1(), total: 99 });
		await out;
		expect(request).toHaveBeenCalledTimes(1);
		expect(call(request)[1]).toMatchObject({ body: { limit: 7 } });
	});

	it('exposes returnAll for lead/find and hides limit when it is true', () => {
		const props = new Zyles().description.properties;
		const ra = props.find((x) => x.name === 'returnAll');
		expect(ra).toMatchObject({ type: 'boolean', default: false, displayOptions: { show: { resource: ['lead'], operation: ['find'] } } });
		expect(props.find((x) => x.name === 'limit')?.displayOptions?.show).toMatchObject({ returnAll: [false] });
	});

	it('adds a note', async () => {
		const { request, out } = run({ resource: 'note', operation: 'add', leadId: 'L1', content: 'hi', noteFields: { tags: 'AI' } }, { success: true });
		await out;
		expect(call(request)[1]).toMatchObject({ method: 'POST', url: 'https://z.test/api/activities/note', body: { lead_id: 'L1', content: 'hi', tags: 'AI' } });
	});

	it('lists, blocks and unblocks numbers', async () => {
		const l = run({ resource: 'blockedNumber', operation: 'list' }, [{ id: 'b1' }, { id: 'b2' }]);
		expect((await l.out)[0]).toHaveLength(2);
		expect(call(l.request)[1]).toMatchObject({ method: 'GET', url: 'https://z.test/api/blocked-numbers' });
		const b = run({ resource: 'blockedNumber', operation: 'block', phone: '+49151', reason: '' }, { id: 'b1' });
		await b.out;
		expect(call(b.request)[1]).toMatchObject({ method: 'POST', url: 'https://z.test/api/blocked-numbers', body: { phone: '+49151' } });
		const u = run({ resource: 'blockedNumber', operation: 'unblock', blockedNumberId: 'b 1' }, undefined);
		expect((await u.out)[0][0].json).toEqual({ success: true });
		expect(call(u.request)[1]).toMatchObject({ method: 'DELETE', url: 'https://z.test/api/blocked-numbers/b%201' });
		const e = run({ resource: 'blockedNumber', operation: 'unblock', blockedNumberId: 'b1' }, '');
		expect((await e.out)[0][0].json).toEqual({ success: true });
	});

	it('exposes blockedNumber operations and fields in the description', () => {
		const props = new Zyles().description.properties;
		const shown = (n: string) => props.find((x) => x.name === n)?.displayOptions?.show;
		expect(shown('phone')).toMatchObject({ resource: ['blockedNumber'], operation: ['block'] });
		expect(shown('blockedNumberId')).toMatchObject({ resource: ['blockedNumber'], operation: ['unblock'] });
		expect(props.some((x) => x.name === 'operation' && x.displayOptions?.show?.resource?.[0] === 'blockedNumber')).toBe(true);
	});

	it('maps server errors to NodeApiError with the server message', async () => {
		await expect(run({ resource: 'lead', operation: 'get', leadId: 'x' }, null, true).out).rejects.toMatchObject({ name: 'NodeApiError', message: 'bad filter' });
	});

	it('honours continueOnFail', async () => {
		const out = await run({ resource: 'lead', operation: 'get', leadId: 'x', coF: true }, null, true).out;
		expect(out[0][0].json).toHaveProperty('error');
	});
});

describe('Zyles API credential', () => {
	const c = new ZylesApi();
	it('tests with GET /api/events?after_cursor=latest', () => {
		expect(c.test.request).toMatchObject({ baseURL: '={{$credentials.baseUrl}}', url: '/api/events', qs: { after_cursor: 'latest' } });
	});
	it('sends a Bearer header and defaults the base URL', () => {
		expect(c.authenticate.properties.headers).toEqual({ Authorization: '=Bearer {{$credentials.apiKey}}' });
		expect(c.properties.find((p) => p.name === 'baseUrl')?.default).toBe('https://backend.zyles.ai');
	});
});
