# Changelog

## 1.0.0

### Sending
- Send now, or schedule each DM for a set time in the recipient's own timezone.
- Online-only sending, local work-hours window, weekend skipping, Do Not Disturb skipping.
- Random delays, daily cap, automatic back-off on Slack rate limits.
- Pause, resume and stop; campaigns keep running after the popup closes.

### Audience
- Timezone groups for the US, Canada and other countries (grouped by country).
- Never messages admins and owners, pending invitations, guests, external Slack Connect users, or people with listed job titles.
- Member sync runs inside the Slack tab, with a fallback to Slack's member directory.

### Duplicate protection
- Permanent sent list: nobody is messaged twice.
- Checks Slack DM history and scheduled messages before sending.
- Each recipient is reserved before the send, so an interruption can't cause a second message.

### Messages
- Placeholders such as `{firstName}`, `{greeting}` and `{localTime}`, with fallbacks and `{Hi|Hey}` variations.
- Live Slack-style preview, templates, test send to yourself, and dry run.

### Safety
- Runs only on app.slack.com; blocked on every other site.
- Detects an outdated helper script in the Slack tab and asks for a reload.
