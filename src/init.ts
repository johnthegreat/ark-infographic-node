import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { initRasterizer } from "ark-infographic/rasterizer";
import { config } from "./config.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

let initialized = false;

/**
 * Lazily initialize the resvg rasterizer with WASM + fonts.
 * Safe to call multiple times — only runs once.
 *
 * WASM path resolution: after tsc, this file is in dist/, so node_modules
 * is one level up (../node_modules/...).
 */
export async function ensureInitialized(): Promise<void> {
  if (initialized) return;

  // Resolve WASM from node_modules relative to dist/ (after tsc compilation)
  const wasmPath = resolve(__dirname, "../node_modules/@resvg/resvg-wasm/index_bg.wasm");
  console.log(`Loading WASM from: ${wasmPath}`);
  const wasmBuffer = new Uint8Array(readFileSync(wasmPath)).buffer;

  const fontsDir = resolve(config.fontsDir);
  const regularPath = join(fontsDir, "LiberationSans-Regular.ttf");
  const boldPath = join(fontsDir, "LiberationSans-Bold.ttf");

  const regularBuffer = new Uint8Array(readFileSync(regularPath)).buffer;
  const boldBuffer = new Uint8Array(readFileSync(boldPath)).buffer;

  await initRasterizer(wasmBuffer, [
    { name: "Liberation Sans", data: regularBuffer, weight: 400 },
    { name: "Liberation Sans", data: boldBuffer, weight: 700 },
  ]);

  initialized = true;
}
