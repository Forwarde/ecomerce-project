import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE,
  createAdminSessionToken,
} from "@/lib/admin-session";
import {
  exchangeOAuthCode,
  getGitHubAuthConfig,
  getGitHubUser,
  isRepositoryCollaborator,
} from "@/lib/github-auth";

export const runtime = "nodejs";

const STATE_COOKIE = "github-oauth-state";

function stateMatches(expected: string | undefined, actual: string | undefined): boolean {
  if (!expected || !actual) return false;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

function redirectToLogin(request: NextRequest, error: string): NextResponse {
  const response = NextResponse.redirect(new URL(`/login?error=${error}`, request.url));
  response.cookies.set(STATE_COOKIE, "", {
    expires: new Date(0),
    maxAge: 0,
    path: "/api/auth/github",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

export async function GET(request: NextRequest) {
  const config = getGitHubAuthConfig();
  if (!config) return redirectToLogin(request, "setup");

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state") ?? undefined;
  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  if (
    request.nextUrl.searchParams.has("error") ||
    !code ||
    !stateMatches(expectedState, state)
  ) {
    return redirectToLogin(request, "oauth");
  }

  const accessToken = await exchangeOAuthCode(config, code);
  if (!accessToken) return redirectToLogin(request, "oauth");

  const user = await getGitHubUser(accessToken);
  if (!user) return redirectToLogin(request, "oauth");

  const isCollaborator = await isRepositoryCollaborator(config, user.login);
  if (isCollaborator === false) return redirectToLogin(request, "not-collaborator");
  if (isCollaborator !== true) return redirectToLogin(request, "setup");

  const response = NextResponse.redirect(new URL("/admin", config.appUrl));
  response.cookies.set(ADMIN_SESSION_COOKIE, createAdminSessionToken({
    githubId: user.id,
    login: user.login,
  }), {
    httpOnly: true,
    maxAge: ADMIN_SESSION_MAX_AGE,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  response.cookies.set(STATE_COOKIE, "", {
    expires: new Date(0),
    maxAge: 0,
    path: "/api/auth/github",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
