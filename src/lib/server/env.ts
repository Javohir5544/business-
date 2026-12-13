import "server-only";

/** Central, validated access to configuration. Secrets never leave the server. */
function opt(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export const env = {
  appUrl: (opt("APP_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  sessionSecret: opt("SESSION_SECRET"),
  anthropicKey: opt("ANTHROPIC_API_KEY"),
  aiModel: opt("AI_MODEL") ?? "claude-opus-5-5",
  geminiKey: opt("GEMINI_API_KEY"),
  geminiModel: opt("GEMINI_MODEL") ?? "gemini-3.5-flash-lite",
  /** "gemini" (free tier) or "anthropic". Defaults to whichever key is set, Gemini first. */
  aiProvider: (opt("AI_PROVIDER") ?? (opt("GEMINI_API_KEY") ? "gemini" : "anthropic")) as "gemini" | "anthropic",
  telegramToken: opt("TELEGRAM_BOT_TOKEN"),
  telegramUsername: opt("TELEGRAM_BOT_USERNAME"),
  telegramWebhookSecret: opt("TELEGRAM_WEBHOOK_SECRET"),
  storageDriver: (opt("STORAGE_DRIVER") ?? "local") as "local" | "s3" | "db",
  storageEndpoint: opt("STORAGE_ENDPOINT"),
  storageBucket: opt("STORAGE_BUCKET"),
  storageRegion: opt("STORAGE_REGION") ?? "auto",
  storageAccessKey: opt("STORAGE_ACCESS_KEY"),
  storageSecretKey: opt("STORAGE_SECRET_KEY"),
  isProd: process.env.NODE_ENV === "production",
};

export const features = {
  ai: () => Boolean(env.aiProvider === "gemini" ? env.geminiKey : env.anthropicKey),
  telegram: () => Boolean(env.telegramToken && env.telegramWebhookSecret),
};
