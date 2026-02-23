import Fastify from "fastify";
import { config } from "./config.js";
import { initCache } from "./cache.js";
import { infographicRoute } from "./routes/infographic.js";
import { speciesRoute } from "./routes/species.js";

const fastify = Fastify({ logger: true });

initCache(config.cacheMaxSize);

await fastify.register(infographicRoute);
await fastify.register(speciesRoute);

fastify.get("/api/health", async (_request, reply) => {
  return reply.send({ status: "ok" });
});

try {
  await fastify.listen({ port: config.port, host: config.host });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
