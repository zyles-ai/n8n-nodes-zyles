import { describe, expect, it, vi } from 'vitest';
import type { IExecuteFunctions } from 'n8n-workflow';
import { Zyles } from '../nodes/Zyles/Zyles.node';
import { ZylesApi } from '../credentials/ZylesApi.credentials';

function run(params: Record<string, unknown>, response: unknown, fail = false) {
	const request = vi.fn(async () => {
		if (fail) throw Object.assign(new Error('HTTP 400'), { cause: { response: { data: { message: 'bad filter' } } } });
		return response;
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

	it('adds a note', async () => {
		const { request, out } = run({ resource: 'note', operation: 'add', leadId: 'L1', content: 'hi', noteFields: { tags: 'AI' } }, { success: true });
		await out;
		expect(call(request)[1]).toMatchObject({ method: 'POST', url: 'https://z.test/api/activities/note', body: { lead_id: 'L1', content: 'hi', tags: 'AI' } });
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
