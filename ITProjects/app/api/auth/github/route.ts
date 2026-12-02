import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getGitHubAuthConfig, getGitHubCallbackUrl } from "@/lib/github-auth";

export const runtime = "nodejs";

const STATE_COOKIE = "github-oauth-state";

export async function GET(request: NextRequest) {
  const config = getGitHubAuthConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/login?error=setup", request.url));
  }

  const state = randomBytes(32).toString("hex");
  const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
  authorizationUrl.searchParams.set("client_id", config.oauthClientId);
  authorizationUrl.searchParams.set("redirect_uri", getGitHubCallbackUrl(config));
  authorizationUrl.searchParams.set("scope", "read:user");
  authorizationUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    maxAge: 60 * 10,
    path: "/api/auth/github",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
