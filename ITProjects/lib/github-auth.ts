import { createSign } from "node:crypto";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_REPOSITORY_OWNER = "Forwarde";
const GITHUB_REPOSITORY_NAME = "ecomerce-project";

export type GitHubAuthConfig = {
  appUrl: string;
  oauthClientId: string;
  oauthClientSecret: string;
  appId: string;
  appPrivateKey: string;
  installationId: string;
};

type GitHubUser = {
  id: number;
  login: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getGitHubAuthConfig(): GitHubAuthConfig | null {
  const {
    APP_URL,
    GITHUB_OAUTH_CLIENT_ID,
    GITHUB_OAUTH_CLIENT_SECRET,
    GITHUB_APP_ID,
    GITHUB_APP_PRIVATE_KEY,
    GITHUB_APP_INSTALLATION_ID,
  } = process.env;

  if (
    !APP_URL ||
    !GITHUB_OAUTH_CLIENT_ID ||
    !GITHUB_OAUTH_CLIENT_SECRET ||
    !GITHUB_APP_ID ||
    !GITHUB_APP_PRIVATE_KEY ||
    !GITHUB_APP_INSTALLATION_ID ||
    !process.env.AUTH_SECRET ||
    process.env.AUTH_SECRET.length < 32
  ) {
    return null;
  }

  let appUrl: URL;
  try {
    appUrl = new URL(APP_URL);
  } catch {
    return null;
  }

  if (
    !["http:", "https:"].includes(appUrl.protocol) ||
    appUrl.pathname !== "/" ||
    appUrl.search ||
    appUrl.hash ||
    (process.env.NODE_ENV === "production" && appUrl.protocol !== "https:")
  ) {
    return null;
  }

  return {
    appUrl: appUrl.origin,
    oauthClientId: GITHUB_OAUTH_CLIENT_ID,
    oauthClientSecret: GITHUB_OAUTH_CLIENT_SECRET,
    appId: GITHUB_APP_ID,
    appPrivateKey: GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n"),
    installationId: GITHUB_APP_INSTALLATION_ID,
  };
}

export function getGitHubCallbackUrl(config: GitHubAuthConfig): string {
  return new URL("/api/auth/github/callback", config.appUrl).toString();
}

export async function exchangeOAuthCode(
  config: GitHubAuthConfig,
  code: string,
): Promise<string | null> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: config.oauthClientId,
      client_secret: config.oauthClientSecret,
      code,
      redirect_uri: getGitHubCallbackUrl(config),
    }),
    cache: "no-store",
  });

  if (!response.ok) return null;
  const body: unknown = await response.json();
  return isRecord(body) && typeof body.access_token === "string" ? body.access_token : null;
}

export async function getGitHubUser(accessToken: string): Promise<GitHubUser | null> {
  const response = await fetch(`${GITHUB_API_BASE}/user`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "AtelierFlow",
    },
    cache: "no-store",
  });

  if (!response.ok) return null;
  const body: unknown = await response.json();
  if (
    !isRecord(body) ||
    typeof body.id !== "number" ||
    !Number.isSafeInteger(body.id) ||
    typeof body.login !== "string" ||
    !/^[a-zA-Z0-9-]{1,39}$/.test(body.login)
  ) {
    return null;
  }

  return { id: body.id, login: body.login };
}

function createGitHubAppJwt(config: GitHubAuthConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsignedToken = [
    encode({ alg: "RS256", typ: "JWT" }),
    encode({ iat: now - 60, exp: now + 540, iss: config.appId }),
  ].join(".");
  const signer = createSign("RSA-SHA256");
  signer.update(unsignedToken);
  signer.end();

  return `${unsignedToken}.${signer.sign(config.appPrivateKey).toString("base64url")}`;
}

async function getInstallationAccessToken(config: GitHubAuthConfig): Promise<string | null> {
  const response = await fetch(
    `${GITHUB_API_BASE}/app/installations/${encodeURIComponent(config.installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${createGitHubAppJwt(config)}`,
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "AtelierFlow",
      },
      body: JSON.stringify({ repositories: [GITHUB_REPOSITORY_NAME] }),
      cache: "no-store",
    },
  );

  if (!response.ok) return null;
  const body: unknown = await response.json();
  return isRecord(body) && typeof body.token === "string" ? body.token : null;
}

export async function isRepositoryCollaborator(
  config: GitHubAuthConfig,
  login: string,
): Promise<boolean | null> {
  const installationToken = await getInstallationAccessToken(config);
  if (!installationToken) return null;

  const response = await fetch(
    `${GITHUB_API_BASE}/repos/${GITHUB_REPOSITORY_OWNER}/${GITHUB_REPOSITORY_NAME}/collaborators/${encodeURIComponent(login)}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${installationToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "AtelierFlow",
      },
      cache: "no-store",
    },
  );

  if (response.status === 204) return true;
  if (response.status === 404) return false;
  return null;
}
