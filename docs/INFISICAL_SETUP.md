# Infisical setup (admins only)

Step-by-step setup of the Infisical side for this test project. You do the
machine identity and Jenkins credential parts **once**; for later projects you
only repeat steps 1–3 and step 5.

Infisical's menus move around between versions. If a button is not exactly
where described, look for the same name nearby.

## 1. Create the project

1. Log in to Infisical (the club organization).
2. **Secrets Management** → **Add new project**. Name it `infisical-deploy-test`.
3. Open the project → **Project Settings** → copy the **Project ID**. It goes
   into `infisicalProjectId` in `jenkins/Jenkinsfile.deploy` (it is not a
   secret).

## 2. Environment

New projects come with `Development`, `Staging` and `Production`. We use
**Production**, whose slug is **`prod`** (this is `infisicalEnv` in the
`PROJECTS` map). Check the slug under Project Settings → Environments.

## 3. Folders and variables

In the **Production** environment, create two folders: `frontend` and
`backend`. Their paths are `/frontend` and `/backend` (this is
`infisicalPath`).

Add these variables (example values in brackets; use real ones):

**`/backend`**

| Name | Value | Secret? |
| --- | --- | --- |
| `MONGO_URI` | (your MongoDB connection string) | yes |
| `JWT_SECRET` | long random string, e.g. from `openssl rand -hex 32` | yes |
| `ADMIN_PASSWORD` | (a strong password) | yes |
| `BASE_PATH` | `/infisical-test-api` | no |

**`/frontend`**

| Name | Value | Secret? |
| --- | --- | --- |
| `API_BASE_URL` | `/infisical-test-api` | no (it is public) |

`API_BASE_URL` can be just a path because the frontend and backend are both
served from `ghcc.psgtech.ac.in`. **Never** put a secret in the `/frontend`
folder: everything given to the frontend container ends up public.

Rules for values (because of `docker run --env-file`):
- Names: letters, digits and `_` only.
- One line per value. Spaces and special characters are fine; line breaks are
  not.
- Don't use Infisical **secret references** (`${...}`); the deploy script
  copies values exactly as stored and does not resolve them.

## 4. Machine identity for Jenkins (once)

A machine identity is a "robot account" Jenkins uses to read secrets.

1. **Organization Settings** → **Access Control** → **Identities** (or
   **Machine Identities**) → **Create identity**.
   - Name: `ghcc-jenkins-deployer`
   - Organization role: the lowest role available (e.g. **No Access** or
     **Member**). It gets project access in step 5.
2. Open the identity → **Authentication** → add **Universal Auth**:
   - Access Token TTL: short, e.g. `600` seconds (a deploy needs it for
     seconds only).
   - **Trusted IPs**: if you know the public IP the Jenkins agent uses to
     reach Infisical, restrict both client secret and access token use to it.
     Otherwise leave the default.
3. Still under Universal Auth: copy the **Client ID**, then **Create client
   secret** (description: `jenkins`, no expiry or a long one you will
   remember to renew). Copy the **Client Secret** now: it is shown only once.
   Do not paste it anywhere except Jenkins (next step).

## 5. Give the identity read-only access to the project

Open the **project** → **Access Control** (or Project Settings → Access) →
**Machine Identities** → **Add identity** → choose `ghcc-jenkins-deployer`
with role **Viewer** (read-only).

Repeat this step for every project Jenkins deploys.

## 6. Add the Jenkins credential (once)

In Jenkins: **Manage Jenkins** → **Credentials** → **System** → **Global
credentials** → **Add Credentials**:

| Field | Value |
| --- | --- |
| Kind | Username with password |
| Scope | Global |
| Username | the **Client ID** |
| Password | the **Client Secret** |
| ID | `ghcc-infisical-jenkins` (must match exactly) |
| Description | Infisical machine identity (Universal Auth) |

The shared script reads it with `withCredentials`, so Jenkins masks it in
build logs, and passes it to the Infisical CLI container only through
environment variables (never command-line arguments).

## 7. If you are not on Infisical US Cloud

The script uses `https://app.infisical.com`. For EU Cloud
(`https://eu.infisical.com`) or a self-hosted server, change
`INFISICAL_DOMAIN` near the top of `jenkins/Jenkinsfile.deploy`.

## Rotating the client secret

When an admin leaves, or if you think it leaked:

1. Identity → Universal Auth → **Create client secret** (new one).
2. Update the Jenkins credential `ghcc-infisical-jenkins` with it.
3. Run one deploy to check it works.
4. **Revoke** the old client secret in Infisical.

## Upgrading the Infisical CLI

The script pins the CLI image (`infisical/cli:0.46.3`). To upgrade, check
<https://github.com/Infisical/cli/releases>, change `INFISICAL_CLI_IMAGE`, and
run a test deploy of this project first. The script relies on
`infisical export --format=dotenv` writing `KEY='value'` lines. If a new version
changes that, the deploy stops with an error rather than starting the
container with wrong values.
