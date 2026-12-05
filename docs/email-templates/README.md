# Auth email templates

Branded HTML for the emails Supabase Auth sends. Supabase does not read these
files; paste each one into the dashboard.

Supabase dashboard → Authentication → Emails → Templates

| Template      | File                  | Subject                                 |
|---------------|-----------------------|-----------------------------------------|
| Confirm signup| `confirm-signup.html` | Welcome to Resunova: confirm your email |
| Magic Link    | `magic-link.html`     | Your Resunova sign-in link              |

Both use the same layout and colours as the emails the API sends
(`resume_gui/services/campaign_email.py` in resunova-api: dark header bar,
amber button). They use no images, so they read the same with images off.
The sign-up email lists the steps after confirming (scan, Fix all, aim at a
job); keep them in step with the product, and with the welcome email the API
sends after the first scan (`resume_gui/services/welcome_email.py`).

For the sender to read "Resunova <hello@resunova.io>" instead of Supabase's
default address (which is also limited to a few emails an hour), set up custom
SMTP under Authentication → Emails → SMTP Settings.
