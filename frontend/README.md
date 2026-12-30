# Resolve Support Frontend

The single frontend is a Next.js application with the customer-ID/password
login and support workflow.

## Run locally

Start the API in one terminal:

```bash
cd autonomous-support-agent
npm run api
```

Start this frontend from a second terminal at the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000` (or `/login`), enter a customer ID and password,
then submit a support request from the agent page.

## Frontend name and API

`FRONTEND_NAME` is read from `../autonomous-support-agent/.env` and shown on the
login page and browser title. It defaults to `Resolve`.
`FRONTEND_URL` in the same file should be `http://localhost:3000` for local
development. `VITE_API_URL`, if set, is used as the support API URL; otherwise
the frontend uses `http://localhost:4000`.
