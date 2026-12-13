/**
 * Sign-in configuration from the server environment (LW-004, ADR-003).
 *
 * Pure: takes an environment record so tests can exercise every rule. All
 * problems are reported together, and sign-in refuses to start rather than run
 * with a weak or partial setup. Values are never echoed in error messages.
 */
import path from "node:path";

export interface AuthConfig {
  /** Better Auth signing and encryption secret. */
  readonly secret: string;
  /** Origin the application is served from, without a trailing slash. */
  readonly baseUrl: string;
  readonly secureCookies: boolean;
  /**
   * Lowercase name of the header a trusted reverse proxy sets to the client
   * address. Null only in development, where every request is local.
   */
  readonly trustedClientIpHeader: string | null;
  /** Folder for the development mailbox; nothing is delivered. */
  readonly mailboxDirectory: string;
}

export class AuthConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Sign-in is not configured: ${problems.join(" ")}`);
    this.name = "AuthConfigError";
  }
}

type Environment = Readonly<Record<string, string | undefined>>;

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const HEADER_NAME = /^[a-z0-9-]{1,64}$/;
const TRUTHY = new Set(["1", "true", "yes", "on"]);
const MIN_SECRET_LENGTH = 32;
const MIN_SECRET_DISTINCT_CHARACTERS = 12;

export function parseAuthConfig(
  env: Environment,
  workingDirectory: string,
): AuthConfig {
  const problems: string[] = [];
  const production = env.NODE_ENV === "production";

  // Better Auth reads this variable itself and it can override our options.
  const telemetry = env.BETTER_AUTH_TELEMETRY?.trim().toLowerCase();
  if (telemetry !== undefined && TRUTHY.has(telemetry)) {
    problems.push("BETTER_AUTH_TELEMETRY must not enable telemetry.");
  }

  const secret = env.BETTER_AUTH_SECRET ?? "";
  if (
    secret.length < MIN_SECRET_LENGTH ||
    new Set(secret).size < MIN_SECRET_DISTINCT_CHARACTERS
  ) {
    problems.push(
      `BETTER_AUTH_SECRET must be a random value of at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }

  const baseUrl = parseBaseUrl(env.LW_AUTH_BASE_URL, production, problems);

  const header = env.LW_TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase() ?? "";
  if (header !== "" && !HEADER_NAME.test(header)) {
    problems.push("LW_TRUSTED_CLIENT_IP_HEADER must be a plain header name.");
  }
  if (production && header === "") {
    problems.push(
      "LW_TRUSTED_CLIENT_IP_HEADER is required in production so abuse limits apply per client.",
    );
  }

  if (production) {
    // Real delivery is a hosting decision (LW-023). Until a reviewed transport
    // exists, production must not send invitations into a local folder.
    problems.push(
      "No email delivery is configured for production; sign-in stays disabled until one is reviewed and added.",
    );
  }
  const mailboxDirectory = path.resolve(
    workingDirectory,
    env.LW_MAILBOX_DIR ?? "../.local/mailbox",
  );

  if (problems.length > 0 || baseUrl === null) {
    throw new AuthConfigError(problems);
  }
  return {
    secret,
    baseUrl: baseUrl.origin,
    secureCookies: baseUrl.protocol === "https:",
    trustedClientIpHeader: header === "" ? null : header,
    mailboxDirectory,
  };
}

function parseBaseUrl(
  raw: string | undefined,
  production: boolean,
  problems: string[],
): URL | null {
  const message =
    "LW_AUTH_BASE_URL must be the application's origin, such as https://legal.example.test.";
  let url: URL;
  try {
    url = new URL(raw ?? "");
  } catch {
    problems.push(message);
    return null;
  }
  const bareOrigin =
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === "" &&
    url.username === "" &&
    url.password === "";
  const allowedProtocol =
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      !production &&
      LOOPBACK_HOSTS.has(url.hostname));
  if (!bareOrigin || !allowedProtocol) {
    problems.push(
      `${message} Plain http is accepted only for a loopback address outside production.`,
    );
    return null;
  }
  return url;
}
