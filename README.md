# Pulse: Timezone DMs for Slack

A Chrome extension (Manifest V3) that sends personalized Slack DMs to your US teammates at the right time in each person's timezone.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Open your workspace at **https://app.slack.com**, sign in, and click the Pulse icon.

## Features

| Area | What it does |
|---|---|
| **Safety lock** | Runs only on an `app.slack.com` tab. On any other site the popup is locked. A campaign also pauses if its Slack tab is closed or leaves Slack. |
| **Timezones by region** | Switch between **US** (Eastern, Central, Mountain, Arizona, Pacific, Alaska, Hawaii), **Canada** (Newfoundland, Atlantic, Eastern, Central, Saskatchewan, Mountain, Pacific) and **Other countries** (grouped by country automatically). You can mix selections across regions. Each zone shows its live local time and member count. |
| **Never twice** | On by default. Everyone you send to is added to a permanent sent list and is never messaged again. Pulse can also check your Slack DM history and scheduled messages, skipping anyone you already DMed. Each person is reserved before the send, so a crash or reload can't cause a second message. The sent list can be exported, imported and cleared. |
| **Online only** | Checks each person's presence just before their DM and skips anyone who is away. |
| **Local work hours** | Sends only inside a window such as 9:00–17:30 in the recipient's own time, with an option to skip weekends. |
| **Their local time mode** | Uses Slack scheduled messages so each person gets the DM at, for example, 9:30 AM their time, with a random spread of a few minutes. |
| **Personalization** | Variables: `{firstName}` `{lastName}` `{fullName}` `{displayName}` `{title}` `{greeting}` `{localTime}` `{dayOfWeek}` `{zone}` `{country}` `{city}` `{myFirstName}` |
| **Fallbacks** | `{firstName:there}` prints "there" when a first name is missing. |
| **Spintax** | `{Hi|Hey|Hello}` picks one option for each recipient. |
| **Live preview** | Shows a Slack-style preview for a real recipient, with formatting and emoji. Shuffle to see other people and variations. |
| **Templates** | Save, update and delete reusable messages. Three starter templates are included. |
| **Test send** | Sends the rendered message to your own DMs first. |
| **Dry run** | Runs every step and logs the result without sending anything. |
| **Skip DnD** | Skips people who are snoozed or inside their Do Not Disturb hours. |
| **Allow again after N days** | Used only if you turn "Never twice" off. |
| **Member sync** | Runs inside the Slack tab with rate-limit retries. If `users.list` is blocked, it falls back to Slack's member directory, and partial results are kept. A stalled sync can always be retried. |
| **Pacing** | Random delay between DMs (8–20s by default), a daily cap, and automatic back-off when Slack rate-limits. |
| **Controls** | Pause, resume and stop. A campaign keeps running after you close the popup, and the toolbar badge shows its progress. |
| **Exports** | Results log and audience list as CSV. |

## How it works

- `content.js` runs in your Slack tab. It reads your signed-in session and makes Slack Web API calls on behalf of the extension. Your token never leaves the Slack page.
- `background.js` runs the campaign queue: presence and DnD checks, rendering, `conversations.open`, `chat.postMessage` or `chat.scheduleMessage`, pacing and rate-limit handling.
- `popup.*` is the user interface. `lib/shared.js` holds the timezone, templating and formatting helpers.

## Responsible use

Messages are sent from **your** Slack account. Only message people who expect to hear from you, and follow your workspace's policies. Slack can restrict accounts that send unsolicited bulk DMs. Keep the delays and daily cap at sensible values.

## Development

```
npm run check
```

Syntax-checks every script and validates `manifest.json`. CI runs the same check on every push and pull request. See [docs/TESTING.md](docs/TESTING.md) for the manual test checklist.
