/**
 * Which web pages may use the game server. A browser says which page a connection comes from
 * (its Origin), so another website cannot quietly use the server, or its free allowance,
 * through its own visitors' browsers.
 */

/** The page addresses listed in a setting such as ALLOWED_ORIGINS, separated by commas. */
export function parseAllowedOrigins(text: string | undefined): string[] {
  return (text ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function hostnameOf(host: string): string | null {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return null;
  }
}

/**
 * Whether a connection from a page may use the server at `host` (the address it was reached
 * at). Pages from the same computer are let in, on any port, so the game's development server
 * can reach `npm run server`; so are pages listed in `allowed`. A connection that names no page
 * comes from a program rather than a browser, and is let in: the check is there to stop other
 * websites, and a program could claim any page anyway.
 */
export function isAllowedOrigin(
  origin: string | null | undefined,
  host: string | null | undefined,
  allowed: readonly string[],
): boolean {
  if (!origin) {
    return true;
  }
  if (allowed.includes(origin)) {
    return true;
  }
  let pageHost: string;
  try {
    pageHost = new URL(origin).hostname;
  } catch {
    // Such as "null", from a file opened from disk or a sandboxed frame.
    return false;
  }
  const serverHost = host ? hostnameOf(host) : null;
  return serverHost !== null && pageHost === serverHost;
}
