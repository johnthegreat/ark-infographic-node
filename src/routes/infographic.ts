import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { join, resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import {
  DEFAULT_CONFIG,
  DEFAULT_SERVER_SETTINGS,
  DEFAULT_STRING_PROVIDER,
  computeStatValues,
  renderInfoGraphicSvg,
  colorizeCreature,
} from "ark-infographic";
import { renderInfoGraphicPng } from "ark-infographic/rasterizer";
import type { CreatureData, InfoGraphicConfig, ServerSettings, SrgbColor } from "ark-infographic";
import { ensureInitialized } from "../init.js";
import { colorLookup } from "../color-lookup.js";
import { getSpeciesInfo } from "../species-data.js";
import { cacheGet, cacheSet } from "../cache.js";
import { config } from "../config.js";
import type { InfographicRequestBody } from "../request-types.js";

export async function infographicRoute(fastify: FastifyInstance): Promise<void> {
  fastify.post("/api/infographic", async (request, reply) => {
    let body: InfographicRequestBody;
    try {
      body = request.body as InfographicRequestBody;
    } catch {
      return reply.status(400).send({ error: "Invalid JSON body" });
    }

    if (!body.creature?.speciesName || !body.creature.levelsWild || !body.creature.levelsDom) {
      return reply.status(400).send({
        error: "Missing required fields: creature.speciesName, creature.levelsWild, creature.levelsDom",
      });
    }

    if (
      !Array.isArray(body.creature.levelsWild) ||
      body.creature.levelsWild.length !== 12 ||
      !Array.isArray(body.creature.levelsDom) ||
      body.creature.levelsDom.length !== 12
    ) {
      return reply.status(400).send({
        error: "levelsWild and levelsDom must be arrays of exactly 12 numbers",
      });
    }

    const speciesName = body.creature.speciesName;
    const species = getSpeciesInfo(speciesName);
    if (!species) {
      return reply.status(400).send({ error: `Unknown species: ${speciesName}` });
    }

    // Check cache using SHA-256 of request body
    const rawBody = JSON.stringify(body);
    const cacheKey = createHash("sha256").update(rawBody).digest("hex");
    const cached = cacheGet(cacheKey);
    if (cached) {
      return reply.type(cached.contentType).send(cached.body);
    }

    const c = body.creature;
    const isBred = c.isBred ?? false;
    const tamingEffectiveness = c.tamingEffectiveness ?? 0;
    const imprintingBonus = c.imprintingBonus ?? 0;

    const isTamed = isBred || tamingEffectiveness > 0;
    const { valuesBreeding, valuesCurrent } = computeStatValues(
      species,
      c.levelsWild,
      c.levelsDom,
      c.levelsMutated ?? null,
      isTamed,
      isBred ? 1.0 : tamingEffectiveness,
      imprintingBonus,
    );

    const torpidityWild = c.levelsWild[2] ?? 0;
    const domSum = c.levelsDom.reduce((a, b) => a + b, 0);

    const creature: CreatureData = {
      speciesName,
      creatureName: c.creatureName ?? "",
      sex: c.sex ?? 0,
      isNeutered: c.isNeutered ?? false,
      isMutagenApplied: c.isMutagenApplied ?? false,
      isBred,
      levelsWild: c.levelsWild,
      levelsDom: c.levelsDom,
      levelsMutated: c.levelsMutated ?? null,
      valuesBreeding,
      valuesCurrent,
      colors: c.colors ?? [0, 0, 0, 0, 0, 0],
      tamingEffectiveness,
      imprintingBonus,
      mutations: c.mutations ?? 0,
      generation: c.generation ?? 0,
      level: torpidityWild + 1 + domSum,
      levelHatched: torpidityWild + 1,
    };

    const { format: _format, ...configOverrides } = body.options ?? {};
    const renderConfig: InfoGraphicConfig = {
      ...DEFAULT_CONFIG,
      fontName: "Liberation Sans",
      ...configOverrides,
    };

    const server: ServerSettings = {
      ...DEFAULT_SERVER_SETTINGS,
      game: body.game ?? "ASA",
    };

    // Fetch creature sprites from filesystem and colorize
    let creatureImageDataUri: string | undefined;
    try {
      const spritesDir = resolve(config.spritesDir);
      const suffix = server.game === "ASA" ? "_ASA" : "";
      const [baseBytes, maskBytes] = await Promise.all([
        fs.readFile(join(spritesDir, `${speciesName}${suffix}.png`)).catch(() => null),
        fs.readFile(join(spritesDir, `${speciesName}${suffix}_m.png`)).catch(() => null),
      ]);

      if (baseBytes) {
        let imageBytes: Uint8Array;
        if (maskBytes) {
          const regionColors: (SrgbColor | null)[] = [];
          for (let i = 0; i < 6; i++) {
            const colorId = creature.colors[i] ?? 0;
            if (species.enabledColorRegions[i] && colorId !== 0) {
              const col = colorLookup.getColor(colorId);
              regionColors.push([col.r, col.g, col.b]);
            } else {
              regionColors.push(null);
            }
          }
          imageBytes = colorizeCreature(new Uint8Array(baseBytes), new Uint8Array(maskBytes), regionColors);
        } else {
          imageBytes = new Uint8Array(baseBytes);
        }

        const base64 = Buffer.from(imageBytes).toString("base64");
        creatureImageDataUri = `data:image/png;base64,${base64}`;
      }
    } catch (err) {
      fastify.log.error({ err }, "Sprite fetch/colorize failed");
    }

    const format = body.options?.format ?? "png";

    let contentType: string;
    let responseBody: Buffer;

    if (format === "png") {
      await ensureInitialized();
      const png = renderInfoGraphicPng(
        creature,
        species,
        server,
        renderConfig,
        colorLookup,
        DEFAULT_STRING_PROVIDER,
        creatureImageDataUri,
      );
      contentType = "image/png";
      responseBody = Buffer.from(png.buffer as ArrayBuffer);
    } else {
      const svg = renderInfoGraphicSvg(
        creature,
        species,
        server,
        renderConfig,
        colorLookup,
        DEFAULT_STRING_PROVIDER,
        creatureImageDataUri,
      );
      contentType = "image/svg+xml";
      responseBody = Buffer.from(svg, "utf-8");
    }

    cacheSet(cacheKey, { contentType, body: responseBody });

    return reply
      .header("Cache-Control", "public, max-age=86400")
      .type(contentType)
      .send(responseBody);
  });
}
