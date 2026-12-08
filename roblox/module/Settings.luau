--[[
	Admin Hub by RUSHED: settings
	This script lives in ServerScriptService, so players can never see it.
	Only people who can edit your game can read it, including the game key.
]]

return {
	-- Your game key from the Admin Hub website. Leave empty to use Admin Hub in game only.
	GameKey = "",

	-- Where the web panel lives. You don't need to change this.
	ApiUrl = "https://ddaxsaaqljibhhatyhpz.supabase.co/functions/v1/ah-hub",

	-- Type this before a command in chat, for example ;kick Name
	Prefix = ";",

	-- Give roles from a Roblox group. Set GroupId to 0 to turn this off.
	-- Each role is given to everyone at or above that rank number in the group.
	GroupId = 0,
	GroupRanks = {
		Owner = 255,
		["Head Admin"] = 250,
		Admin = 200,
		Moderator = 100,
		["Trial Moderator"] = 50,
	},

	-- Give roles to specific people by user ID, for example [12345678] = "Admin".
	-- The game's owner is always Owner.
	Users = {},

	-- Anti-exploit checks run on the server and only watch movement.
	AntiExploit = {
		Enabled = true,
		MaxSpeed = 32, -- studs per second before a player is flagged (raised automatically if your game sets a higher WalkSpeed)
		MaxAirTime = 3, -- seconds in the air, not falling, before a player is flagged
		MaxTeleport = 150, -- studs moved in one check before a player is flagged
		AutoKick = false, -- kick right away instead of waiting for staff
		Checks = { Speed = true, Teleport = true, Fly = true }, -- set one to false to turn that check off
		-- Movement your game causes on the server (throws, knockback, teleports, rides) is ignored
		-- automatically. For special moves done only on the player's screen, set the player
		-- attribute AdminHubSkip to true from a server script while it lasts.
	},

	-- Send chat to your web panel so staff can read it there. Only text that has been through
	-- Roblox's filter is sent, and the website keeps it for 7 days. Set to false to turn it off.
	ShareChatWithWeb = true,

	-- Which announcement UI to use: "auto" picks your game's own (Exe 6, the Global Message kit,
	-- or a ModuleScript called AdminHubAnnounce) and falls back to Admin Hub's banner.
	-- Or set "exe", "global", "custom" or "adminhub".
	Announcements = "auto",

	-- Only for Announcements = "remote": your game's own announcement RemoteEvent and what it expects, in order
	-- (from name, text, userId, title, seconds). Leave empty to let Admin Hub find common ones.
	AnnounceRemote = "",
	AnnounceArgs = "name,text,userId",
}
