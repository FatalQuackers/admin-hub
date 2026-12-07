# Admin Hub for Roblox (step 1)

The Roblox side of Admin Hub by RUSHED: a Studio plugin that installs the Admin Hub module into a game.

## Install the plugin (no coding)

1. Download [`dist/AdminHubPlugin.rbxmx`](dist/AdminHubPlugin.rbxmx).
2. In Roblox Studio, open the **Plugins** tab and click **Plugins Folder**.
3. Drag `AdminHubPlugin.rbxmx` into that folder, then close and reopen Studio.
4. Open your game. On the **Plugins** tab, click **Admin Hub**.
5. Click **Install Admin Hub**. If Studio asks to allow script injection, allow it.
6. Press **Play** and type `;cmds` in chat to see your commands.

Prefer not to use the plugin? Drag [`dist/AdminHub.rbxmx`](dist/AdminHub.rbxmx) into **ServerScriptService** instead.

## What it does in game

- **Chat commands** for staff, for example `;kick Name reason`, `;ban Name 1d reason`, `;warn Name`, `;mute Name 10`, `;speed me 50`, `;fly me`, `;announce Hello`, `;countdown 10 Race starts in`, `;lock`, `;cmds`
- **Roles**: the game's owner is always Owner. Give roles by user ID or from your group's ranks in the Settings script.
- **Bans** use Roblox's own Ban API, so they follow the account into every server. Durations: `30m`, `2h`, `1d`, `7d`, `perm`.
- **Reports**: any player can type `;report Name reason`. Staff in the server get a message straight away.
- **Anti-exploit** watches movement on the server (speed, fly, teleport) and tells staff. Auto-kick is off unless you turn it on.
- **Web panel**: add a game key from the website (step 2) and allow HTTP requests to manage the game from any browser.

## Staying inside Roblox's rules

- All code is readable and copied into your game. Admin Hub never uses `require()` with an asset ID or loads code from the internet.
- Any text staff write that players will see (warnings, announcements, kick reasons, countdown labels, reports) goes through Roblox's text filter first. If the filter can't run, the text isn't shown.
- Bans use Roblox's official Ban API.
- The game only ever calls out to the web panel; nothing can call into the game.
- Chat is only sent to the web panel if you turn on `ShareChatWithWeb`, and only filtered text is sent.
- Selling happens on Roblox, through a game pass.

## Files

- `module/`: the in-game scripts (`Main`, `Settings`, `Core`, `Commands`, `AntiExploit`, `Web`, `AdminHubClient`)
- `plugin/`: the Studio plugin
- `build.py`: builds the files in `dist/` (`python3 build.py`)
