# Admin Hub by RUSHED

A browser admin panel for Roblox games. Kick, ban and watch every server from your phone or PC, catch exploiters, read and reply to chat, and keep your staff team in one place.

**Website:** https://fatalquackers.github.io/flare-web-panel/

**Live demo:** https://fatalquackers.github.io/flare-web-panel/demo/

It connects to a game in one of two ways (switch between them with the plug menu in the demo):

- **Admin Hub module**: our own in-game module, with chat commands like `;kick`, that connects every server to the web panel.
- **Bridge + your own panel**: a small module and adapter that connects the admin panel a game already uses.

## What you can try in the demo

- **Onboarding**: sign in, pick a game, choose the connection, one-click install, pick a colour
- **Home**: live stats, player chart, quick commands, reports, activity, staff online, anti-exploit and chat
- **Servers** and **Live map**: every player as a dot, or moving live on a top-down map
- **Spectate**: follow one player with live speed, height, what they're holding and their chat
- **People** and **player profiles**: search anyone, then kick, ban, warn, teleport, view history, chat and notes
- **Bans** with Roblox Ban API options: duration, reason, notes, evidence, alt accounts; bulk revoke up to 50
- **Anti-exploit**: speed, fly, teleport and noclip flags with confidence, adjustable limits and optional auto-kick
- **Live chat**: every server's chat as it's sent, with rule-breaking words highlighted; talk in a server or reply to players
- **Commands**: command buttons with player, slider, text, choice and server options; Ctrl K command bar; custom commands
- **Announcements**, **Activities**, **Team Connect**, **Analytics**
- **Discord**: alerts to a channel and `/hub` slash commands
- **Customize**: colour, light or dark mode, density, panel name, roles and permissions, who can use each command

Everything runs on sample data in the browser. Nothing is connected to Roblox. Settings are saved in your browser.

## Files

Website (repo root): `index.html`, `site.css`, `site.js`. The demo app is in `demo/`:

- `demo/index.html`: page structure
- `demo/styles.css`: look and layout, light and dark, including mobile
- `demo/data.js`: sample players, servers, bans, reports and the command list
- `demo/app.js`: views, player card, command runner, command bar, onboarding and the live simulation
- `demo/lucide.min.js`: icon library ([Lucide](https://lucide.dev), ISC license)

Roblox is a trademark of Roblox Corporation. Admin Hub isn't affiliated with or endorsed by Roblox.
