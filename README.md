# SupportFlow AI

A customer support workspace built from the supplied 49-node WF02 workflow. Run it on your computer with Node.js 24 or use the Next.js frontend, PostgreSQL and a Redis-backed worker. The two modes use the same ticket engine and agent screens.

## Start on Windows

1. Install Node.js 24 or newer and extract the ZIP to a folder you can write to.
2. Double-click **Start-SupportFlow.cmd**, or open PowerShell in the project folder and run the command below.
3. Open **http://127.0.0.1:4310**, choose **Create workspace** and register your administrator account. Use a password of at least 12 characters.

```powershell
node --version
npm start
```

The packaged React interface and local SQLite backend start without installing npm dependencies. Keep the terminal open while using the app. Ctrl+C stops the server. Local data and the credential-encryption key live in `data/`. Keep this folder when upgrading. Each new installation starts empty.

## Try a complete support interaction

- In **New ticket**, enter a customer email and the message **My account was hacked. I need a real person.** Open the ticket's **AI analysis** tab. The decision should show a critical incident assigned to Security, even without a model key.
- Send the same message for the same customer again. The existing ticket reference is returned and its interaction count increases.
- In **Actions**, assign the ticket to yourself. In **Conversation**, add a private note and send a customer reply. Choose **Change status** to resolve or reopen it.
- In **Knowledge Base**, add an article titled **Export reports**, use the keyword **export**, add your actual instructions and choose **Approved**. Drafts and archived articles are excluded from retrieval.
- To exercise a live AI response, configure a provider under **Integrations**, run its connection test, then select it under **Settings → AI processing**. Submit a new product question that the article answers. A valid, confident, grounded response can pass the deterministic checks. Classification failures, uncertain answers and protected categories go to the human queue.
- The workspace records fallback explicitly. The model connection test makes a small real model call and may incur provider charges.

## Screens

| Area | What you can do |
| --- | --- |
| Command Center and Analytics | Inspect stored ticket activity, filter reports, see daily, weekly and monthly volume, download CSV or print to PDF. |
| Inbox, All Tickets and Human Escalations | Filter and sort conversations, paginate, assign teams and agents, add private notes, reply, request information, bulk-resolve or reopen tickets. |
| AI Support Agent and AI Classification | Inspect checkpoints, fallback reasons, confidence, verified intent labels and failed jobs. Managers can retry dead jobs. |
| Knowledge Base and Response Studio | Manage article approval and versions, inspect sources, compare drafts, regenerate, shorten, translate, edit and authorize a reply. |
| Customers and Customer Feedback | Review identity, consent, ticket history, private notes and submitted ratings. Missing ratings are excluded from averages. |
| Teams & Agents and Automation Rules | Create teams and agent accounts, assign roles and create rules for review, notification or team assignment. Overdue rules run in the worker. |
| Email Center, Integrations, Audit Logs and Settings | Test and configure integrations, inspect provider receipts, review sensitive changes, manage credentials, widget origins, branding and sessions. |

Confidence measures the model's own score. Labeled intent accuracy uses tickets with a human-verified intent. AI-handled tickets, human resolutions and current inbox status are counted separately.

## Website widget

In **Settings → Chat widget**, add the exact origin of the website that will embed the widget, including its scheme and port. Copy the script from **Integrations → Website widget**. Use the public HTTPS address of your installation when embedding on an external site. A localhost URL only works for visitors on the same computer as the server.

```html
<script src="https://support.example.com/support-widget.js"
        data-workspace="COPY-YOUR-WORKSPACE-UUID"></script>
```

The customer receives a ticket reference and a per-conversation token. The widget supports follow-ups, agent replies and feedback. It stores the token in the embedding tab's session storage. A matching email address alone cannot retrieve private conversations. Duplicate submissions never issue a replacement conversation token.

## Server-to-server intake

Generate an intake key in **Integrations**. Keep it on your application server. Key rotation invalidates the previous key immediately.

```powershell
$baseUrl = 'http://127.0.0.1:4310'
$headers = @{
  'X-Workspace-ID' = 'COPY-YOUR-WORKSPACE-UUID'
  'Authorization' = "Bearer $env:SUPPORTFLOW_INTAKE_KEY"
  'Idempotency-Key' = 'website-form-event-001'
}
$body = @{
  name = 'Alex'
  email = 'alex@example.com'
  subject = 'Exporting a report'
  message = 'Where can I export my report?'
  channel = 'website'
  language = 'English'
  consent = $true
} | ConvertTo-Json
$result = Invoke-RestMethod -Method Post -Uri "$baseUrl/api/v1/support/tickets" -Headers $headers -ContentType 'application/json' -Body $body
$result
```

`POST /api/v1/webhooks/customer-support` accepts the same payload and authentication. Invalid input returns 400. Ordinary duplicates return the existing ticket reference. An optional idempotency key is durable across the duplicate window. Reusing it with different normalized input returns 409. With Redis, intake may return 202 while a job is processing. Poll the receipt with the same workspace and bearer credentials.

```powershell
Invoke-RestMethod -Uri "$baseUrl/api/v1/support/tickets/$($result.ticket_id)" -Headers $headers
```

The receipt describes the intake decision. Use the inbox or the customer conversation endpoint for subsequent agent status updates.

## Email and providers

Anthropic defaults to the model identifier specified in WF02, `claude-sonnet-5`. Model access depends on your provider account. Enter an available model ID in **Integrations** and test it. OpenAI and Gemini adapters are also included. API credentials stay on the server and are encrypted before persistence.

Resend uses HTTPS and works with Node alone. SMTP requires installed npm dependencies, an authenticated sender, and a permitted host. Add a custom SMTP hostname to `SMTP_ALLOWED_HOSTS`. Configure **From email**, **Escalation mailbox**, the active email service and the relevant switches in Settings. Customer email requires the email channel and a recipient. Web and chat replies appear in the conversation. A provider receipt records acceptance, not arrival in the recipient's inbox.

The email worker retries failures up to three times. If it crashes between sending and recording a receipt, delivery is marked **uncertain**. Check the provider ledger before authorizing a retry. Resend uses the stable outbox ID as its idempotency key.

## Develop and test

```powershell
npm install
npm test
npm run lint
npm run typecheck
npm run bundle
npm run build
```

The backend and API integration tests also run from a clean extraction with just Node 24 and `npm test`. Automated tests use temporary SQLite databases and provider fixtures. They do not contact a real customer, model or mail service. The browser suite exercises a fresh account, the ticket workflow, article approval, all 17 screens and mobile layout.

For the Next.js development UI, use two PowerShell terminals. In the first, set `$env:APP_ORIGIN='http://localhost:3000'` and run `npm start`. In the second, run `npm run dev` and open `http://localhost:3000`. The Next.js app proxies API traffic to the dedicated Node backend. Production frontend builds use `API_ORIGIN` at build time. Rebuild the bundled offline UI with `npm run bundle` after editing the React components.

To run the browser suite against a disposable running installation, set `TEST_ORIGIN` to its origin and run `npm run test:browser`. Supply `CHROME_PATH` to use an existing Chromium executable, or install Playwright Chromium. Set `BROWSER_IN_PROCESS=1` to use the real backend in-process with browser request interception. This suite creates test accounts and tickets.

See [deployment and operations](docs/deployment.md) and the [49-node workflow map](docs/workflow-map.md).

