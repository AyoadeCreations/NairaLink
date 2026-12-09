import app from "../server/index";

/* Vercel keeps the Express app mounted on every request, so the in-memory
   caches survive between invocations on the same instance. */
export default app;
