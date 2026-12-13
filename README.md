<div align="center">

<img src="icons/icon128.png" width="96" alt="Pulse logo">

# Pulse

**Slack DMs that arrive at the right moment, wherever your teammates are.**

A Chrome extension that sends personalized Slack messages timed to each person's own timezone,<br>
for teammates in the US, Canada and around the world.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-8b5cf6?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-Extension-d946ef?style=flat-square&logo=googlechrome&logoColor=white)
![No build step](https://img.shields.io/badge/build-none%20needed-f472b6?style=flat-square)
[![Check](https://github.com/TopStarAIStudio/slack-pulse/actions/workflows/check.yml/badge.svg)](https://github.com/TopStarAIStudio/slack-pulse/actions/workflows/check.yml)

<br>

<img src="docs/screenshots/showcase.png" alt="Pulse: compose, audience and campaign screens" width="100%">

</div>

---

## ✨ Why Pulse

A message that lands at 3 AM gets buried. Pulse looks at each recipient's timezone and sends when they're actually at work and online. Every message greets them by name, so it reads like you wrote it just for them.

- 🌎 **Right time, every time.** Send now to people inside their work hours, or schedule each DM for 9:30 AM *their* time.
- 🟢 **Online only.** Checks presence right before each message and skips anyone who's away or in Do Not Disturb.
- 🛡️ **Never twice.** A permanent sent list plus a check of your Slack DM history means nobody gets the same message twice.
- 🙅 **Never the wrong people.** Admins, owners, pending invites, guests, external users and chosen job titles are left out automatically.
- 🔒 **Locked to Slack.** Pulse only runs on `app.slack.com`. Everywhere else, it stays locked.

---

## 📸 A quick tour

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/compose.png" alt="Compose screen">
      <h3>✍️ Write once, personalize for everyone</h3>
      Click a chip to insert <code>{firstName}</code>, <code>{greeting}</code>, <code>{localTime}</code> and more.
      Add fallbacks like <code>{firstName:there}</code> and variations like <code>{Hi|Hey|Hello}</code>.
      The live preview shows exactly what a real teammate will see.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/audience-us.png" alt="Audience screen with US timezones">
      <h3>🗺️ Pick your audience by timezone</h3>
      Members are grouped into US and Canadian zones, each with a live local clock, a member count
      and a dot that shows whether it's work hours there right now.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/audience-world.png" alt="Audience screen with other countries">
      <h3>🌍 Reach teammates worldwide</h3>
      Everyone outside North America is grouped by country automatically: the UK, India, Germany,
      Brazil, Japan and more. Mix and match zones across all three regions.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/schedule.png" alt="Scheduling at local time">
      <h3>⏰ Deliver at their local time</h3>
      Choose a time like 9:30 AM, and each person gets the message at 9:30 in their own timezone,
      with a natural random spread. Weekends roll over to Monday.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/campaign.png" alt="Campaign in progress">
      <h3>📊 Watch it run</h3>
      Live progress, delivered/skipped/failed counts and a clear reason for every skip.
      Pause, resume or stop at any time. It keeps going after you close the popup.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/exclusions.png" alt="Exclusion settings">
      <h3>🛡️ Guardrails built in</h3>
      Leave out admins, owners, pending invitations, guests, Slack Connect users, or anyone whose
      job title matches words like <i>CEO</i> or <i>HR</i>. Duplicate protection is on from the start.
    </td>
  </tr>
</table>

---

## 🚀 Get started in a minute

1. **Download** this repo (Code → Download ZIP) and unzip it, or `git clone` it.
2. Open **`chrome://extensions`** and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the project folder.
4. Open your workspace at **[app.slack.com](https://app.slack.com)**, then click the **Pulse** icon in the toolbar.

> [!TIP]
> Pulse uses the Slack session you're already signed in with. There's no bot token, Slack app or server to set up.

> [!NOTE]
> After updating the extension, reload your open Slack tab once. Pulse detects an outdated tab and asks you to do this.

---

## 🧭 How to send your first campaign

| Step | Where | What to do |
|:---:|---|---|
| **1** | **Audience** | Press **Sync**, then pick zones or countries. Untick anyone you want to skip. |
| **2** | **Compose** | Write your message or pick a template. Check the preview, then **Send test to my own DMs**. |
| **3** | **Send** | Choose **Send now** or **Their local time**. Try a **Dry run** first if you like. |
| **4** | **Send** | Press **Start** and watch the live log. Export the results as CSV when it's done. |

<details>
<summary><b>🔤 All message placeholders</b></summary>

<br>

| Placeholder | Example output |
|---|---|
| `{firstName}` · `{lastName}` · `{fullName}` | Ava · Thompson · Ava Thompson |
| `{displayName}` | Ava |
| `{title}` | Product Manager |
| `{greeting}` | Good morning / Good afternoon / Good evening (their time) |
| `{localTime}` | 9:42 AM |
| `{dayOfWeek}` | Tuesday |
| `{zone}` | Eastern Time |
| `{country}` · `{city}` | Canada · Toronto |
| `{myFirstName}` | Your own first name |
| `{name:fallback}` | Uses the fallback when the value is empty, e.g. `{firstName:there}` |
| `{a\|b\|c}` | Picks one option at random for each person |

Slack formatting works too: `*bold*`, `_italic_`, `~strike~`, `` `code` `` and emoji like `:wave:`.

</details>

<details>
<summary><b>⚙️ All features</b></summary>

<br>

**Sending**
- Send now (online-only, inside local work hours, skipping Do Not Disturb) or schedule each DM for a set local time
- Random delay between messages, a daily cap, and automatic back-off when Slack rate-limits
- Pause, resume and stop; the toolbar badge shows progress; desktop notification when it finishes

**Audience**
- US zones: Eastern, Central, Mountain, Arizona, Pacific, Alaska, Hawaii
- Canadian zones: Newfoundland, Atlantic, Eastern, Central, Saskatchewan, Mountain, Pacific
- Other countries grouped automatically, with live local clocks
- Search, select all or none, check who's online, export the audience as CSV

**Duplicate protection**
- Permanent sent list: nobody is messaged twice (export, import or clear it in Settings)
- Checks your Slack DM history and scheduled messages before every send
- Each recipient is reserved before sending, so an interruption can't cause a double message

**Exclusions**
- Admins and owners, pending invitations, guests, external Slack Connect users
- Job-title keywords (whole-word match), e.g. `CEO, Founder, HR`

**Messages**
- Templates (three included), live Slack-style preview, test send to yourself, dry run

</details>

---

## 🏗️ How it works

```
  Popup (popup.*)  ──── start / pause / stop ────▶  Background engine (background.js)
        │                                                    │
        │ sync members                                       │ API calls
        ▼                                                    ▼
  ┌──────────────────────────────────────────────────────────────────┐
  │  Content script inside app.slack.com (content.js)                │
  │  uses your signed-in session · proxies API calls · syncs members │
  └──────────────────────────────────┬───────────────────────────────┘
                                     ▼
                              Slack Web API
```

- **`content.js`** runs inside your Slack tab. It reads your signed-in session and makes API calls for the extension, so your token never leaves the Slack page.
- **`background.js`** runs the campaign queue: checks, personalization, sending or scheduling, pacing and retries.
- **`popup.*`** is the interface, and **`lib/shared.js`** holds the timezone, templating and formatting helpers.

---

## 🤝 Use it kindly

Messages are sent from **your** Slack account. Only message people who expect to hear from you, and follow your workspace's policies. Slack can restrict accounts that send unwanted bulk DMs, so keep the delays and daily cap at sensible values.

---

## 🛠️ Development

No build step and no dependencies. Edit the files and reload the extension.

```bash
npm run check   # syntax-checks every script and validates manifest.json
```

CI runs the same check on every push and pull request. See [docs/TESTING.md](docs/TESTING.md) for the manual test checklist and [CHANGELOG.md](CHANGELOG.md) for what's new.

<div align="center">
<br>
<sub>Made with 💜 for teams that span timezones.</sub>
</div>
