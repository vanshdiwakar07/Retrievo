# Retrievo — A Smart College Lost and Found Platform

Retrievo is a college lost-and-found website built with HTML, CSS, JavaScript and Supabase.

## Features
- Responsive home page and listing cards
- Student sign-up, sign-in and sign-out using Supabase Auth
- Lost and Found report submission to a shared Supabase database
- Search by item name, description, category, reporter or location
- Filter by report type, category and status
- View item details and reporter contact information
- Report owner can mark their own item as returned
- Supabase Row Level Security protects database writes
- Report dates limited to 1 January 2026 through the current date
- Indian 10-digit mobile number validation

## Supabase setup (one-time)
1. Open the Retrievo project in Supabase.
2. Open **SQL Editor → New query**.
3. Copy and run the complete contents of `supabase_setup.sql`.
4. Confirm the `items` table has `reporter_name` and `contact_email` columns.
5. In **Authentication → URL Configuration**, add your deployed GitHub Pages URL to **Site URL** and **Redirect URLs** (for example `https://YOUR-USERNAME.github.io/Retrievo/`).
6. In **Authentication → Providers → Email**, decide whether email confirmation is enabled. If enabled, users must confirm their email before signing in.

The project already has a profile-creation trigger named `on_auth_user_created` that calls `public.handle_new_user()`. Do not create a second trigger with that name. New profiles are assigned the `student` role by that existing function.

## Run locally
Because `script.js` uses JavaScript modules, run the site through a local web server (for example VS Code Live Server) rather than opening `index.html` as a `file://` URL.

## Deploy
Commit and push the updated files to the GitHub repository. GitHub Pages can serve the static website; Supabase provides authentication and the shared database.

## Security notes
- The Supabase publishable key is used in the browser and is designed to be public.
- Never put a Supabase secret/service-role key in `index.html`, `script.js`, GitHub, or any browser code.
- Database access depends on the RLS policies in `supabase_setup.sql`.
- Item reports are visible to signed-in users. Only the user who created a report can update or delete it.
- Contact email and phone are displayed in item details to signed-in users; do not submit personal contact information unless you intend to share it with the campus community.

## Team
- Divya Tyagi — Team Lead
- Niharika Bidlan — Team Member
- Vansh Diwakar — Team Member

Team ID: `IDS-III-2026-T218`  
Mentor: Mrs. Geetika Sharma


## Phase III notifications (email + in-app bell)

The website now includes a notification bell and calls a Supabase Edge Function for:
- Successful sign-in alerts to the signed-in user's email.
- Report-submitted confirmation to the person who submitted it.
- Possible-match alerts to the owner(s) of opposite-type reports with the same category and matching item name.
- Returned-status updates to the report owner and any possible matching report owner.

### One-time setup for notifications
1. Re-run the updated complete `supabase_setup.sql` in **Supabase Dashboard → SQL Editor → New query**. It is safe to run again: the notification table is created only if missing, and the policies are replaced by name.
2. In Supabase, open **Edge Functions** and create a function named `notify-event`.
3. Paste the code from `supabase/functions/notify-event/index.ts` and deploy it.
4. Create a Resend account and verify a sender domain. In **Supabase → Edge Functions → Secrets**, add:
   - `RESEND_API_KEY` = your Resend API key
   - `RESEND_FROM_EMAIL` = a sender address on your verified domain, e.g. `Retrievo <notifications@your-verified-domain.com>`
5. Keep `SUPABASE_SERVICE_ROLE_KEY` secret. Supabase provides it to Edge Functions; never paste it into website JavaScript or GitHub.
6. Commit and push the updated `index.html`, `script.js`, `style.css`, `supabase_setup.sql`, and `supabase/functions/notify-event/index.ts` to GitHub. Wait for GitHub Pages to finish deploying.

### Important behaviour and limitations
- Supabase Auth sends the account-confirmation email when email confirmation is enabled. The custom function sends a separate welcome alert when signup creates an active session, and a sign-in alert after a successful password login.
- A browser refresh does not send another login alert.
- Matching is a simple first-pass rule: same category, opposite report type, and item names that match or contain one another. It is not AI matching and users must verify a match themselves.
- Email delivery requires a verified Resend sender and valid secrets. Without Resend configured, the in-app notification can still be stored, but email will not be sent.
- The notification bell shows the latest 30 notifications for the signed-in user. Clicking a notification marks it as read.
- Do not put a Resend API key or Supabase service-role key in frontend files or commit them to GitHub.
