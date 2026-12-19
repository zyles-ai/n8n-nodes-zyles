import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

const str = (displayName: string, name: string, extra: Partial<INodeProperties> = {}) =>
	({ displayName, name, type: 'string', default: '', ...extra }) as INodeProperties;

const leadId = (operations: string[]): INodeProperties => ({
	displayName: 'Lead ID',
	name: 'leadId',
	type: 'string',
	required: true,
	default: '',
	description: 'ID of the lead',
	displayOptions: { show: { resource: ['lead', 'note'], operation: operations } },
});

const collection = (
	displayName: string,
	name: string,
	operation: string,
	options: INodeProperties[],
): INodeProperties => ({
	displayName,
	name,
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	displayOptions: { show: { resource: ['lead'], operation: [operation] } },
	options,
});

export class Zyles implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Zyles',
		name: 'zyles',
		icon: { light: 'file:zyles.svg', dark: 'file:zyles.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Manage leads, notes and blocked numbers in Zyles',
		defaults: { name: 'Zyles' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'zylesApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Blocked Number', value: 'blockedNumber' },
					{ name: 'Lead', value: 'lead' },
					{ name: 'Note', value: 'note' },
				],
				default: 'lead',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['lead'] } },
				options: [
					{ name: 'Create', value: 'create', action: 'Create lead' },
					{ name: 'Get Many', value: 'find', action: 'Get many leads' },
					{ name: 'Get', value: 'get', action: 'Get lead' },
					{ name: 'Update', value: 'update', action: 'Update lead' },
				],
				default: 'create',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['note'] } },
				options: [{ name: 'Add Note to Lead', value: 'add', action: 'Add note to lead' }],
				default: 'add',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['blockedNumber'] } },
				options: [
					{ name: 'Block', value: 'block', action: 'Block a number' },
					{ name: 'List', value: 'list', action: 'List blocked numbers' },
					{ name: 'Unblock', value: 'unblock', action: 'Unblock a number' },
				],
				default: 'list',
			},
			{
				displayName: 'Phone Number',
				name: 'phone',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. +4915112345678',
				displayOptions: { show: { resource: ['blockedNumber'], operation: ['block'] } },
			},
			str('Reason', 'reason', {
				description: 'Why the number is blocked',
				displayOptions: { show: { resource: ['blockedNumber'], operation: ['block'] } },
			}),
			{
				displayName: 'Blocked Number ID',
				name: 'blockedNumberId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['blockedNumber'], operation: ['unblock'] } },
			},
			leadId(['get', 'update', 'add']),
			collection('Fields', 'fields', 'create', [
				str('Company', 'company', { description: 'Company name' }),
				str('Email', 'email', { description: 'Email address of the lead', placeholder: 'e.g. nathan@example.com' }),
				str('First Name', 'first_name', { description: 'First name of the lead' }),
				str('Last Name', 'last_name', { description: 'Last name of the lead' }),
				{
					displayName: 'Origin',
					name: 'origin',
					type: 'options',
					description: 'Where the lead comes from',
					options: [
						{ name: 'Close', value: 'close' },
						{ name: 'Manual', value: 'manual' },
					],
					default: 'manual',
				},
				str('Phone Number', 'phone_number', { placeholder: 'e.g. +4915112345678' }),
				str('Status', 'lead_status', {
					description: 'Status label; the default status is used if empty or unknown',
				}),
			]),
			{
				displayName: 'On Duplicate',
				name: 'onDuplicate',
				type: 'options',
				displayOptions: { show: { resource: ['lead'], operation: ['create'] } },
				options: [
					{ name: 'Create Anyway', value: 'create' },
					{ name: 'Return Existing', value: 'return_existing' },
					{ name: 'Error', value: 'error' },
				],
				default: 'create',
				description: 'What to do when a lead with the same email or phone number exists',
			},
			collection('Update Fields', 'updateFields', 'update', [
				str('Company', 'company', { description: 'Company name' }),
				str('Email', 'email', { description: 'Email address of the lead', placeholder: 'e.g. nathan@example.com' }),
				str('First Name', 'first_name', { description: 'First name of the lead' }),
				str('Last Name', 'last_name', { description: 'Last name of the lead' }),
				str('Phone Number', 'phone_number', { placeholder: 'e.g. +4915112345678' }),
				str('Status', 'status', { description: 'Status label, resolved server-side' }),
			]),
			collection('Filters', 'filters', 'find', [
				{
					displayName: 'Archived',
					name: 'archived',
					type: 'options',
					description: 'Whether to return active or archived leads',
					options: [
						{ name: 'Active Only', value: 'false' },
						{ name: 'Archived Only', value: 'true' },
						{ name: 'Any', value: 'any' },
					],
					default: 'false',
				},
				str('Email', 'email', { description: 'Email address of the lead', placeholder: 'e.g. nathan@example.com' }),
				str('External ID', 'external_id', { description: 'Close lead ID' }),
				str('Phone Number', 'phone_number', { placeholder: 'e.g. +4915112345678' }),
				str('Status ID', 'status_id', { description: 'ID of the lead status' }),
			]),
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				displayOptions: { show: { resource: ['lead'], operation: ['find'] } },
				default: false,
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 1000 },
				displayOptions: { show: { resource: ['lead'], operation: ['find'], returnAll: [false] } },
				default: 50,
				description: 'Max number of results to return',
			},
			{
				displayName: 'Content',
				name: 'content',
				type: 'string',
				typeOptions: { rows: 4 },
				required: true,
				default: '',
				displayOptions: { show: { resource: ['note'], operation: ['add'] } },
				description: 'Text of the note (max 10000 characters)',
			},
			{
				displayName: 'Additional Fields',
				name: 'noteFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['note'], operation: ['add'] } },
				options: [
					str('Origin', 'origin', { description: 'Where the note comes from' }),
					str('Tags', 'tags', { description: 'Tags for the note' }),
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const out: INodeExecutionData[] = [];
		const { baseUrl } = await this.getCredentials('zylesApi');
		const base = String(baseUrl).replace(/\/+$/, '');

		for (let i = 0; i < this.getInputData().length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const param = (n: string, d?: unknown) => this.getNodeParameter(n, i, d);
				const set = (o: IDataObject) =>
					Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined));

				const send = (b?: IDataObject | IDataObject[]) =>
					this.helpers.httpRequestWithAuthentication.call(this, 'zylesApi', {
						method,
						url: base + path,
						body: b,
						json: true,
					});
				let method: IHttpRequestMethods = 'GET';
				let path = '';
				let body: IDataObject | IDataObject[] | undefined;
				let pick: string | undefined; // response key holding the result(s)

				if (resource === 'blockedNumber') {
					path = '/api/blocked-numbers';
					if (operation === 'block') {
						method = 'POST';
						body = set({ phone: param('phone'), reason: param('reason', '') });
					} else if (operation === 'unblock') {
						method = 'DELETE';
						path += `/${encodeURIComponent(param('blockedNumberId') as string)}`;
					}
				} else if (resource === 'note') {
					method = 'POST';
					path = '/api/activities/note';
					body = set({
						lead_id: param('leadId'),
						content: param('content'),
						...(param('noteFields', {}) as IDataObject),
					});
				} else if (operation === 'create') {
					method = 'POST';
					path = '/api/leads/add';
					body = [
						set({ ...(param('fields', {}) as IDataObject), on_duplicate: param('onDuplicate') as string }),
					];
					pick = 'leads';
				} else if (operation === 'update') {
					method = 'PUT';
					path = `/api/leads/${encodeURIComponent(param('leadId') as string)}`;
					body = set(param('updateFields', {}) as IDataObject);
					pick = 'lead';
				} else if (operation === 'get') {
					path = `/api/leads/${encodeURIComponent(param('leadId') as string)}`;
					pick = 'lead';
				} else {
					method = 'POST';
					path = '/api/leads';
					const f = set(param('filters', {}) as IDataObject);
					if (f.archived !== undefined && f.archived !== 'any') f.archived = f.archived === 'true';
					if (param('returnAll', false)) {
						// Ordering is created_at DESC only, so offsets can shift between pages: dedupe by id.
						const seen = new Set<unknown>();
						for (let offset = 0, total = Infinity; seen.size < total; offset += 1000) {
							const r = (await send({ filters: f, limit: 1000, offset })) as IDataObject;
							const leads = (r.leads ?? []) as IDataObject[];
							for (const json of leads) {
								if (seen.has(json.id)) continue;
								seen.add(json.id);
								out.push({ json, pairedItem: { item: i } });
							}
							total = typeof r.total === 'number' ? r.total : Infinity;
							if (leads.length < 1000) break;
						}
						continue;
					}
					body = { filters: f, limit: param('limit') as number };
					pick = 'leads';
				}

				const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'zylesApi', {
					method,
					url: base + path,
					body,
					json: true,
				})) as IDataObject;

				const picked = pick ? res[pick] : (res || { success: true }); // DELETE may return an empty body
				for (const json of (Array.isArray(picked) ? picked : [picked]) as IDataObject[]) {
					out.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Surface the server's own message instead of a generic status line.
				const data = (error as { cause?: { response?: { data?: { message?: string } } } }).cause
					?.response?.data;
				throw new NodeApiError(this.getNode(), error as JsonObject, {
					itemIndex: i,
					...(data?.message ? { message: data.message } : {}),
				});
			}
		}
		return [out];
	}
}
