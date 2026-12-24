# QueueFlow

Background job platform. The API, PostgreSQL, and Redis come up together. BullMQ uses that Redis connection for one queue, `queueflow-default`. Each job's name is its type, such as `SEND_EMAIL`.

## Requirements

- Node.js 22
- Docker Desktop, with the engine running

## Run

From the project root:

```powershell
docker compose up --build
```

That builds one image and starts Postgres, Redis, Mailpit, the API, and the worker. The API applies migrations and seeds the admin before it listens. The worker starts after `GET /ready` is healthy. The same image serves the built portal, so open http://127.0.0.1:3000. Local mail goes to Mailpit. Open http://127.0.0.1:8025 to read it.

Log in as `admin@queueflow.local` / `change-me-admin`. Submit one job of each type: `SEND_EMAIL`, `CSV_PROCESSING`, `GENERATE_REPORT`, and `DATA_PROCESSING`. Each row reaches `completed`.

`docker compose restart worker` stops the worker with SIGTERM. The active job finishes during shutdown, or a later worker reclaims it, and that job still reaches `completed`.

A refresh keeps the session. Log out returns to the login page. The Users link is shown only for an admin.

## Develop on the host

The Compose API publishes port 3000. Stop it before running the API on the host.

```powershell
Copy-Item .env.example .env
docker compose up -d postgres redis mailpit
npm install
npx prisma generate
npx prisma migrate dev
npm run dev
```

Account mail uses Mailpit in development. After Mailpit is up, send a test message with `npm run mail:test` and open http://127.0.0.1:8025. Production sends through Resend and requires `RESEND_API_KEY` and `MAIL_FROM`.

In a second terminal, start the worker. It picks up queued jobs and writes their status back to PostgreSQL.

```powershell
npm run worker
```

In a third terminal, start the portal dev server. Vite serves it on port 5173 and proxies `/api` to the API.

```powershell
cd portal
npm install
npm run dev
```

Open http://127.0.0.1:5173.

`npx prisma generate` is required because the Prisma Client is not committed. `migrate dev` applies the tables in PostgreSQL. `npm run seed` creates the same admin Compose seeds on startup.

## Check

With the API running:

```powershell
curl.exe http://127.0.0.1:3000/health
curl.exe http://127.0.0.1:3000/ready
```

`GET /health` is the liveness probe. It returns HTTP 200 while the process can respond:

```json
{"success":true,"data":{"status":"ok"}}
```

`GET /ready` checks Postgres and Redis. It returns HTTP 200 when both are up:

```json
{"success":true,"data":{"status":"ok","database":"up","redis":"up"}}
```

The API listens on port 3000. PostgreSQL is on port 5432 and Redis is on port 6379, both from Docker Compose.

If Redis stops, the API and the worker stay up. `GET /health` stays HTTP 200. `GET /ready` returns HTTP 503 with `redis` set to `down`. The client retries with the delay capped at 2 seconds, and logs `Redis unavailable; retrying` at most once every 5 seconds. When Redis is back, the log says `Redis connection restored`, `/ready` returns HTTP 200, and the worker picks up waiting jobs. A Redis error does not stop either process.

## Logs

The API and the worker write one JSON object per line with pino. An HTTP line has `method`, `path`, `status`, and `duration` (milliseconds). The path has no query string. A job line has `jobId`, `type`, `attempt`, and `outcome`: `active`, `completed`, `failed`, `waiting`, `stalled`, or `already completed`. A failed job line contains that job id and type. Info logs do not include passwords, tokens, or job payloads.

## Tests

```powershell
npm test
```

That run does not need Docker. It checks that Zod rejects a bad job body, `SEND_EMAIL` throws when `to` is missing, retry is rejected unless the job is `failed`, and the processor registry has all four types.

With Compose up and the queue not paused:

```powershell
$env:RUN_INTEGRATION = "1"
npm test
```

The integration test registers a user, reads the verification link from Mailpit, logs in, submits `SEND_EMAIL`, starts a worker, and waits until that row is `completed`. It deletes the user and the job when it finishes. Leave `RUN_INTEGRATION` unset for the Docker-free run. Mailpit must be running on port 8025.

## Authentication

`JWT_SECRET` must be at least 16 characters. Login returns a bearer token that expires in 8 hours. The token payload is `sub` (user id) and `role` (`ADMIN` or `DEVELOPER`). Send it as `Authorization: Bearer <token>`.

`POST /api/auth/register` creates an unverified developer. Body: `name`, `email`, `password` (8 to 72 characters). Email is stored lowercase. A duplicate email is HTTP 409. The response is HTTP 201 with `{ email }` and no session. QueueFlow emails a link to `{APP_URL}/verify-email?token=...`. In development that mail is in Mailpit at http://127.0.0.1:8025.

`POST /api/auth/verify-email` accepts `{ "token": "..." }`. A valid unused token marks the account verified. An invalid or expired token is HTTP 400.

`POST /api/auth/resend-verification` accepts `{ "email": "..." }`. The response is always HTTP 200 with the same message, whether or not the account exists.

`POST /api/auth/login` checks the email and password. The response is HTTP 200 with `{ token, user }`. `user` has `id`, `name`, `email`, `role` (`developer` or `admin`), and `createdAt`. An unknown email or a wrong password is HTTP 401 with `Invalid email or password`. A correct password on an unverified account is HTTP 403 with `Verify your email before logging in`.

`GET /api/auth/me` returns the user for that token. A missing or invalid token is HTTP 401. The user is loaded from PostgreSQL, so the role matches the database.

`POST /api/auth/logout` returns HTTP 200. The API does not store the token, so the client drops it.

`GET /api/users` and `PATCH /api/users/:id` are admin only. The list returns `id`, `name`, `email`, `role`, and `createdAt`, newest first. It never includes `passwordHash`. The patch body is `{ "role": "admin" }` or `{ "role": "developer" }`. Any other field, including `passwordHash`, is HTTP 400. An unknown user is HTTP 404. Demoting the only remaining admin is HTTP 409. A developer calling either route is HTTP 403. Their own profile stays on `GET /api/auth/me`. The next login issues a token with the new role.

`/api/jobs`, `/api/queues`, and `/api/workers` require the bearer token. A missing or invalid token is HTTP 401. The user is loaded from PostgreSQL, so the role is the current one. A developer lists, reads, and retries only jobs they submitted. Another user's job id is HTTP 404. An admin sees and retries every job, including older rows with no owner. New jobs store that caller's user id. `POST /api/queues/:id/pause` and `POST /api/queues/:id/resume` are admin only. A developer receives HTTP 403. Queue list, detail, and stats are open to any signed-in user.

Seed one admin from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (at least 8 characters). The local defaults are `admin@queueflow.local` and `change-me-admin`. Running it again updates that user's password and sets the role to admin.

```powershell
npm run seed
```

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/auth/register -ContentType "application/json" -Body '{"name":"Ada Developer","email":"ada@example.com","password":"password123"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/auth/verify-email -ContentType "application/json" -Body '{"token":"<token-from-mailpit>"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/auth/login -ContentType "application/json" -Body '{"email":"ada@example.com","password":"password123"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/auth/login -ContentType "application/json" -Body '{"email":"admin@queueflow.local","password":"change-me-admin"}'
curl.exe http://127.0.0.1:3000/api/auth/me -H "Authorization: Bearer <token>"
curl.exe -X POST http://127.0.0.1:3000/api/auth/logout
```

## Submit a job

`POST /api/jobs` accepts `SEND_EMAIL`, `CSV_PROCESSING`, `GENERATE_REPORT`, and `DATA_PROCESSING`. Any other `type` is HTTP 400 and is not stored. The response is HTTP 202 as soon as the job is stored and queued. The worker, running separately, then marks that row active and, when the task finishes, completed. The queue job id is saved on the row as `bull_job_id`. If Redis cannot accept the job, that row is marked `FAILED` and the API returns HTTP 503.

`SEND_EMAIL` simulates sending an email. The send is recorded in `email_log`, one row per job. A second run for that job returns the stored result and does not log another send. `CSV_PROCESSING`, `GENERATE_REPORT`, and `DATA_PROCESSING` only compute a result, so running them again overwrites that result. If the job row is already `completed`, the worker does not call the processor. `CSV_PROCESSING` reads a file from the `samples` directory. `payload.fileName` defaults to `employees.csv`. The name must resolve inside `samples`; a value such as `../package.json` fails the job. `payload.fileUrl` is ignored and is not fetched. The result is `{ rowCount, columns, preview }`, and `preview` has at most five rows. An empty file, a blank or duplicate header column, or a row with the wrong number of columns fails the job. `payload.holdMs` is a dev hook that waits that many milliseconds before reading the file. It must be an integer from 0 to 5000.

`GENERATE_REPORT` counts jobs by status and by type, and lists up to ten failures (`id`, `type`, `error`, `completedAt`), newest finished first. A developer’s report counts only that user’s jobs. An admin’s report counts every job. Optional `payload.from` and `payload.to` are inclusive ISO timestamps on `createdAt`. The report job is left out of its own counts. A range with no rows returns zero status counts, an empty `byType` object, and an empty failure list. A bad date, or a `from` later than `to`, fails the job.

`DATA_PROCESSING` runs one fixed operation, selected with `payload.operation`. The only operation is `normalize-emails`. It reads a CSV from `samples` (`payload.fileName` defaults to `employees.csv`), trims and lowercases the email column, and returns `{ inputRows, outputRows, invalidRows }`. A row is invalid when the normalized value is not an email. The result is stored on the job. Nothing is written to the users table, and any other operation name fails the job.

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/jobs -ContentType "application/json" -Headers @{ Authorization = "Bearer <token>" } -Body '{"type":"SEND_EMAIL","payload":{"to":"test@example.com","subject":"Welcome","body":"Welcome to QueueFlow!"}}'
```

`options.attempts` is optional (default 3, maximum 5). A failed attempt is retried by BullMQ with exponential backoff: 1 second, then 2 seconds, then 4 seconds. The job row returns to `waiting` while retries remain, and the latest error stays on the row. When the last attempt fails, the row becomes `failed`. The API does not enqueue the retry itself.

`options.priority` is an integer from 1 to 2097151. A lower number runs first. Leave it out for no explicit priority: those jobs run before any job that sets a priority. `0` is rejected. A retry keeps the original priority and runs immediately.

`options.delay` is a wait in milliseconds, from 0 to 86400000 (24 hours). A delay above 0 stores the job as `delayed` and sets `scheduledFor` to the time it becomes eligible. The row stays `delayed` until the worker starts it, then becomes `active`. A retry clears the delay.

`payload.failOnce: true` is a dev hook for `SEND_EMAIL`. The first attempt in the current worker process throws `Simulated first-attempt failure`. The next attempt sends the email, so `to`, `subject`, and `body` still have to be present. Restarting the worker clears that memory.

`payload.holdMs` is a dev hook for `SEND_EMAIL`. It waits that many milliseconds after the payload is valid and before the send is logged. The value must be an integer from 0 to 5000. It exists so several jobs can be active at the same time.

## Queues

There is one queue, `default`, which is BullMQ's `queueflow-default`. These routes do not create queues.

`GET /api/queues` lists it. `GET /api/queues/default` returns `{ id, name, paused }`. `GET /api/queues/default/stats` returns `waiting`, `active`, `completed`, `failed`, and `delayed` counts from BullMQ. Those counts are Redis state, so they are not a `COUNT(*)` of the jobs table. An unknown id is 404.

`POST /api/queues/default/pause` stops workers from taking new jobs. A job that is already active finishes. `POST /api/jobs` still accepts work, and that row stays `waiting` until `POST /api/queues/default/resume`. Both calls require an admin token.

The worker reads `WORKER_CONCURRENCY` at startup (default 5, maximum 50). That is how many jobs one worker process may run at once. Restart the worker after changing it.

The worker holds a Redis lock for `WORKER_LOCK_DURATION_MS` (default 30000) while a job runs, and renews it halfway through. That is longer than the slowest built-in processor: email and CSV `holdMs` stop at 5000, and the sample files are small local reads. A lock shorter than the work makes BullMQ treat a healthy job as abandoned and run it twice. Every `WORKER_STALLED_INTERVAL_MS` (default 15000) the worker looks for jobs whose lock has expired. The check is two passes, so a dead worker's job is reclaimed about one lock period plus one or two stall checks after the process is gone. BullMQ allows one stall (`maxStalledCount` is 1). A second stall fails the job with `job stalled more than allowable limit`.

If the worker process is killed mid-job, the row stays `active` until that reclaim. The stall check then marks the open attempt `failed` with `Worker stopped before the attempt finished` and sets the job back to `waiting`. The next run appends a new attempt and sets the job `active` again. A graceful shutdown still finishes the active job instead of stalling it.

## Workers

The worker writes one row to `worker_heartbeats` when it starts, then updates `lastSeenAt` every 10 seconds. Stopping the process leaves the row in place, so it becomes unhealthy instead of disappearing. A hard stop during a job (`kill -9`, or `Stop-Process -Force` on Windows) does not run the shutdown handler. Start the worker again and the stalled job is processed again, with the interrupted attempt kept in the attempt list.

`GET /api/workers` returns every row: `id`, `name`, `pid`, `concurrency`, `lastSeenAt`, and `healthy`. `healthy` is true when `lastSeenAt` is within the last 30 seconds. `GET /api/workers/:id` returns one row. An unknown or malformed id is HTTP 404. Any signed-in user can read these routes.

## Response contract

Submit and retry return `202` with `{ success, message, data: { jobId, status: "waiting" } }`. That status is the state the API assigned when it accepted the job. A later GET shows `active`, `completed`, or `failed` after the worker moves the row.

Reads return `200` with `{ success, data }`. A job's `id` in a read is the same value as `jobId` from submit. List data is `{ items, page, pageSize, total }`. An empty list is `items: []` with `total: 0`. Detail adds `payload`, `result`, `error`, and `priority`. Attempts are an array ordered by `attemptNumber`.

Errors return `{ success: false, message }`. In development the body also includes `stack`. Unknown and malformed ids are `404`. A developer asking for another user's job is also `404`. A query or body Zod rejects is `400`. Retry of a job that is not `failed` is `409`. A missing token on a job or queue route is `401`. Pause or resume without an admin token is `403`.

There is no cancel endpoint in this phase. While BullMQ is waiting out a backoff, PostgreSQL status is `waiting`.

## Phase 3 milestone in Postman

Import `postman/QueueFlow.postman_collection.json`. If an older copy is already imported, import this file again and replace it. `npm run dev` and `npm run worker` both have to be running. Run `npm run seed` once. The collection logs in as that admin and sends the bearer token on every request. Leave the worker running through folder 3. Restarting it clears the `failOnce` memory, and the manual retry then fails again.

Open the collection and choose **Run**. Run all four folders in order. Requests that need the worker to finish wait before they send. The Tests tab of each request shows pass or fail.

You can also send the requests yourself from top to bottom. Wait about 1 second after the welcome email, about 6 seconds after the missing-`to` email, and about 1 second after the fail-once email and after its retry. If a check still shows `waiting`, send that request again.

1. **Happy path.** Submit returns `202` and `waiting`. The detail then shows `completed`, `attemptsMade` 1, and `result.message` `Email sent successfully`. The completed filter lists that job and omits `payload` and `result`. Attempts has one completed row.
2. **Exhausted retries.** The missing-`to` job uses 3 attempts. It returns to `waiting` between them, then ends `failed` with `attemptsMade` 3. The error contains `Missing required field: to`. Attempts are rows 1, 2, and 3, all `failed`.
3. **Manual retry.** `failOnce` with `attempts` 1 ends `failed`. Retry returns `202` and `waiting`, then the same job becomes `completed` with `attemptsMade` 2. Attempt 1 stays `failed` and attempt 2 is `completed`. Retrying that completed job returns `409`.
4. **Rejections.** A bad `status` query and an unknown job type return `400`. An unknown id returns `404`.

## List and fetch jobs

`GET /api/jobs` returns `{ items, page, pageSize, total }`. Items are newest first and omit `payload` and `result`. Each item has `id`, `type`, `status`, `attemptsMade`, `maxAttempts`, `createdAt`, `startedAt`, and `completedAt`. An admin item also has `createdBy`: `{ id, name, email }`, or `null` when the job has no owner. A developer response omits `createdBy`.

Optional query params: `status` (`waiting`, `delayed`, `active`, `completed`, `failed`), `type`, `id` (matches any part of the job id), `page` (default 1), and `pageSize` (default 20, maximum 100). An invalid query is HTTP 400.

`GET /api/analytics/overview` returns `total`, `waiting`, `delayed`, `active`, `completed`, and `failed`. A developer sees only their jobs. An admin sees every job.

`GET /api/jobs/:id` returns the same fields plus `payload`, `result`, `error`, `priority`, `delayMs`, and `scheduledFor`. An admin detail also includes `createdBy`, with the same shape as the list. `result` is the processor's JSON object, stored unchanged. `error` is empty when the job succeeded. When it failed, `error` is the message, and in development it also includes the stack, truncated to 4000 characters. The same text is stored on that attempt. An unknown or malformed id is HTTP 404. A developer receives that same 404 for a job they do not own. The list is limited to the caller’s jobs unless the caller is an admin.

`GET /api/jobs/:id/attempts` returns that job's execution attempts in order. Each attempt has `id`, `attemptNumber`, `status`, `error`, `startedAt`, and `completedAt`. A job that has not started returns an empty list. An unknown id is HTTP 404.

`POST /api/jobs/:id/retry` queues a failed job again. The response is HTTP 202 and the row returns to `waiting`. Earlier attempt rows stay in place, and the next run continues the attempt numbers. Waiting, active, and completed jobs return HTTP 409. An unknown id is HTTP 404. The new queue job gets a new BullMQ id and the original `maxAttempts`.

```powershell
curl.exe "http://127.0.0.1:3000/api/jobs?status=completed&page=1&pageSize=20" -H "Authorization: Bearer <token>"
curl.exe http://127.0.0.1:3000/api/jobs/<jobId> -H "Authorization: Bearer <token>"
curl.exe http://127.0.0.1:3000/api/jobs/<jobId>/attempts -H "Authorization: Bearer <token>"
curl.exe -X POST http://127.0.0.1:3000/api/jobs/<jobId>/retry -H "Authorization: Bearer <token>"
```
