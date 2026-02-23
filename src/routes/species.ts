import type { FastifyInstance } from "fastify";
import { getSpeciesNames } from "../species-data.js";

export async function speciesRoute(fastify: FastifyInstance): Promise<void> {
  fastify.get("/api/species", async (_request, reply) => {
    return reply.send(getSpeciesNames());
  });
}
