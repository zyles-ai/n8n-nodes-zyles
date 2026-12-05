import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';

// Event types from backend-ki-caller src/system_logs.rs, without auth.* (never served to API keys).
const EVENT_TYPES = [
	'activity.created', 'activity.updated', 'api_key.created', 'call.ended', 'call.failed',
	'call.initiated', 'call.status', 'email.failed', 'email.link_clicked', 'email.opened',
	'email.queued', 'email.sent', 'invitation.created', 'lead.created',
	'lead.custom_fields_updated', 'lead.imported', 'lead.status_changed', 'lead.tag_assigned',
	'lead.tag_unassigned', 'lead.updated', 'member.added', 'note.added', 'postcall.action',
	'postcall.error', 'postcall.request', 'postcall.response', 'postcall.started',
	'power_dialer.auto_started', 'power_dialer.auto_stopped', 'power_dialer.deleted',
	'power_dialer.started', 'power_dialer.stopped', 'smart_view.created', 'task.created',
	'webhook.failed', 'webhook.sent', 'workflow.enqueue_failed', 'workflow.not_triggered',
];

const PAGE_LIMIT = 500;
const MAX_PAGES = 20;

interface EventsPage {
	events?: IDataObject[];
	next_cursor?: string;
}

export class ZylesTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Zyles Trigger',
		name: 'zylesTrigger',
		icon: { light: 'file:zyles.svg', dark: 'file:zyles.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["eventTypes"].join(", ") || "all events"}}',
		description: 'Starts the workflow when Zyles events happen',
		defaults: { name: 'Zyles Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'zylesApi', required: true }],
		properties: [
			{
				displayName: 'Event Types',
				name: 'eventTypes',
				type: 'multiOptions',
				options: EVENT_TYPES.map((v) => ({
					name: v.replace(/[._]/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()),
					value: v,
				})),
				default: [],
				description: 'Zyles events that start the workflow. Leave empty for all events.',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const types = this.getNodeParameter('eventTypes', []) as string[];
		const { baseUrl } = await this.getCredentials('zylesApi');
		const get = (qs: IDataObject) =>
			this.helpers.httpRequestWithAuthentication.call(this, 'zylesApi', {
				method: 'GET',
				url: `${String(baseUrl).replace(/\/+$/, '')}/api/events`,
				qs,
				json: true,
			}) as Promise<EventsPage>;

		if (this.getMode() === 'manual') {
			const qs: IDataObject = { limit: 1 };
			if (types.length === 1) qs.event_type = types[0];
			const [event] = (await get(qs)).events ?? [];
			if (!event) throw new NodeOperationError(this.getNode(), 'No events yet in Zyles');
			return [[{ json: event }]];
		}

		const state = this.getWorkflowStaticData('node') as { cursor?: string };
		if (state.cursor === undefined) {
			state.cursor = (await get({ after_cursor: 'latest' })).next_cursor ?? '';
			return null;
		}

		let cursor = state.cursor;
		const events: IDataObject[] = [];
		for (let i = 0; i < MAX_PAGES; i++) {
			const page = await get({ after_cursor: cursor, limit: PAGE_LIMIT });
			if (!page.events?.length) break;
			events.push(...page.events);
			cursor = page.next_cursor ?? cursor;
		}
		// Written only after every request succeeded, so a failed poll retries from the same point.
		state.cursor = cursor;

		const out = events.filter((e) => !types.length || types.includes(e.event_type as string));
		return out.length ? [out.map((json) => ({ json }))] : null;
	}
}
