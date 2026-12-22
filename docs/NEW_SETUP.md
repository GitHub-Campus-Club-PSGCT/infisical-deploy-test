# How deployments work now

This page is for all club members. If you only read one thing: **secrets go in
Infisical, and nowhere else.**

## The short version

1. You push to `main`.
2. GitHub Actions builds your Docker image(s) and pushes them to GHCR.
3. GitHub Actions calls your project's Jenkins webhook.
4. Jenkins runs the **shared deploy script** (`jenkins/Jenkinsfile.deploy`). It:
   - looks up your job in its `PROJECTS` list to learn the image, ports and
     where your secrets are in Infisical;
   - pulls the new image (if that fails, your old version keeps running);
   - fetches your secrets from Infisical into a temporary file;
   - replaces your container with the new one, giving it those secrets;
   - deletes the temporary file and logs out.
5. Master nginx sends `ghcc.psgtech.ac.in/your-path` to your container.

There is one deploy script for everyone. Your Jenkins job contains **no**
secrets and almost no settings.

## What counts as a secret?

Anything that gives access to something: database URIs (they contain a
password), SMTP / app passwords, admin passwords, JWT secrets, API keys,
tokens.

Non-secret settings (like `BASE_PATH` or `API_BASE_URL`) are **also** stored in
Infisical, in the same folder, so that one place holds everything a container
needs.

## How to add or change a secret

Only admins can do this (only admins have Infisical access). Ask one.

1. Open Infisical → the project → environment **Production** (`prod`).
2. Open the folder for the image: `/backend` or `/frontend`.
3. Add or edit the variable. Name: letters, digits and `_` only (e.g.
   `SMTP_PASSWORD`).
4. Re-deploy so the container picks it up: either push to `main`, or in
   Jenkins click **Build Now** on the project's job.

Values can contain spaces and special characters (`?&=#$'"` etc.); they arrive
in the container exactly as typed.

**Not supported:** values that span multiple lines (for example a PEM
certificate or private key pasted with line breaks). `docker run --env-file`
reads one variable per line, so the deploy will stop with an error. Store such
values base64-encoded on one line and decode them in the app instead.

Never "fix" a secret by putting it in Jenkins, GitHub, a Dockerfile or the
code, even temporarily.

## How to onboard a new project

You need an admin for most of these steps. Example: project `foo`, backend
served at `/foo-api` on host port `6810`.

1. **Make the app read its config from environment variables.**
   - Backend: read `process.env.X`; log `X is set: yes/no` on startup, never
     the value. If it sits behind a path prefix, mount routes under
     `BASE_PATH` (master nginx passes the prefix through).
   - Frontend: no secrets, no `VITE_*` secrets. Serve a production build with
     nginx and read the API address at runtime (copy this repo's `frontend/`
     approach).
2. **Add the secrets in Infisical** (see [INFISICAL_SETUP.md](INFISICAL_SETUP.md)):
   a project (or reuse one), environment `prod`, a folder per image
   (`/backend`, `/frontend`). Give the Jenkins machine identity **Viewer**
   (read-only) access to the project.
3. **Add an entry to `PROJECTS`** at the top of `jenkins/Jenkinsfile.deploy`
   (an admin edits and merges this):

   ```groovy
   'foo-backend': [
       image             : 'ghcr.io/github-campus-club-psgct/foo-backend:latest',
       containerName     : 'foo-backend',
       ports             : '6810:8000',
       infisicalProjectId: '<the Infisical project ID>',
       infisicalEnv      : 'prod',
       infisicalPath     : '/backend',
   ],
   ```

   The key (`'foo-backend'`) must be **exactly** the Jenkins job name.
   Check that the host port is not already used by another project.
4. **Create the Jenkins job** (New Item → *Pipeline*, named `foo-backend`):
   - *Pipeline* → Definition: **Pipeline script from SCM** → Git → the repo
     that holds the shared script, branch `main`, Script Path
     `jenkins/Jenkinsfile.deploy`. Tick **Lightweight checkout**.
   - *Build Triggers* → **Generic Webhook Trigger** → set a long random
     **Token** (e.g. from `openssl rand -hex 24`). Do not add any variables;
     the script ignores anything the webhook sends.
5. **Add the GitHub secrets** in the project repo (Settings → Secrets and
   variables → Actions), for example `JENKINS_WEBHOOK_BACKEND` =
   `https://jendc.psgtech.ac.in/generic-webhook-trigger/invoke?token=<the token>`.
   Copy `.github/workflows/deploy-backend.yml` and/or `deploy-frontend.yml`
   from this repo and adjust the image name, folder and secret name. Each one
   runs only when its own folder changes; to deploy without a code change,
   open the **Actions** tab, pick the workflow and click **Run workflow**.
6. **Add the master nginx route** (admin), with **no trailing slash**:

   ```nginx
   location /foo-api { proxy_pass http://10.1.10.193:6810; }
   ```

7. Push to `main` and watch the Jenkins build log. The last stage shows
   `docker ps` and your app's first log lines, e.g. `MONGO_URI is set: yes`.

## Rules

- **No secrets** in repos, Jenkins scripts, Dockerfiles, GitHub workflow
  files, chats (WhatsApp, Discord, email…) or frontend code. Not even "just
  for testing".
- **Frontend code is public.** Anything in a frontend, including `VITE_*`
  variables and `config.js`, can be read by anyone who opens the site.
- **Only admins** have Infisical access. Everyone else asks an admin.
- **When an admin leaves the club**, remove their Infisical access and
  **rotate** (change) the secrets they could see: database passwords, SMTP
  passwords, admin passwords, JWT secrets, and the Jenkins machine identity's
  client secret. Then re-deploy.
- If a secret is ever leaked (pushed to GitHub, pasted in a chat), treat it as
  compromised: rotate it immediately. Deleting the message or commit is not
  enough.
- Apps must never log secret values. Jenkins prints the last 30 log lines of
  every deploy.

## Known limitations

- **Anyone with Docker access on the Jenkins agent can read a running
  container's environment variables** with `docker inspect <container>`. This
  setup keeps secrets out of repos, scripts and logs, but it does not hide them
  from people who control the server. Keep the list of people with access to
  the agent (and the `docker` group) short.
- Whoever can change `jenkins/Jenkinsfile.deploy` (or a job's configuration
  in Jenkins) can make Jenkins read any project's secrets. Only admins should
  be able to push to the branch Jenkins reads it from, and to configure jobs.
- Multi-line secret values are not supported (see above).
- During a deploy there are a few seconds of downtime while the old container
  is replaced. If the new container fails to start, the job fails and shows its
  logs; fix the problem and re-deploy (or re-run a previous image tag).
