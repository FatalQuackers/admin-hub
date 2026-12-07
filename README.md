# Flare Web (prototype)

A clickable prototype of a browser admin panel for Roblox games, styled after Exe 6, made to pitch to Flare Studios.

**Website:** https://fatalquackers.github.io/flare-web-panel/

**Live demo:** https://fatalquackers.github.io/flare-web-panel/demo/

It shows two ways a game could connect:

- **Exe 7 or Exe 6**: turned on from Exe's Apps in one click. Web actions run as normal Exe commands, using Exe roles and custom commands.
- **Bridge + custom panel**: a small module goes into any game, and an adapter connects it to the game's own admin panel.

Switch between them with the plug menu at the top of the demo.

## What you can try

- **Onboarding** in the Exe 6 onboarding style: sign in, pick a game, choose the connection, one-click install, pick an accent color
- **Home**: live stats, player count chart, quick command buttons, reports, recent activity, staff online
- **Servers**: every player is a dot; open a server to message, lock, slow mode, countdown or shut it down
- **People**: search everyone who has played, filter (online, reported, banned, warned, new accounts), or look up any Roblox username
- **Player profiles** like Exe 6's player card: playtime, account age, visits, kick, ban, notify, warn, teleport, spectate, ban history, warning history, chat history, staff notes, share to Team Connect
- **Bans** with Roblox Ban API options: duration, reason, moderator note, evidence, alt accounts, whole experience; bulk revoke up to 50
- **Commands**: 29 command buttons with Player, Slider, Text, Choice and Server parameters; star favorites to pin them on Home
- **Command bar**: press Ctrl K (or /) and type, for example "kick turbo"
- **Custom commands** builder
- **Live map**: a top-down map of each server with every player moving live; flagged players pulse red
- **Spectate**: follow one player on the map with live speed, height, what they're holding and their chat
- **Anti-exploit**: flags speed, fly, teleport and noclip, with confidence, a movement trail, adjustable limits and optional auto-kick
- **Live chat**: every message from every server as it's sent, with rule-breaking words highlighted
- **Analytics**: players over time, busiest hours, players who come back, server ping and moderation activity
- **Discord**: post reports, exploit flags, bans and shutdowns to a channel, and run `/flare` commands from Discord
- **Announcements**: banner, notification or countdown, now or scheduled
- **Activities**: searchable log of every staff action
- **Team Connect**: staff chat across servers, with shareable player cards
- **Customize**: accent color, theme, density, panel name, roles and permissions, who can use each command

Everything runs on sample data in the browser. Nothing is connected to Roblox. Settings are saved in your browser.

## Files

Website (repo root): `index.html`, `site.css`, `site.js`. The demo app is in `demo/`:


- `index.html`: page structure
- `styles.css`: Exe 6 style look and layout, including mobile
- `data.js`: sample players, servers, bans, reports and the command list
- `app.js`: views, player card, command runner, command bar, onboarding and the live simulation
- `lucide.min.js`: icon library ([Lucide](https://lucide.dev), ISC license)
