# Deployment and operations

## Docker Compose

Install Docker with a running Linux container engine. From the project folder, set random values and start the stack. Use a URL-safe PostgreSQL password in this example.

```powershell
$env:POSTGRES_PASSWORD = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
$env:APP_SECRET = node -e "console.log(require('crypto').randomBytes(40).toString('hex'))"
docker compose up --build -d
docker compose ps
docker compose logs --tail 60 api worker web
```

Save those two generated values securely for subsequent boots. Open http://localhost:3000 when the services are healthy. Compose initializes PostgreSQL, applies the Prisma migration, starts Redis, runs the API and worker and publishes the Next.js service to loopback. The database and Redis are internal services. To stop the stack while retaining data, run `docker compose down`.

## Hosted setup

Provide a persistent Node 24 runtime for the API, a long-running worker, PostgreSQL and Redis. Apply `npx prisma generate` during installation and `npm run migrate` once per deployment. Run the API with `npm start` and the worker with `npm run worker`. Set `DATABASE_URL`, `REDIS_URL`, `APP_SECRET`, `APP_ORIGIN`, `PORT`, and the service bind address. All API and worker replicas must share the same database, queue and secret.

For a Vercel frontend, use the Next.js preset, provide the API origin before building and deploy the backend and worker separately. Set `APP_ORIGIN` on the API to the HTTPS frontend origin. Behind a reverse proxy, keep cookies and request origins intact, disable buffering for `/api/stream`, and enable TLS. Set `PUBLIC_HTTPS=1` for Secure cookies. Apply per-client rate limits and request-body limits at the public ingress. The built-in rate limiter is process-local and uses the immediate peer IP. The app can refresh by polling if the host limits the length of an SSE stream.

The API stores server-managed integration secrets with AES-GCM. The local launcher creates a random master key under the data directory if no APP_SECRET is supplied. Back up the database and its key together. Changing or losing the key requires re-entering integration credentials. In production, use a secret manager. Uploaded workspace logos are limited to small PNG/JPEG images. The app does not accept general file attachments.

## Persistence and recovery

The PostgreSQL migration includes relation constraints, typed UUID identifiers, workspace-scoped unique keys and JSONB for workflow payloads. Local mode uses the same logical model with SQLite WAL. Intake commits the original message, customer reference, ticket, fingerprint, conversation token hash and durable job in one transaction. PostgreSQL uses advisory transaction locks to serialize a workspace's writes. Local SQLite serializes transactions and protects concurrent writers with an immediate write transaction.

The worker checkpoints classification, retrieval and response generation separately. It resumes at the last committed stage and commits the ticket decision, CRM update, notifications, analytics and outbox together. Reconciliation finds persisted jobs after a queue outage. Model failures fall back to human review. Unexpected failures use bounded job retries and a dead state with manual recovery in AI Support Agent. The local web process runs reconciliation on a timer. The Redis deployment runs it in the worker.

To preview a workspace's expired closed-ticket records, choose a retention period appropriate to the deployment and run the operator command below. Add the explicit apply flag only after reviewing the preview and backing up. Ticket-linked personal data is deleted using relation cascades. Audit records remain available to the workspace.

```powershell
node --env-file-if-exists=.env scripts/retention.mjs WORKSPACE-UUID 365
```

Local backup requires a consistent copy of SQLite and its key. Stop the local server before copying the data directory. For PostgreSQL, use database-native backups and verify restore in a separate environment.

## Integration testing and deployment boundaries

- The offline launcher needs Node 24. It runs local persistence, the support API, human workflows, the browser UI and the reconciliation loop. Installing dependencies enables SMTP, S3 connectivity checks, Redis and Prisma.
- S3 testing uses the server's AWS credentials, S3_BUCKET, AWS_REGION and optional S3_ENDPOINT. The integration performs a HeadBucket check. Core support records and knowledge articles live in the relational database.
- Redis health is tested with PING. A database or provider is shown as connected only after a successful test. Test timestamps are historical observations.
- Live email requires a verified sender and valid credentials. Live AI needs a permitted model and provider billing or quota. No integration keys ship in the archive.
- The current operator dashboard loads the workspace snapshot into the browser. Validate performance with representative data volumes before a large deployment. The ticket list paginates this snapshot locally.
- Every successful request can be inspected in the inbox. Webhook/API receipts may be polled while queued. Review unresolved or dead jobs and uncertain delivery receipts before replaying them.

