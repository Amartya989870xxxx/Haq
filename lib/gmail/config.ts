// Server only. Settings are checked together: a missing or unsafe one turns Gmail off.
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.compose";
export const CALLBACK_PATH = "/api/gmail/callback";

export type GmailConfig = {
  clientId: string;
  clientSecret: string;
  origin: string;
  redirectUri: string;
  key: Buffer;
  secure: boolean; // https, so cookies can be Secure
  store: { kind: "local" } | { kind: "redis"; url: string; token: string };
};

type Env = Record<string, string | undefined>;

// Messages name the setting but never include its value.
export function readConfig(env: Env): GmailConfig {
  const need = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };

  const origin = need("APP_ORIGIN");
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error("APP_ORIGIN is not a web address");
  }
  if (url.origin !== origin) throw new Error("APP_ORIGIN must be only scheme, host and port, with no path or final slash");
  const localhost = url.protocol === "http:" && url.hostname === "localhost";
  if (url.protocol !== "https:" && !localhost) throw new Error("APP_ORIGIN must use https, except on localhost");

  const keyText = need("GMAIL_TOKEN_KEY");
  const key = Buffer.from(keyText, "base64");
  if (key.length !== 32 || key.toString("base64") !== keyText) {
    throw new Error("GMAIL_TOKEN_KEY must be 32 random bytes in base64 (openssl rand -base64 32)");
  }

  const kind = need("GMAIL_STORE");
  let store: GmailConfig["store"];
  if (kind === "local") {
    if (env.VERCEL || !localhost) throw new Error("GMAIL_STORE=local only works on http://localhost");
    store = { kind };
  } else if (kind === "redis") {
    if (localhost) throw new Error("GMAIL_STORE=redis needs an https APP_ORIGIN");
    const redisUrl = need("UPSTASH_REDIS_REST_URL");
    if (!redisUrl.startsWith("https://")) throw new Error("UPSTASH_REDIS_REST_URL must use https");
    store = { kind, url: redisUrl, token: need("UPSTASH_REDIS_REST_TOKEN") };
  } else {
    throw new Error("GMAIL_STORE must be local or redis");
  }

  return {
    clientId: need("GOOGLE_CLIENT_ID"),
    clientSecret: need("GOOGLE_CLIENT_SECRET"),
    origin,
    redirectUri: origin + CALLBACK_PATH,
    key,
    secure: !localhost,
    store,
  };
}

// null means Gmail is off, and the page hides every Gmail control.
export function gmailConfig(): GmailConfig | null {
  if (!process.env.GOOGLE_CLIENT_ID && !process.env.GMAIL_STORE) return null;
  try {
    return readConfig(process.env);
  } catch (err) {
    console.error("Gmail is off:", (err as Error).message);
    return null;
  }
}
