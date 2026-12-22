# infisical-deploy-test

A small **test** project for the club's deployment pipeline. Its only job is to
prove our new way of handling environment variables with
[Infisical](https://infisical.com) before we move real projects to it.

It is a tiny MERN app (MongoDB + Express + React + Node) that builds **two
Docker images** (frontend and backend), plus **one shared Jenkins script** that
can deploy any club project.

## The big idea

Before: secrets (database URIs, SMTP passwords, admin passwords) were pasted
into every Jenkins pipeline script, and frontends put secrets in `VITE_*`
variables, which end up in the public JavaScript that every visitor downloads.

Now:

- **Secrets live only in Infisical.** Not in GitHub, not in Jenkins scripts,
  not in Dockerfiles.
- Jenkins fetches them **at deploy time** and hands them to the container.
- Frontends have **no secrets at all**. Their only setting is the API address,
  which is given to the container when it starts (not baked in at build time).

## How a deploy flows

```
 you: git push to main
        │
        ▼
 GitHub Actions  (.github/workflows/deploy-backend.yml / deploy-frontend.yml)
   builds only the image(s) whose folder changed   ← no app secrets here
        │
        ▼
 GHCR  ghcr.io/github-campus-club-psgct/infisical-deploy-test-{frontend,backend}
        │   tags: latest + short commit SHA
        ▼
 Jenkins webhook  (one per job, token stored as a GitHub secret)
        │
        ▼
 Jenkins shared script  (jenkins/Jenkinsfile.deploy, agent "students")
   1. looks up this job in the PROJECTS map (image, ports, Infisical path)
   2. pulls the new image
   3. ──────────────► Infisical  (machine identity, read-only)
                      returns this project's variables
   4. replaces the container:  docker run --env-file <temp file> ...
   5. deletes the temp file, logs out
        │
        ▼
 container running on the agent (e.g. port 6802)
        │
        ▼
 master nginx on ghcc.psgtech.ac.in
   /infisical-test      → frontend container
   /infisical-test-api  → backend container
```

## What's in the repo

| Path | What it is |
| --- | --- |
| `backend/` | Express API. Reads config from env vars only. |
| `frontend/` | React + Vite app, served by nginx (not the Vite dev server). |
| `jenkins/Jenkinsfile.deploy` | **The shared deploy script** for all projects. |
| `.github/workflows/deploy-backend.yml` | When `backend/` changes: builds and pushes the backend image, then calls its Jenkins job. |
| `.github/workflows/deploy-frontend.yml` | Same for `frontend/`. A push that changes both folders deploys both. |
| `docker-compose.local.yml` | Runs everything on your laptop. |
| `local/master-nginx.conf` | A copy-cat of our master nginx, for local tests. |
| `docs/NEW_SETUP.md` | How deployments work now (read this!). |
| `docs/INFISICAL_SETUP.md` | One-time Infisical setup for admins. |

### Backend endpoints

All are under `BASE_PATH` (e.g. `/infisical-test-api`), because master nginx
passes the prefix through to the container.

| Method | Path | What it proves |
| --- | --- | --- |
| GET | `/api/health` | Which required variables are set (`true`/`false` only, never values) and whether MongoDB is connected |
| GET / POST | `/api/notes` | `MONGO_URI` works |
| POST | `/api/admin/login` | `ADMIN_PASSWORD` works; returns a 1-hour JWT |
| GET | `/api/admin/secret-check` | `JWT_SECRET` works (needs that JWT) |

On startup the backend logs `MONGO_URI is set: yes` (and the same for the
others). It never logs values, and it stops with a clear error if a required
variable is missing.

## Run it locally

You need Docker with the Compose plugin.

```bash
cp .env.example .env          # dummy values; edit if you like
docker compose -f docker-compose.local.yml up --build
```

Then:

- App: <http://localhost:8080/infisical-test/>
- Health check through the fake master nginx:

  ```bash
  curl http://localhost:8080/infisical-test-api/api/health
  # {"status":"ok","mongo":"connected","env":{"MONGO_URI":true,"JWT_SECRET":true,"ADMIN_PASSWORD":true}}
  ```

- Admin login: type the `ADMIN_PASSWORD` from your `.env` into the page. You
  should see **Admin check passed**.

If you get a `502 Bad Gateway` right after a rebuild, wait about 10 seconds
and try again: the containers are still starting or being swapped.

Stop with `Ctrl+C`, then `docker compose -f docker-compose.local.yml down`
(add `-v` to also delete the local database).

`.env` is in `.gitignore`. Never commit it, and never put real secrets in it.

## Frontend: why the API address is a runtime setting

The frontend image is built **once**. When the container starts, a small script
(`frontend/docker/40-write-config.sh`) writes `config.js` from the
`API_BASE_URL` environment variable:

```js
window.__APP_CONFIG__ = { API_BASE_URL: "/infisical-test-api" };
```

`index.html` loads `config.js` before the app. So the same image can point at
any backend without rebuilding. `config.js` is public, which is fine because
`API_BASE_URL` is not a secret. **Never** give the frontend container a secret.

The URL prefix (`/infisical-test/`) *is* fixed at build time (Vite `base`, via
the `BASE_PATH` build arg), because the built file paths depend on it.

making a small chnage to check autodeploy