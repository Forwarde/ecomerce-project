# GitHub collaborator sign-in

The admin area accepts GitHub accounts that are collaborators on `Forwarde/ecomerce-project`.

## GitHub App setup

1. Set the GitHub App callback URL to `{APP_URL}/api/auth/github/callback`.
2. Grant the app read-only access to the user's profile and read-only repository administration access for collaborator checks.
3. Install the app on `Forwarde/ecomerce-project`.
4. Configure the variables listed in `.env.example` in `.env.local` for local development and in the deployment environment for production.

`AUTH_SECRET` must be a random value of at least 32 characters. Generate one with `openssl rand -base64 32`. For `GITHUB_APP_PRIVATE_KEY`, represent line breaks as `\n` if the environment does not support multiline values.

Do not commit `.env.local` or any secret values.
