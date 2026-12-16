# Discipliner connector

A tiny Cloudflare Worker + D1 database that lets any Claude chat (claude.ai or the Claude app) read and change Discipliner tasks, and that the phone app syncs with.

- `/<SECRET>/mcp` is the MCP endpoint (Streamable HTTP, stateless JSON). Add it in Claude as a custom connector.
- `/<SECRET>/sync` is the phone's two-way sync (POST `{rev, tasks, orgs}`; newest `updated_at` wins; deletes are rows with `deleted: 1`).
- Anything else returns 404. The secret path segment is the only key, so keep the link private.

Tools: `get_day`, `add_tasks`, `update_task`, `delete_task`, `manage_company_or_client`.

## Deploy (once)

```bash
cd server
npm ci
npx wrangler login
npx wrangler d1 create discipliner          # put the printed database_id into wrangler.toml
npx wrangler d1 execute discipliner --remote --file=schema.sql
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"   # the secret
npx wrangler secret put SECRET              # paste the secret (on Windows, or if requests 404, use: npx wrangler secret bulk secret.json with {"SECRET":"…"})
npx wrangler deploy                         # prints https://discipliner-connector.<you>.workers.dev
```

A brand-new workers.dev name can fail TLS for a minute or two while its certificate is issued.

Then:
- Claude: Settings → Connectors → Add custom connector → name "Discipliner", URL `https://discipliner-connector.<you>.workers.dev/<SECRET>/mcp`.
- Phone: Discipliner → Widget and notifications → Claude connector → paste `https://discipliner-connector.<you>.workers.dev/<SECRET>` → Connect.

Local test: put `SECRET="…"` in `.dev.vars`, run `npx wrangler d1 execute discipliner --local --file=schema.sql` and `npx wrangler dev`.
