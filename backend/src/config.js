// Reads ALL configuration from environment variables.
//
// In production these come from Infisical: the Jenkins shared deploy script
// fetches them and passes them to `docker run --env-file`. Locally they come
// from the .env file via docker-compose.local.yml.
//
// RULE: never print the VALUE of a secret. We only ever log whether it is set.

const REQUIRED = ['MONGO_URI', 'JWT_SECRET', 'ADMIN_PASSWORD'];

function isSet(name) {
  const value = process.env[name];
  return typeof value === 'string' && value.length > 0;
}

// One log line per required variable, e.g. "MONGO_URI is set: yes".
// These lines show up in `docker logs`, which the Jenkins script prints.
for (const name of REQUIRED) {
  console.log(`${name} is set: ${isSet(name) ? 'yes' : 'no'}`);
}

const missing = REQUIRED.filter((name) => !isSet(name));
if (missing.length > 0) {
  console.error(
    `FATAL: missing required environment variable(s): ${missing.join(', ')}. ` +
      'Add them in Infisical (production) or in your local .env file, then restart.'
  );
  process.exit(1);
}

// BASE_PATH is the URL prefix the master nginx forwards to us, e.g.
// "/infisical-test-api". It must start with "/" and must NOT end with "/".
// Empty string (the default) means "serve at the root".
let basePath = process.env.BASE_PATH || '';
if (basePath === '/') basePath = '';
if (basePath && (!basePath.startsWith('/') || basePath.endsWith('/'))) {
  console.error(`FATAL: BASE_PATH must look like "/my-prefix" (got "${basePath}").`);
  process.exit(1);
}

const port = Number.parseInt(process.env.PORT || '8000', 10);
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  console.error('FATAL: PORT must be a number between 1 and 65535.');
  process.exit(1);
}

module.exports = {
  REQUIRED,
  isSet,
  basePath,
  port,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  adminPassword: process.env.ADMIN_PASSWORD,
};
