export interface AppConfig {
  port: number;
  host: string;
  spritesDir: string;
  fontsDir: string;
  environment: string;
  cacheMaxSize: number;
}

export const config: AppConfig = {
  port: parseInt(process.env["PORT"] ?? "3000", 10),
  host: process.env["HOST"] ?? "0.0.0.0",
  spritesDir: process.env["SPRITES_DIR"] ?? "./data/sprites",
  fontsDir: process.env["FONTS_DIR"] ?? "./assets/fonts",
  environment: process.env["ENVIRONMENT"] ?? "production",
  cacheMaxSize: parseInt(process.env["CACHE_MAX_SIZE"] ?? "50", 10),
};
