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
development. Set `VITE_API_URL=http://localhost:4000` in the frontend's
`.env.local` for local development, or set `NEXT_PUBLIC_API_URL` directly.
The Next.js config exposes the selected URL to the client as
`NEXT_PUBLIC_API_URL`. In production, it uses `NEXT_PUBLIC_API_URL` or defaults
to `https://campus-agent-0kwa.onrender.com`; a localhost production URL fails
the build.

For Vercel, set `NEXT_PUBLIC_API_URL=https://campus-agent-0kwa.onrender.com` in
the project's environment variables and redeploy. Set the Render backend's
`FRONTEND_URL` to `https://campus-agent-nine.vercel.app` and
`NODE_ENV=production`. Do not put database URLs or backend API keys in frontend
environment variables.
