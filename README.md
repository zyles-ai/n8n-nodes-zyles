# n8n-nodes-zyles

n8n community node for Zyles, the AI phone agent CRM. It reads and writes leads and adds notes through the Zyles API. No runtime dependencies.

## Install (self-hosted n8n)

1. Open **Settings → Community Nodes**.
2. Choose **Install**, enter `n8n-nodes-zyles`, accept the risk notice, and install.

## Credentials

Create a **Zyles API** credential:

- **Base URL**: defaults to `https://backend.zyles.ai`; change it only for another Zyles host (no trailing slash).
- **API Key**: the API key from your Zyles workspace. It is sent as `Authorization: Bearer <key>`.

"Test" calls `GET {baseUrl}/api/events?after_cursor=latest`; it returns 401 for a wrong key.

## Operations

| Resource | Operation | Request |
| --- | --- | --- |
| Lead | Create | `POST /api/leads/add` (one lead; `On Duplicate`: create / return existing / error) |
| Lead | Update | `PUT /api/leads/{id}` (only fields you set; `Status` is a label) |
| Lead | Get | `GET /api/leads/{id}` |
| Lead | Get Many | `POST /api/leads` (filters: email, phone number, external ID, status ID, archived; Return All pages through every match, or limit up to 1000) |
| Note | Add Note to Lead | `POST /api/activities/note` |

Server errors are raised as node errors with the server's message; **Continue On Fail** is supported.

## Zyles Trigger

Polling trigger for Zyles events. Pick **Event Types** (empty = all; `auth.*` events are never available to API keys). The first poll after activation starts from "now" and emits nothing; later polls emit new events (events appear after a ~30 s settle lag). "Fetch Test Event" returns the newest event.

## Examples

Import via **Workflows → Import from File**, then pick your credentials:

- [New lead → Slack message](examples/new-lead-to-slack.json)
- [Lead status changed → add note](examples/lead-status-changed-add-note.json)

## Releasing

1. Bump `version` in `package.json` and merge it.
2. Tag and push: `git tag vX.Y.Z && git push origin vX.Y.Z`. The tag must equal the `package.json` version.

The `Publish` workflow builds, lints, tests and runs `npm publish --provenance --access public` using npm Trusted Publishing (OIDC); there is no npm token or secret.

One-time setup: on npmjs.com, add a Trusted Publisher for this repository and the workflow file `publish.yml`. The repository must be public for provenance.

## Development

```
npm install
npm run build
npm run lint
npm test
```

MIT licensed.
