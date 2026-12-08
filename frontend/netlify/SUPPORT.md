# Support portal

A ticketing and support area at **/support**, linked from the site footer. It has three separate kinds of account, each with its own sign-in page:

| Account | Sign-in page | Can do |
|---|---|---|
| Client | `/support/client` (self sign-up) | Open tickets (subject, category, priority, description, optional file up to 4 MB), see only their own tickets and status, reply in the thread, mark a ticket solved or closed |
| Support agent | `/support/agent` | See the queue of new tickets, assign a ticket to themselves (or release it), change its status, reply to the client, add internal notes the client never sees |
| Super admin | `/support/admin` | Everything agents can do on any ticket, reassign tickets to anyone, create / disable / change the role of / reset the password of any account, website visitor dashboard, full activity log |

Each sign-in page only accepts its own kind of account. Every rule is enforced in the API (`netlify/lib/support/core.mjs`), not only hidden in the UI. Clients asking for someone else's ticket get "not found".

## How it is built

- **API:** one Netlify Function, `netlify/functions/support-api.mjs`, reached at `/api/support/*` (rewrite in `public/_redirects` and `netlify.toml`).
- **Data:** [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/), store name `apex-support` in production. It is included with Netlify, needs no extra account, and the function gets access automatically. Nothing to provision. Netlify shares site stores across all deploys, so deploy previews and branch deploys use their own store (`apex-support-deploy-preview`, `apex-support-branch-deploy`) and can never touch production data. `SUPPORT_STORE_NAME` overrides the name.
- **Sign-in:** passwords hashed with scrypt; sessions are signed (HMAC) HttpOnly, Secure, SameSite=Strict cookies. Disabling an account, changing its role, resetting its password or signing out ends its sessions straight away. 8 failed sign-ins per email locks it for 15 minutes.
- **CSRF:** changes need a custom header the site's own code sends, plus a same-origin check.
- **Activity log:** sign-ups, sign-ins (and failures), sign-outs, ticket created / assigned / released / status changed, messages, internal notes, files, account changes and setup. Each entry has the time, who did it, their role, the IP with the last part removed, and the country from Netlify's geo data.
- **Visitor counting** (`netlify/lib/support/analytics.mjs`): privacy-friendly, no cookies and no third-party service. Each page view sends a small beacon from the site's own JavaScript. A visitor is a hash of a daily-rotating salt plus IP and browser, so people count once a day and can't be tracked across days; raw IPs are never stored. Bots are filtered out because most crawlers never run the JavaScript, automation tools report `navigator.webdriver`, the server rejects known bot, crawler, headless and script user agents and requests without a browser language, and views lasting under a second aren't sent. Do Not Track and Global Privacy Control are respected. Staff pages (`/support/agent`, `/support/admin`) are not counted.

## Going live (one time)

1. In Netlify, go to **Site configuration > Environment variables** and add:

   | Name | Value |
   |---|---|
   | `SUPPORT_SESSION_SECRET` | **Required.** 64 random characters, e.g. the output of `openssl rand -hex 32`. Changing it signs everyone out. |
   | `SUPPORT_SETUP_TOKEN` | A second random value (16+ characters), only used for the one-time setup. |
   | `SUPPORT_ADMIN_EMAIL` | Optional: super admin email prefilled on the setup page (default `ceo@apexcerebro.co.uk`). |
   | `SUPPORT_AGENT_EMAILS` | Optional: support engineer email(s) prefilled on the setup page, comma-separated (default `jeff4conrad@hotmail.com`). |
   | `SUPPORT_NOTIFY_FROM` | Optional: sender for email alerts, e.g. `APEX CEREBRO Support <support@apexcerebro.co.uk>`. Uses the existing `RESEND_API_KEY` and must be on the verified domain. |
   | `SUPPORT_NOTIFY_TO` | Optional: who is emailed about new tickets (comma-separate for several). |
   | `SUPPORT_SITE_URL` | Optional: site address used in emails (default `https://apexcerebro.co.uk`). |

2. Deploy.
3. Open `https://<your site>/support/setup`. The super admin email (`ceo@apexcerebro.co.uk`) and support engineer email (`jeff4conrad@hotmail.com`) are prefilled. Enter the setup token, then choose a password for each account (you type them; they aren't stored anywhere in the code) and press **Create accounts**. One run creates both accounts. You can find the setup token in Netlify under Site configuration > Environment variables > `SUPPORT_SETUP_TOKEN`.
4. Delete `SUPPORT_SETUP_TOKEN` from Netlify (the page also stops working once a super admin exists).
5. Sign in at `/support/admin` (super admin) or `/support/agent` (support engineer). More accounts can be added under **Accounts**.

Without email settings everything still works; the team sees new tickets in the queue and clients see replies when they sign in.

You can also run the same one-time setup from the command line instead of step 3. It creates the same two accounts and asks for each password without showing it:

```
cd frontend
SUPPORT_STORE=netlify CONTEXT=production NETLIFY_SITE_ID=<site id> NETLIFY_AUTH_TOKEN=<personal access token> \
  npm run support:setup
```

Use `--admin-email` / `--agent-email` to override the emails. It refuses to run once setup is done. (`npm run support:create-admin` is the same command.)

## Running it locally

```
cd frontend
npm run support:dev                       # local API on :8888, data in frontend/.support-data (git-ignored)
npm start                                 # site on :3000, /api/support is proxied to the local API
npm run support:setup                         # asks for both passwords
npm run test:support                      # permission and visitor-counting tests
```

## Limits worth knowing

- Netlify Blobs is a key-value store, not a database. Lists are read by scanning keys, which is fine for thousands of tickets and a few hundred thousand page views a quarter. If it grows well past that, move to a database (for example Supabase or Netlify DB).
- "Visitors" are unique per day; over a period the dashboard adds the daily figures, so someone who visits on three days counts three times.
- Bot filtering removes the obvious and most of the subtle bots, but no filter is perfect.
- Attachments are limited to 4 MB (Netlify Function request limit).
- Add a line to the privacy policy about support accounts and the cookie-free visitor count.

## Email alerts

If `RESEND_API_KEY`, `SUPPORT_NOTIFY_FROM` and `SUPPORT_NOTIFY_TO` are set, a new ticket emails `SUPPORT_NOTIFY_TO`, and a public reply from an agent or admin emails the client. Each attempt is logged in the activity log as "Email alert sent", "Email alert failed" or "Email alert skipped". A failed email never stops a ticket or reply from being saved.
