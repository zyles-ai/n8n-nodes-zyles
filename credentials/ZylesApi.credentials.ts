import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ZylesApi implements ICredentialType {
	name = 'zylesApi';

	displayName = 'Zyles API';

	documentationUrl = 'https://github.com/zyles-ai/n8n-nodes-zyles#credentials';

	icon = {
		light: 'file:../nodes/Zyles/zyles.svg',
		dark: 'file:../nodes/Zyles/zyles.dark.svg',
	} as const;

	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://backend.zyles.ai',
			required: true,
			description: 'Base URL of your Zyles API, without a trailing slash',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'API key from your Zyles project settings',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
	};

	// Cheap call that still rejects a bad key with 401.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/events',
			qs: { after_cursor: 'latest' },
		},
	};
}
