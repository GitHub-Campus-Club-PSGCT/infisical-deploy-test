// Used ONLY by `npm run dev` on your laptop. In the Docker image this file is
// overwritten on container startup from the API_BASE_URL environment variable.
// Never put secrets here: this file is public.
window.__APP_CONFIG__ = { API_BASE_URL: "http://localhost:8080/infisical-test-api" };
