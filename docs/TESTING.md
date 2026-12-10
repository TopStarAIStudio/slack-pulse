# Manual test checklist

Run `npm run check` first. Then load the folder in `chrome://extensions` (Developer mode → Load unpacked).

## Guard
- [ ] On any non-Slack site, the popup shows "Pulse is locked here".
- [ ] On slack.com (not the app), the popup asks to open the workspace.
- [ ] After reloading the extension, an open Slack tab shows "Reload your Slack tab".

## Sync and audience
- [ ] Sync loads members; the count appears under "Workspace members".
- [ ] The US, Canada and Other tabs show zones or countries with correct local times.
- [ ] Admins, owners, pending invites, guests and external users are excluded when their chips are on.
- [ ] A job-title keyword (for example `CEO`) removes matching people.

## Compose
- [ ] Placeholders render in the preview; unknown ones are highlighted.
- [ ] "Send test to my own DMs" delivers to your self-DM.

## Sending
- [ ] Dry run completes without sending anything.
- [ ] A real run to one test recipient delivers once; a second run skips them ("never twice").
- [ ] Pause, resume and stop work, and the badge shows progress.
- [ ] Closing the Slack tab pauses the run with a clear reason.
