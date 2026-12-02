# GitHub collaborator sign-in

The admin area accepts GitHub accounts that are collaborators on `Forwarde/ecomerce-project`.

## GitHub App setup

1. Create a GitHub App under the account that owns the repository.
2. Set the callback URL to `{APP_URL}/api/auth/github/callback`.
3. Grant the app read-only access to the user's profile and read-only repository administration access. The latter is used only to check collaborator membership.
4. Install the app on `Forwarde/ecomerce-project` only.
5. Add the App's client ID, client secret, App ID, private key, and installation ID to the environment.

Set these variables in `.env.local` for local development and in the deployment environment for production:

- `APP_URL`: the app's origin, for example `http://localhost:3000` locally or the production HTTPS origin.
- `AUTH_SECRET`: a random secret of at least 32 characters. Generate one with `openssl rand -base64 32`.
- `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`: the GitHub App OAuth credentials.
- `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_APP_INSTALLATION_ID`: the GitHub App credentials and installation ID. For environment variables that do not support multiline values, store the private key with `\n` between lines.

Do not commit `.env.local` or any of these secret values.
