--[[
	Admin Hub by RUSHED: Studio plugin
	Adds an "Admin Hub" button to the Plugins tab. Click it to install or update
	Admin Hub in the open place and set your game key, group and web connection.
	The plugin copies readable scripts into your game. It never loads code from the internet.
]]

local ServerScriptService = game:GetService("ServerScriptService")
local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local Selection = game:GetService("Selection")

local VERSION = "1.0.0"
local WEBSITE = "fatalquackers.github.io/flare-web-panel"

-- the module's scripts, filled in by the build step
local SOURCES = {
	Main = [=[
--[[
	Admin Hub by RUSHED
	Starts Admin Hub when your game starts. You don't need to change anything here:
	edit the Settings script next to this one instead.
	All of Admin Hub's code is in this folder and readable. It never loads code from anywhere else.
]]

local Players = game:GetService("Players")
local StarterPlayer = game:GetService("StarterPlayer")
local MarketplaceService = game:GetService("MarketplaceService")
local GroupService = game:GetService("GroupService")
local TextChatService = game:GetService("TextChatService")

local folder = script.Parent
local Core = require(folder.Core)
local Commands = require(folder.Commands)
local AntiExploit = require(folder.AntiExploit)
local Web = require(folder.Web)

-- RUSHED's Admin Hub game pass. The web panel needs the game's owner to own it.
-- In-game commands and anti-exploit work either way.
local LICENSE_PASS_ID = 0

-- put the player-side script where every player gets it
local client = folder:FindFirstChild("AdminHubClient")
if client and not StarterPlayer.StarterPlayerScripts:FindFirstChild("AdminHubClient") then
	client:Clone().Parent = StarterPlayer.StarterPlayerScripts
end

-- locked servers only let staff in
Players.PlayerAdded:Connect(function(player)
	if Core.Locked and not Core.isStaff(player.UserId) then
		player:Kick("This server is locked right now. Please join another one.")
	end
end)

-- player reports: anyone can type ;report Name reason
local lastReport: { [number]: number } = {}
local function report(player: Player, target: Player?, reason: string)
	if not target or target == player then
		return Core.send(player, "notify", { title = "Report not sent", body = "Type " .. Core.Settings.Prefix .. "report Name reason, using someone in this server." })
	end
	if os.clock() - (lastReport[player.UserId] or -999) < 60 then
		return Core.send(player, "notify", { title = "Report not sent", body = "You can send one report a minute." })
	end
	lastReport[player.UserId] = os.clock()
	local filtered = reason ~= "" and Core.filter(string.sub(reason, 1, 200), player.UserId) or "No reason given"
	Core.event("report", { fromId = player.UserId, fromName = player.Name, userId = target.UserId, name = target.Name, reason = filtered or "(reason couldn't be filtered)" })
	Core.notifyStaff("New report: " .. target.Name, filtered or "")
	Core.send(player, "notify", { title = "Report sent", body = "Thanks. Staff will take a look.", tone = "good" })
end

local function tryReport(player: Player, message: string): boolean
	local prefix = Core.Settings.Prefix .. "report"
	if string.lower(string.sub(message, 1, #prefix)) ~= prefix then
		return false
	end
	local words = string.split(string.sub(message, #prefix + 2), " ")
	local who = table.remove(words, 1)
	local matches = Core.findPlayers(who, player)
	report(player, #matches == 1 and matches[1] or nil, table.concat(words, " "))
	return true
end

-- the same report, sent from a custom report button in your own UI:
-- ReplicatedStorage.AdminHub.Client:FireServer("report", { userId = 123, reason = "..." })
Core.Remote.OnServerEvent:Connect(function(player, kind, data)
	if kind ~= "report" or typeof(data) ~= "table" then
		return
	end
	local target = typeof(data.userId) == "number" and Players:GetPlayerByUserId(data.userId) or nil
	report(player, target, typeof(data.reason) == "string" and data.reason or "")
end)

-- chat commands
local function hook(player: Player)
	player.Chatted:Connect(function(message)
		if not tryReport(player, message) then
			Commands.fromChat(player, message)
		end
		if Core.Settings.ShareChatWithWeb then
			-- only filtered text ever leaves Roblox
			local filtered = Core.filter(message, player.UserId)
			if filtered then
				Core.event("chat", { userId = player.UserId, name = player.Name, text = filtered })
			end
		end
	end)
end
for _, p in Players:GetPlayers() do
	hook(p)
end
Players.PlayerAdded:Connect(hook)

-- slow mode, using TextChatService's delivery check
local lastMessage: { [number]: number } = {}
local function applySlowmode(channel: Instance)
	if channel:IsA("TextChannel") then
		channel.ShouldDeliverCallback = function(message: TextChatMessage)
			if Core.Slowmode <= 0 or not message.TextSource then
				return true
			end
			local id = message.TextSource.UserId
			if Core.isStaff(id) then
				return true
			end
			local now = os.clock()
			if now - (lastMessage[id] or -999) < Core.Slowmode then
				return false
			end
			lastMessage[id] = now
			return true
		end
	end
end
task.spawn(function()
	-- Roblox creates the chat channels just after the game starts
	local channels = TextChatService:WaitForChild("TextChannels", 30)
	if channels then
		for _, c in channels:GetChildren() do
			applySlowmode(c)
		end
		channels.ChildAdded:Connect(applySlowmode)
	end
end)

-- licence check for the web panel
local function ownerId(): number?
	if game.CreatorType == Enum.CreatorType.User then
		return game.CreatorId
	end
	local ok, info = pcall(GroupService.GetGroupInfoAsync, GroupService, game.CreatorId)
	return ok and info and info.Owner and info.Owner.Id or nil
end

local function licensed(): boolean
	if LICENSE_PASS_ID == 0 then
		return true
	end
	local id = ownerId()
	if not id then
		return false
	end
	local ok, owns = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, id, LICENSE_PASS_ID)
	return ok and owns
end

AntiExploit.start()
if licensed() then
	Web.start()
else
	warn("[Admin Hub] The web panel needs the Admin Hub game pass. In-game commands still work.")
end
print(string.format("[Admin Hub] Ready. Staff can type %scmds in chat to see their commands.", Core.Settings.Prefix))
]=],
	Settings = [=[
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
	},

	-- Send chat to your web panel so staff can read it there.
	-- Off by default. When on, messages are kept for 7 days.
	ShareChatWithWeb = false,
}
]=],
	Core = [=[
--[[
	Admin Hub by RUSHED: core
	Roles, text filtering, messages to players, finding players and the activity log.
	Everything here runs on the server.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextService = game:GetService("TextService")
local GroupService = game:GetService("GroupService")

local Settings = require(script.Parent.Settings)

local Core = {}

Core.Settings = Settings
Core.Roles = { "Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner" } -- index = power
Core.Locked = false
Core.Slowmode = 0
Core.LogBuffer = {} -- activity waiting to be sent to the web panel
Core.EventBuffer = {} -- reports, flags and chat waiting to be sent to the web panel

-- ---------- remotes ----------
local folder = ReplicatedStorage:FindFirstChild("AdminHub")
if not folder then
	folder = Instance.new("Folder")
	folder.Name = "AdminHub"
	folder.Parent = ReplicatedStorage
end
local remote = folder:FindFirstChild("Client")
if not remote then
	remote = Instance.new("RemoteEvent")
	remote.Name = "Client"
	remote.Parent = folder
end
Core.Remote = remote

-- ---------- roles ----------
function Core.power(roleName: string?): number
	if not roleName then
		return 0
	end
	return table.find(Core.Roles, roleName) or 0
end

local rankCache: { [number]: string? } = {}

local function computeRole(userId: number): string?
	-- the game's owner is always Owner
	if game.CreatorType == Enum.CreatorType.User and userId == game.CreatorId then
		return "Owner"
	end
	if game.CreatorType == Enum.CreatorType.Group then
		local ok, info = pcall(GroupService.GetGroupInfoAsync, GroupService, game.CreatorId)
		if ok and info and info.Owner and info.Owner.Id == userId then
			return "Owner"
		end
	end
	-- people listed by user ID
	if Settings.Users[userId] then
		return Settings.Users[userId]
	end
	-- group ranks
	if Settings.GroupId and Settings.GroupId > 0 then
		local player = Players:GetPlayerByUserId(userId)
		local ok, rank = pcall(function()
			if player then
				return player:GetRankInGroup(Settings.GroupId)
			end
			return 0
		end)
		if ok and rank and rank > 0 then
			local best, bestPower = nil, 0
			for roleName, minRank in Settings.GroupRanks do
				local p = Core.power(roleName)
				if rank >= minRank and p > bestPower then
					best, bestPower = roleName, p
				end
			end
			return best
		end
	end
	return nil
end

function Core.roleOf(userId: number): string?
	if rankCache[userId] == nil then
		rankCache[userId] = (computeRole(userId) or false) :: any
	end
	local r = rankCache[userId]
	return if r then r else nil
end

function Core.setRole(userId: number, roleName: string?)
	rankCache[userId] = (roleName or false) :: any
end

function Core.isStaff(userId: number): boolean
	return Core.roleOf(userId) ~= nil
end

Players.PlayerRemoving:Connect(function(player)
	rankCache[player.UserId] = nil
end)

-- ---------- text filtering (required by Roblox for any text shown to players) ----------
-- Returns filtered text, or nil if the filter could not run. Never show unfiltered text.
function Core.filter(text: string, fromUserId: number): string?
	local ok, result = pcall(function()
		local filtered = TextService:FilterStringAsync(text, fromUserId, Enum.TextFilterContext.PublicChat)
		return filtered:GetNonChatStringForBroadcastAsync()
	end)
	if ok then
		return result
	end
	warn("[Admin Hub] Text filter failed, message not shown:", result)
	return nil
end

-- ---------- messages to players ----------
-- kind: "notify" (small, one player), "banner" (everyone), "countdown", "fly"
function Core.send(player: Player, kind: string, data: any)
	remote:FireClient(player, kind, data)
end

function Core.sendAll(kind: string, data: any)
	remote:FireAllClients(kind, data)
end

function Core.notifyStaff(title: string, body: string)
	for _, p in Players:GetPlayers() do
		if Core.isStaff(p.UserId) then
			Core.send(p, "notify", { title = title, body = body })
		end
	end
end

-- ---------- finding players ----------
-- query: "me", "all", "others", or the start of a username or display name
function Core.findPlayers(query: string?, by: Player?): { Player }
	local found = {}
	if not query or query == "" then
		return found
	end
	local q = string.lower(query)
	if q == "me" and by then
		return { by }
	elseif q == "all" then
		return Players:GetPlayers()
	elseif q == "others" then
		for _, p in Players:GetPlayers() do
			if p ~= by then
				table.insert(found, p)
			end
		end
		return found
	end
	for _, p in Players:GetPlayers() do
		if string.sub(string.lower(p.Name), 1, #q) == q or string.sub(string.lower(p.DisplayName), 1, #q) == q then
			table.insert(found, p)
		end
	end
	return found
end

-- ---------- activity log ----------
function Core.log(byName: string, action: string, target: string?, detail: string?)
	local entry = { t = os.time(), staff = byName, action = action, target = target or "", detail = detail or "" }
	table.insert(Core.LogBuffer, entry)
	if #Core.LogBuffer > 200 then
		table.remove(Core.LogBuffer, 1)
	end
	print(string.format("[Admin Hub] %s: %s %s %s", byName, action, target or "", detail or ""))
end

function Core.event(kind: string, data: { [string]: any })
	data.kind = kind
	data.t = os.time()
	table.insert(Core.EventBuffer, data)
	if #Core.EventBuffer > 300 then
		table.remove(Core.EventBuffer, 1)
	end
end

return Core
]=],
	Commands = [=[
--[[
	Admin Hub by RUSHED: commands
	The same commands run from chat (for example ;kick Name reason) and from the web panel.
	Bans use Roblox's own Ban API, so they follow the account into every server.
]]

local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")
local Lighting = game:GetService("Lighting")
local TeleportService = game:GetService("TeleportService")
local TextChatService = game:GetService("TextChatService")

local Core = require(script.Parent.Core)

local Commands = {}
local list = {}

-- ---------- helpers ----------
local function humanoidOf(p: Player): Humanoid?
	local c = p.Character
	return c and c:FindFirstChildOfClass("Humanoid")
end

local function rootOf(p: Player): BasePart?
	local c = p.Character
	return c and c:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function names(targets: { Player }): string
	local out = {}
	for _, p in targets do
		table.insert(out, p.Name)
	end
	return table.concat(out, ", ")
end

-- "30m", "2h", "1d", "7d", "perm" -> seconds (-1 = permanent)
local function parseDuration(s: string?): number?
	if not s then
		return nil
	end
	s = string.lower(s)
	if s == "perm" or s == "permanent" or s == "forever" then
		return -1
	end
	local n, unit = string.match(s, "^(%d+)([mhdw]?)$")
	if not n then
		return nil
	end
	local mult = ({ m = 60, h = 3600, d = 86400, w = 604800 })[unit] or 3600
	return (tonumber(n) :: number) * mult
end

local function durationText(seconds: number): string
	if seconds < 0 then
		return "permanently"
	elseif seconds >= 86400 then
		return string.format("for %d day%s", seconds // 86400, seconds >= 172800 and "s" or "")
	elseif seconds >= 3600 then
		return string.format("for %d hour%s", seconds // 3600, seconds >= 7200 and "s" or "")
	end
	return string.format("for %d minutes", seconds // 60)
end

local function setMuted(p: Player, muted: boolean)
	local channels = TextChatService:FindFirstChild("TextChannels")
	if not channels then
		return
	end
	for _, channel in channels:GetChildren() do
		if channel:IsA("TextChannel") then
			for _, source in channel:GetChildren() do
				if source:IsA("TextSource") and source.UserId == p.UserId then
					source.CanSend = not muted
				end
			end
		end
	end
end

-- ---------- command list ----------
-- params: players | player | text | number | duration | username | server
local function add(def)
	list[def.name] = def
	for _, alias in def.aliases or {} do
		list[alias] = def
	end
end

add({ name = "kick", rank = "Trial Moderator", params = { "players", "text" }, help = "Remove from the server",
	run = function(ctx)
		local reason = ctx.text ~= "" and (Core.filter(ctx.text, ctx.by.userId) or "Removed by staff") or "Removed by staff"
		for _, p in ctx.targets do
			p:Kick(reason)
		end
		return true, "Kicked " .. names(ctx.targets)
	end })

add({ name = "ban", rank = "Moderator", params = { "username", "duration", "text" }, help = "Ban with Roblox's Ban API",
	run = function(ctx)
		local seconds = ctx.duration or 86400
		if seconds < 0 and Core.power(ctx.by.role) < Core.power("Head Admin") then
			return false, "Only Head Admins and Owners can ban permanently"
		end
		local reason = ctx.text ~= "" and (Core.filter(ctx.text, ctx.by.userId) or "Banned by staff") or "Banned by staff"
		local ok, err = pcall(function()
			Players:BanAsync({
				UserIds = ctx.userIds,
				ApplyToUniverse = true,
				Duration = seconds,
				DisplayReason = reason,
				PrivateReason = string.format("By %s via Admin Hub. %s", ctx.by.name, ctx.note or ""),
				ExcludeAltAccounts = not ctx.alts,
			})
		end)
		if not ok then
			return false, "Ban failed: " .. tostring(err)
		end
		return true, string.format("Banned %s %s", ctx.userNames, durationText(seconds))
	end })

add({ name = "unban", rank = "Admin", params = { "username" }, help = "Lift a ban",
	run = function(ctx)
		local ok, err = pcall(function()
			Players:UnbanAsync({ UserIds = ctx.userIds, ApplyToUniverse = true })
		end)
		if not ok then
			return false, "Unban failed: " .. tostring(err)
		end
		return true, "Unbanned " .. ctx.userNames
	end })

add({ name = "warn", rank = "Trial Moderator", params = { "players", "text" }, help = "Send a warning",
	run = function(ctx)
		local reason = ctx.text ~= "" and ctx.text or "Please follow the rules"
		local filtered = Core.filter(reason, ctx.by.userId)
		if not filtered then
			return false, "Couldn't filter the warning text"
		end
		for _, p in ctx.targets do
			Core.send(p, "notify", { title = "Warning from staff", body = filtered, tone = "warn" })
		end
		return true, "Warned " .. names(ctx.targets)
	end })

add({ name = "mute", rank = "Trial Moderator", params = { "players", "number" }, help = "Stop them chatting (minutes)",
	run = function(ctx)
		local minutes = math.clamp(ctx.number or 10, 1, 120)
		for _, p in ctx.targets do
			setMuted(p, true)
			Core.send(p, "notify", { title = "You've been muted", body = string.format("You can chat again in %d minutes.", minutes), tone = "warn" })
			task.delay(minutes * 60, function()
				if p.Parent then
					setMuted(p, false)
				end
			end)
		end
		return true, string.format("Muted %s for %d minutes", names(ctx.targets), minutes)
	end })

add({ name = "unmute", rank = "Trial Moderator", params = { "players" }, help = "Let them chat again",
	run = function(ctx)
		for _, p in ctx.targets do
			setMuted(p, false)
		end
		return true, "Unmuted " .. names(ctx.targets)
	end })

add({ name = "teleport", aliases = { "tp" }, rank = "Moderator", params = { "players", "server" }, help = "Move to another server",
	run = function(ctx)
		if not ctx.server or ctx.server == "" then
			return false, "No server given"
		end
		local options = Instance.new("TeleportOptions")
		options.ServerInstanceId = ctx.server
		local ok, err = pcall(function()
			TeleportService:TeleportAsync(game.PlaceId, ctx.targets, options)
		end)
		if not ok then
			return false, "Teleport failed: " .. tostring(err)
		end
		return true, "Teleporting " .. names(ctx.targets)
	end })

add({ name = "bring", rank = "Moderator", params = { "players" }, help = "Pull players to you", inGameOnly = true,
	run = function(ctx)
		local me = ctx.byPlayer and rootOf(ctx.byPlayer)
		if not me then
			return false, "You need to be in the game for this"
		end
		for i, p in ctx.targets do
			local r = rootOf(p)
			if r then
				p:SetAttribute("AdminHubMoved", os.clock()) -- so anti-exploit doesn't flag it
				r.CFrame = me.CFrame * CFrame.new(2 * i, 0, -4)
			end
		end
		return true, "Brought " .. names(ctx.targets)
	end })

add({ name = "goto", rank = "Trial Moderator", params = { "players" }, help = "Jump to a player", inGameOnly = true,
	run = function(ctx)
		local me = ctx.byPlayer and rootOf(ctx.byPlayer)
		local them = ctx.targets[1] and rootOf(ctx.targets[1])
		if not me or not them then
			return false, "You both need to be in the game for this"
		end
		me.CFrame = them.CFrame * CFrame.new(0, 0, 4)
		return true, "Went to " .. ctx.targets[1].Name
	end })

local function forEachRoot(ctx, fn)
	for _, p in ctx.targets do
		local r = rootOf(p)
		if r then
			fn(p, r)
		end
	end
end

add({ name = "freeze", rank = "Moderator", params = { "players" }, help = "Lock them in place",
	run = function(ctx)
		forEachRoot(ctx, function(_, r) r.Anchored = true end)
		return true, "Froze " .. names(ctx.targets)
	end })

add({ name = "unfreeze", aliases = { "thaw" }, rank = "Moderator", params = { "players" }, help = "Let them move again",
	run = function(ctx)
		forEachRoot(ctx, function(_, r) r.Anchored = false end)
		return true, "Unfroze " .. names(ctx.targets)
	end })

add({ name = "heal", rank = "Moderator", params = { "players" }, help = "Full health",
	run = function(ctx)
		for _, p in ctx.targets do
			local h = humanoidOf(p)
			if h then
				h.Health = h.MaxHealth
			end
		end
		return true, "Healed " .. names(ctx.targets)
	end })

add({ name = "respawn", aliases = { "re" }, rank = "Moderator", params = { "players" }, help = "Reset their character",
	run = function(ctx)
		for _, p in ctx.targets do
			p:LoadCharacter()
		end
		return true, "Respawned " .. names(ctx.targets)
	end })

add({ name = "speed", aliases = { "ws" }, rank = "Admin", params = { "players", "number" }, help = "Set walk speed",
	run = function(ctx)
		local v = math.clamp(ctx.number or 16, 0, 200)
		for _, p in ctx.targets do
			local h = humanoidOf(p)
			if h then
				h.WalkSpeed = v
			end
		end
		return true, string.format("Set speed %d for %s", v, names(ctx.targets))
	end })

add({ name = "jump", aliases = { "jp" }, rank = "Admin", params = { "players", "number" }, help = "Set jump power",
	run = function(ctx)
		local v = math.clamp(ctx.number or 50, 0, 300)
		for _, p in ctx.targets do
			local h = humanoidOf(p)
			if h then
				h.UseJumpPower = true
				h.JumpPower = v
			end
		end
		return true, string.format("Set jump power %d for %s", v, names(ctx.targets))
	end })

add({ name = "fly", rank = "Admin", params = { "players" }, help = "Toggle flying",
	run = function(ctx)
		for _, p in ctx.targets do
			p:SetAttribute("AdminHubFly", not p:GetAttribute("AdminHubFly"))
			Core.send(p, "fly", p:GetAttribute("AdminHubFly"))
		end
		return true, "Toggled fly for " .. names(ctx.targets)
	end })

add({ name = "god", rank = "Admin", params = { "players" }, help = "Toggle no damage",
	run = function(ctx)
		for _, p in ctx.targets do
			local c = p.Character
			if c then
				local ff = c:FindFirstChild("AdminHubGod")
				if ff then
					ff:Destroy()
				else
					local f = Instance.new("ForceField")
					f.Name = "AdminHubGod"
					f.Visible = false
					f.Parent = c
				end
			end
		end
		return true, "Toggled god mode for " .. names(ctx.targets)
	end })

add({ name = "invisible", aliases = { "invis" }, rank = "Admin", params = { "players" }, help = "Toggle hiding their character",
	run = function(ctx)
		for _, p in ctx.targets do
			local c = p.Character
			if c then
				local hide = not c:GetAttribute("AdminHubHidden")
				c:SetAttribute("AdminHubHidden", hide)
				for _, d in c:GetDescendants() do
					if d:IsA("BasePart") and d.Name ~= "HumanoidRootPart" then
						d.LocalTransparencyModifier = 0
						d.Transparency = hide and 1 or 0
					elseif d:IsA("Decal") then
						d.Transparency = hide and 1 or 0
					end
				end
			end
		end
		return true, "Toggled invisible for " .. names(ctx.targets)
	end })

add({ name = "give", rank = "Admin", params = { "players", "text" }, help = "Give a tool from ServerStorage > AdminHubTools",
	run = function(ctx)
		local tools = ServerStorage:FindFirstChild("AdminHubTools")
		local tool = tools and tools:FindFirstChild(ctx.text)
		if not tool or not tool:IsA("Tool") then
			return false, "Put tools in a folder called AdminHubTools in ServerStorage first"
		end
		for _, p in ctx.targets do
			tool:Clone().Parent = p:FindFirstChildOfClass("Backpack")
		end
		return true, string.format("Gave %s to %s", tool.Name, names(ctx.targets))
	end })

add({ name = "announce", aliases = { "m" }, rank = "Moderator", params = { "text" }, help = "Banner for everyone",
	run = function(ctx)
		if ctx.text == "" then
			return false, "Write a message"
		end
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, "Couldn't filter the message"
		end
		Core.sendAll("banner", { title = ctx.asServer and "Server" or ctx.by.name, body = filtered })
		return true, "Announced"
	end })

add({ name = "notify", aliases = { "pm" }, rank = "Trial Moderator", params = { "players", "text" }, help = "Private message",
	run = function(ctx)
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, "Couldn't filter the message"
		end
		for _, p in ctx.targets do
			Core.send(p, "notify", { title = "Message from " .. ctx.by.name, body = filtered })
		end
		return true, "Messaged " .. names(ctx.targets)
	end })

add({ name = "slowmode", rank = "Moderator", params = { "number" }, help = "Seconds between chat messages (0 = off)",
	run = function(ctx)
		Core.Slowmode = math.clamp(ctx.number or 0, 0, 60)
		Core.sendAll("notify", { title = "Slow mode", body = Core.Slowmode > 0 and string.format("You can send a message every %d seconds.", Core.Slowmode) or "Slow mode is off." })
		return true, "Slow mode " .. (Core.Slowmode > 0 and (Core.Slowmode .. "s") or "off")
	end })

add({ name = "lock", rank = "Admin", params = {}, help = "Toggle new players joining",
	run = function(ctx)
		Core.Locked = not Core.Locked
		return true, Core.Locked and "Server locked: only staff can join" or "Server unlocked"
	end })

add({ name = "time", rank = "Admin", params = { "number" }, help = "Set the time of day (0 to 24)",
	run = function(ctx)
		Lighting.ClockTime = math.clamp(ctx.number or 14, 0, 24)
		return true, "Time set to " .. Lighting.ClockTime
	end })

add({ name = "countdown", rank = "Moderator", params = { "number", "text" }, help = "Big on-screen timer",
	run = function(ctx)
		local seconds = math.clamp(ctx.number or 10, 3, 600)
		local label = ""
		if ctx.text ~= "" then
			label = Core.filter(ctx.text, ctx.by.userId) or ""
		end
		Core.sendAll("countdown", { seconds = seconds, label = label })
		return true, string.format("Countdown %ds started", seconds)
	end })

add({ name = "shutdown", rank = "Head Admin", params = { "text" }, help = "Close this server",
	run = function(ctx)
		local reason = ctx.text ~= "" and (Core.filter(ctx.text, ctx.by.userId) or "This server was closed by staff.") or "This server was closed by staff. Please rejoin."
		Core.Locked = true
		for _, p in Players:GetPlayers() do
			p:Kick(reason)
		end
		return true, "Server shut down"
	end })

add({ name = "cmds", aliases = { "commands", "help" }, rank = "Trial Moderator", params = {}, help = "List commands you can use",
	run = function(ctx)
		local seen, out = {}, {}
		for _, def in list do
			if not seen[def] and Core.power(ctx.by.role) >= Core.power(def.rank) then
				seen[def] = true
				table.insert(out, Core.Settings.Prefix .. def.name)
			end
		end
		table.sort(out)
		if ctx.byPlayer then
			Core.send(ctx.byPlayer, "notify", { title = "Your commands", body = table.concat(out, "  ") })
		end
		return true, nil
	end })

-- ---------- running a command ----------
-- by = { userId, name, role }, byPlayer = Player or nil (nil when it came from the web)
-- values (from the web) = { targets = {userIds}, username, duration, number, text, server, alts, note, asServer }
function Commands.run(name: string, by, byPlayer: Player?, values)
	local def = list[string.lower(name)]
	if not def then
		return false, "Unknown command: " .. name
	end
	if Core.power(by.role) < Core.power(def.rank) then
		return false, string.format("%s needs %s or higher", def.name, def.rank)
	end
	if def.inGameOnly and not byPlayer then
		return false, def.name .. " only works from inside the game"
	end

	local ctx = { by = by, byPlayer = byPlayer, targets = {}, text = values.text or "", number = values.number,
		duration = values.duration, server = values.server, alts = values.alts, note = values.note, asServer = values.asServer }

	-- players in this server
	if table.find(def.params, "players") then
		if values.targets then
			for _, id in values.targets do
				local p = Players:GetPlayerByUserId(id)
				if p then
					table.insert(ctx.targets, p)
				end
			end
		end
		if #ctx.targets == 0 then
			return false, "No matching players in this server"
		end
		-- staff can't act on someone with the same or a higher role
		for i = #ctx.targets, 1, -1 do
			local p = ctx.targets[i]
			if p ~= byPlayer and Core.power(Core.roleOf(p.UserId)) >= Core.power(by.role) then
				table.remove(ctx.targets, i)
			end
		end
		if #ctx.targets == 0 then
			return false, "You can't use that on staff with the same or a higher role"
		end
	end

	-- anyone by username or user ID, online or not (for bans)
	if table.find(def.params, "username") then
		local ids, labels = {}, {}
		for _, id in values.targets or {} do
			table.insert(ids, id)
			local p = Players:GetPlayerByUserId(id)
			table.insert(labels, p and p.Name or tostring(id))
		end
		if values.username and values.username ~= "" then
			local ok, id = pcall(Players.GetUserIdFromNameAsync, Players, values.username)
			if ok and id then
				table.insert(ids, id)
				table.insert(labels, values.username)
			else
				return false, "No Roblox user called " .. values.username
			end
		end
		if #ids == 0 then
			return false, "Say who: a username or a player in this server"
		end
		for _, id in ids do
			if Core.power(Core.roleOf(id)) >= Core.power(by.role) then
				return false, "You can't use that on staff with the same or a higher role"
			end
		end
		ctx.userIds, ctx.userNames = ids, table.concat(labels, ", ")
	end

	local ok, result, message = pcall(def.run, ctx)
	if not ok then
		warn("[Admin Hub] Command error:", result)
		return false, "Something went wrong running " .. def.name
	end
	if result then
		local targetText = ctx.userNames or (#ctx.targets > 0 and names(ctx.targets)) or ""
		Core.log(by.name, def.name, targetText, ctx.text)
	end
	return result, message
end

-- Chat: ";kick Name some reason"
function Commands.fromChat(player: Player, message: string)
	local prefix = Core.Settings.Prefix
	if string.sub(message, 1, #prefix) ~= prefix then
		return
	end
	local role = Core.roleOf(player.UserId)
	if not role then
		return
	end
	local words = string.split(string.sub(message, #prefix + 1), " ")
	local name = table.remove(words, 1)
	if not name or name == "" then
		return
	end
	local def = list[string.lower(name)]
	if not def then
		return Core.send(player, "notify", { title = "Unknown command", body = "Type " .. prefix .. "cmds to see yours.", tone = "warn" })
	end

	local values = { text = "" }
	local rest = {}
	for _, w in words do
		if w ~= "" then
			table.insert(rest, w)
		end
	end
	for _, param in def.params do
		if param == "players" then
			local who = table.remove(rest, 1)
			values.targets = {}
			for _, p in Core.findPlayers(who, player) do
				table.insert(values.targets, p.UserId)
			end
		elseif param == "username" then
			local who = table.remove(rest, 1)
			local matches = Core.findPlayers(who, player)
			if #matches == 1 then
				values.targets = { matches[1].UserId }
			else
				values.username = who
			end
		elseif param == "number" then
			values.number = tonumber(rest[1]) and tonumber(table.remove(rest, 1)) or nil
		elseif param == "duration" then
			local d = parseDuration(rest[1])
			if d then
				table.remove(rest, 1)
				values.duration = d
			end
		elseif param == "server" then
			values.server = table.remove(rest, 1)
		elseif param == "text" then
			values.text = table.concat(rest, " ")
			rest = {}
		end
	end

	local by = { userId = player.UserId, name = player.Name, role = role }
	local ok, msg = Commands.run(name, by, player, values)
	if msg then
		Core.send(player, "notify", { title = ok and "Done" or "Couldn't do that", body = msg, tone = ok and "good" or "warn" })
	end
end

function Commands.list()
	local seen, out = {}, {}
	for _, def in list do
		if not seen[def] then
			seen[def] = true
			table.insert(out, { name = def.name, rank = def.rank, params = def.params, help = def.help })
		end
	end
	return out
end

return Commands
]=],
	AntiExploit = [=[
--[[
	Admin Hub by RUSHED: anti-exploit
	Runs on the server and only looks at how characters move.
	It flags; staff decide. Auto-kick is off unless you turn it on in Settings.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Core = require(script.Parent.Core)

local AntiExploit = {}

local CHECK_EVERY = 0.5 -- seconds
local GRACE_AFTER_SPAWN = 4 -- seconds to ignore after spawning or being moved by staff
local COOLDOWN = 30 -- seconds before the same player can be flagged again

local state: { [Player]: any } = {}

local function flag(player: Player, kind: string, value: string, limit: string, confidence: number)
	local s = state[player]
	if not s or os.clock() - (s.lastFlag or -999) < COOLDOWN then
		return
	end
	s.lastFlag = os.clock()
	local cfg = Core.Settings.AntiExploit
	local detail = string.format("%s (%s), %d%% sure", value, limit, confidence)
	Core.event("detection", { userId = player.UserId, name = player.Name, type = kind, value = value, limit = limit, confidence = confidence })
	Core.notifyStaff(kind .. " flagged: " .. player.Name, detail)
	if cfg.AutoKick and confidence >= 95 and not Core.isStaff(player.UserId) then
		Core.log("Admin Hub", "Auto-kick", player.Name, kind .. ": " .. detail)
		player:Kick("Removed for unusual movement. If this was a mistake, please rejoin.")
	end
end

local function track(player: Player)
	state[player] = { grace = os.clock() + GRACE_AFTER_SPAWN, air = 0 }
	player.CharacterAdded:Connect(function()
		local s = state[player]
		if s then
			s.grace = os.clock() + GRACE_AFTER_SPAWN
			s.last = nil
			s.air = 0
		end
	end)
end

-- staff commands that move players call this so they aren't flagged
function AntiExploit.excuse(player: Player)
	local s = state[player]
	if s then
		s.grace = os.clock() + GRACE_AFTER_SPAWN
		s.last = nil
	end
end

local raycastParams = RaycastParams.new()
raycastParams.FilterType = Enum.RaycastFilterType.Exclude

local function check(player: Player, s, dt: number)
	local cfg = Core.Settings.AntiExploit
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not humanoid or not root or humanoid.Health <= 0 then
		s.last = nil
		return
	end
	-- skip anything staff or the game itself is doing on purpose
	if os.clock() < s.grace or os.clock() - (player:GetAttribute("AdminHubMoved") or -999) < GRACE_AFTER_SPAWN or humanoid.Sit or humanoid.SeatPart or root.Anchored
		or player:GetAttribute("AdminHubFly") or Core.isStaff(player.UserId) then
		s.last = root.Position
		s.air = 0
		return
	end

	local pos = root.Position
	if s.last then
		local flat = Vector3.new(pos.X - s.last.X, 0, pos.Z - s.last.Z).Magnitude
		-- teleport: a big jump in one check
		if flat > cfg.MaxTeleport then
			flag(player, "Teleport", string.format("Moved %d studs in %.1fs", flat, dt), string.format("limit %d", cfg.MaxTeleport), 97)
		else
			-- speed: allow for the game's own WalkSpeed plus some lag
			local speed = flat / dt
			local limit = math.max(cfg.MaxSpeed, humanoid.WalkSpeed * 1.6)
			if speed > limit then
				local conf = math.clamp(math.floor(70 + (speed / limit - 1) * 40), 70, 99)
				flag(player, "Speed", string.format("%d studs/s", speed), string.format("limit %d", limit), conf)
			end
		end
	end
	s.last = pos

	-- fly: in the air for a long time without falling
	raycastParams.FilterDescendantsInstances = { character }
	local ground = workspace:Raycast(pos, Vector3.new(0, -12, 0), raycastParams)
	local falling = root.AssemblyLinearVelocity.Y < -8
	if not ground and not falling and humanoid:GetState() ~= Enum.HumanoidStateType.Swimming then
		s.air += dt
		if s.air > cfg.MaxAirTime then
			flag(player, "Fly", string.format("In the air %.1fs", s.air), string.format("limit %ds", cfg.MaxAirTime), math.clamp(math.floor(75 + s.air * 3), 75, 98))
			s.air = 0
		end
	else
		s.air = 0
	end
end

function AntiExploit.start()
	if not Core.Settings.AntiExploit.Enabled then
		return
	end
	for _, p in Players:GetPlayers() do
		track(p)
	end
	Players.PlayerAdded:Connect(track)
	Players.PlayerRemoving:Connect(function(p)
		state[p] = nil
	end)
	local acc = 0
	RunService.Heartbeat:Connect(function(dt)
		acc += dt
		if acc < CHECK_EVERY then
			return
		end
		local step = acc
		acc = 0
		for player, s in state do
			check(player, s, step)
		end
	end)
end

return AntiExploit
]=],
	Web = [=[
--[[
	Admin Hub by RUSHED: web connection
	Every few seconds this server checks in with your Admin Hub web panel:
	it sends the player list and activity, and picks up commands staff sent from the website.
	The game always calls out; nothing on the internet can call into your game.
	Needs "Allow HTTP Requests" on (Game Settings > Security) and a GameKey in Settings.
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")

local Core = require(script.Parent.Core)
local Commands = require(script.Parent.Commands)

local Web = {}

local VERSION = "1.0.0"
local EVERY = 5 -- seconds between check-ins
local startedAt = os.time()
local results = {} -- outcomes of web commands, sent with the next check-in
local failures = 0

local function playerList()
	local out = {}
	for _, p in Players:GetPlayers() do
		local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
		local entry = { userId = p.UserId, name = p.Name, display = p.DisplayName, role = Core.roleOf(p.UserId) }
		if root then
			entry.x = math.floor(root.Position.X)
			entry.z = math.floor(root.Position.Z)
			entry.speed = math.floor(Vector3.new(root.AssemblyLinearVelocity.X, 0, root.AssemblyLinearVelocity.Z).Magnitude)
		end
		table.insert(out, entry)
	end
	return out
end

local function checkIn()
	local body = {
		version = VERSION,
		placeId = game.PlaceId,
		universeId = game.GameId,
		jobId = game.JobId,
		maxPlayers = Players.MaxPlayers,
		uptime = os.time() - startedAt,
		locked = Core.Locked,
		players = playerList(),
		logs = Core.LogBuffer,
		events = Core.EventBuffer,
		results = results,
	}
	local ok, response = pcall(function()
		return HttpService:RequestAsync({
			Url = Core.Settings.ApiUrl .. "/heartbeat",
			Method = "POST",
			Headers = { ["Content-Type"] = "application/json", ["x-hub-key"] = Core.Settings.GameKey },
			Body = HttpService:JSONEncode(body),
		})
	end)
	if not ok or not response.Success then
		failures += 1
		if failures == 1 or failures % 20 == 0 then
			warn("[Admin Hub] Couldn't reach the web panel:", ok and response.StatusCode or response)
		end
		return
	end
	failures = 0
	-- sent, so clear what we delivered
	Core.LogBuffer = {}
	Core.EventBuffer = {}
	results = {}

	local decodedOk, decoded = pcall(HttpService.JSONDecode, HttpService, response.Body)
	if not decodedOk or typeof(decoded) ~= "table" then
		return
	end
	for _, cmd in decoded.commands or {} do
		-- the website already checked the staff member's role, and we check it again here
		local by = cmd.by or {}
		local role = Core.roleOf(by.userId or 0) or by.role
		local done, message = Commands.run(cmd.name, { userId = by.userId or 0, name = by.name or "Web panel", role = role }, nil, cmd.values or {})
		table.insert(results, { id = cmd.id, ok = done, message = message })
	end
end

function Web.start()
	local s = Core.Settings
	if s.GameKey == "" or string.find(s.ApiUrl, "YOUR%-PROJECT") then
		print("[Admin Hub] Running in game only. Add a GameKey in Settings to connect the web panel.")
		return
	end
	if not HttpService.HttpEnabled then
		warn("[Admin Hub] Turn on Allow HTTP Requests in Game Settings > Security to connect the web panel.")
		return
	end
	task.spawn(function()
		while true do
			checkIn()
			task.wait(failures > 3 and math.min(60, EVERY * failures) or EVERY)
		end
	end)
	-- say goodbye when the server closes so the website can remove it straight away
	game:BindToClose(function()
		pcall(function()
			HttpService:RequestAsync({
				Url = s.ApiUrl .. "/goodbye",
				Method = "POST",
				Headers = { ["Content-Type"] = "application/json", ["x-hub-key"] = s.GameKey },
				Body = HttpService:JSONEncode({ jobId = game.JobId }),
			})
		end)
	end)
end

return Web
]=],
	AdminHubClient = [=[
--[[
	Admin Hub by RUSHED: player side
	Shows staff messages, announcements and countdowns, and handles fly when staff turn it on.
	Admin Hub copies this into StarterPlayerScripts for you.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("AdminHub"):WaitForChild("Client")

local ACCENT = Color3.fromRGB(108, 71, 255)
local INK = Color3.fromRGB(22, 24, 39)
local MUTED = Color3.fromRGB(91, 96, 116)
local TONES = { warn = Color3.fromRGB(245, 159, 0), good = Color3.fromRGB(18, 184, 134), info = ACCENT }
local FONT = Enum.Font.BuilderSans
local FONT_BOLD = Enum.Font.BuilderSansBold

-- ---------- screen ----------
local gui = Instance.new("ScreenGui")
gui.Name = "AdminHub"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 50
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = player:WaitForChild("PlayerGui")

local function corner(parent: Instance, r: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, r)
	c.Parent = parent
end

local function label(parent: Instance, text: string, size: number, bold: boolean, color: Color3)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Font = bold and FONT_BOLD or FONT
	t.TextSize = size
	t.TextColor3 = color
	t.Text = text
	t.TextWrapped = true
	t.TextXAlignment = Enum.TextXAlignment.Left
	t.AutomaticSize = Enum.AutomaticSize.Y
	t.Size = UDim2.new(1, 0, 0, 0)
	t.Parent = parent
	return t
end

-- toasts stack in the top right
local stack = Instance.new("Frame")
stack.Name = "Toasts"
stack.BackgroundTransparency = 1
stack.AnchorPoint = Vector2.new(1, 0)
stack.Position = UDim2.new(1, -16, 0, 64)
stack.Size = UDim2.new(0, 320, 1, -80)
stack.Parent = gui
local stackLayout = Instance.new("UIListLayout")
stackLayout.Padding = UDim.new(0, 8)
stackLayout.HorizontalAlignment = Enum.HorizontalAlignment.Right
stackLayout.SortOrder = Enum.SortOrder.LayoutOrder
stackLayout.Parent = stack

local order = 0
local function toast(title: string, body: string, tone: string?)
	order += 1
	local card = Instance.new("Frame")
	card.LayoutOrder = order
	card.BackgroundColor3 = Color3.new(1, 1, 1)
	card.Size = UDim2.new(1, 0, 0, 0)
	card.AutomaticSize = Enum.AutomaticSize.Y
	card.Parent = stack
	corner(card, 14)
	local stroke = Instance.new("UIStroke")
	stroke.Color = INK
	stroke.Transparency = 0.86
	stroke.Thickness = 1.5
	stroke.Parent = card
	local pad = Instance.new("UIPadding")
	pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 12), UDim.new(0, 12)
	pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 18), UDim.new(0, 14)
	pad.Parent = card
	local stripe = Instance.new("Frame")
	stripe.BackgroundColor3 = TONES[tone or "info"] or ACCENT
	stripe.BorderSizePixel = 0
	stripe.Position = UDim2.new(0, -10, 0, 0)
	stripe.Size = UDim2.new(0, 4, 1, 0)
	stripe.Parent = card
	corner(stripe, 2)
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 2)
	list.SortOrder = Enum.SortOrder.LayoutOrder
	list.Parent = card
	label(card, title, 17, true, INK).LayoutOrder = 1
	if body and body ~= "" then
		label(card, body, 15, false, MUTED).LayoutOrder = 2
	end
	task.delay(6, function()
		TweenService:Create(card, TweenInfo.new(0.25), { BackgroundTransparency = 1 }):Play()
		for _, d in card:GetDescendants() do
			if d:IsA("TextLabel") then
				TweenService:Create(d, TweenInfo.new(0.25), { TextTransparency = 1 }):Play()
			elseif d:IsA("UIStroke") then
				TweenService:Create(d, TweenInfo.new(0.25), { Transparency = 1 }):Play()
			end
		end
		task.wait(0.3)
		card:Destroy()
	end)
end

-- announcement banner across the top
local function banner(title: string, body: string)
	local b = Instance.new("Frame")
	b.AnchorPoint = Vector2.new(0.5, 0)
	b.Position = UDim2.new(0.5, 0, 0, -120)
	b.Size = UDim2.new(0.6, 0, 0, 0)
	b.AutomaticSize = Enum.AutomaticSize.Y
	b.BackgroundColor3 = ACCENT
	b.Parent = gui
	corner(b, 16)
	local limit = Instance.new("UISizeConstraint")
	limit.MaxSize = Vector2.new(720, math.huge)
	limit.MinSize = Vector2.new(280, 0)
	limit.Parent = b
	local pad = Instance.new("UIPadding")
	pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 14), UDim.new(0, 14)
	pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 20), UDim.new(0, 20)
	pad.Parent = b
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 2)
	list.SortOrder = Enum.SortOrder.LayoutOrder
	list.Parent = b
	label(b, title, 15, true, Color3.fromRGB(225, 218, 255)).LayoutOrder = 1
	label(b, body, 20, true, Color3.new(1, 1, 1)).LayoutOrder = 2
	TweenService:Create(b, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Position = UDim2.new(0.5, 0, 0, 56) }):Play()
	task.delay(7, function()
		local t = TweenService:Create(b, TweenInfo.new(0.3), { Position = UDim2.new(0.5, 0, 0, -160) })
		t:Play()
		t.Completed:Wait()
		b:Destroy()
	end)
end

-- countdown in the middle of the screen
local countdownLabel: TextLabel? = nil
local function countdown(seconds: number, text: string)
	if countdownLabel then
		countdownLabel:Destroy()
	end
	local t = Instance.new("TextLabel")
	t.AnchorPoint = Vector2.new(0.5, 0.5)
	t.Position = UDim2.new(0.5, 0, 0.32, 0)
	t.Size = UDim2.new(0, 520, 0, 140)
	t.BackgroundTransparency = 1
	t.Font = FONT_BOLD
	t.TextScaled = true
	t.TextColor3 = Color3.new(1, 1, 1)
	t.TextStrokeTransparency = 0.4
	t.Parent = gui
	countdownLabel = t
	task.spawn(function()
		for n = seconds, 1, -1 do
			if countdownLabel ~= t then
				return
			end
			t.Text = (text ~= "" and (text .. "\n") or "") .. tostring(n)
			t.Size = UDim2.new(0, 560, 0, 160)
			TweenService:Create(t, TweenInfo.new(0.25), { Size = UDim2.new(0, 520, 0, 140) }):Play()
			task.wait(1)
		end
		if countdownLabel == t then
			t.Text = "Go!"
			task.wait(1.2)
			t:Destroy()
		end
	end)
end

-- ---------- fly (only when staff turn it on for you) ----------
local flyConn: RBXScriptConnection? = nil
local function setFly(on: boolean)
	if flyConn then
		flyConn:Disconnect()
		flyConn = nil
	end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not humanoid or not root then
		return
	end
	for _, name in { "AdminHubFlyAttachment", "AdminHubFlyVelocity", "AdminHubFlyAlign" } do
		local old = root:FindFirstChild(name)
		if old then
			old:Destroy()
		end
	end
	humanoid.PlatformStand = false
	if not on then
		return
	end
	local att = Instance.new("Attachment")
	att.Name = "AdminHubFlyAttachment"
	att.Parent = root
	local lv = Instance.new("LinearVelocity")
	lv.Name = "AdminHubFlyVelocity"
	lv.Attachment0 = att
	lv.MaxForce = math.huge
	lv.RelativeTo = Enum.ActuatorRelativeTo.World
	lv.VectorVelocity = Vector3.zero
	lv.Parent = root
	local align = Instance.new("AlignOrientation")
	align.Name = "AdminHubFlyAlign"
	align.Mode = Enum.OrientationAlignmentMode.OneAttachment
	align.Attachment0 = att
	align.MaxTorque = math.huge
	align.Responsiveness = 30
	align.Parent = root
	humanoid.PlatformStand = true
	flyConn = RunService.RenderStepped:Connect(function()
		local cam = workspace.CurrentCamera
		local up = 0
		if UserInputService:IsKeyDown(Enum.KeyCode.Space) then
			up += 1
		end
		if UserInputService:IsKeyDown(Enum.KeyCode.LeftControl) or UserInputService:IsKeyDown(Enum.KeyCode.Q) then
			up -= 1
		end
		lv.VectorVelocity = humanoid.MoveDirection * 60 + Vector3.new(0, up * 40, 0)
		local look = Vector3.new(cam.CFrame.LookVector.X, 0, cam.CFrame.LookVector.Z)
		if look.Magnitude > 0.01 then
			align.CFrame = CFrame.lookAt(Vector3.zero, look.Unit)
		end
	end)
end

player.CharacterAdded:Connect(function()
	task.wait(0.5)
	if player:GetAttribute("AdminHubFly") then
		setFly(true)
	end
end)

-- ---------- messages from the server ----------
remote.OnClientEvent:Connect(function(kind, data)
	if kind == "notify" then
		toast(tostring(data.title or ""), tostring(data.body or ""), data.tone)
	elseif kind == "banner" then
		banner(tostring(data.title or "Announcement"), tostring(data.body or ""))
	elseif kind == "countdown" then
		countdown(tonumber(data.seconds) or 10, tostring(data.label or ""))
	elseif kind == "fly" then
		setFly(data == true)
		toast(data and "You can fly" or "Fly is off", data and "Move to fly. Space goes up, Q or Ctrl goes down." or "", "info")
	end
end)
]=],
}
local ORDER = { "Main", "Settings", "Core", "Commands", "AntiExploit", "Web", "AdminHubClient" }
local CLASSES = { Main = "Script", AdminHubClient = "LocalScript" }

-- ---------- colours ----------
local ACCENT = Color3.fromRGB(108, 71, 255)
local function theme()
	local t = settings().Studio.Theme
	return {
		bg = t:GetColor(Enum.StudioStyleGuideColor.MainBackground),
		card = t:GetColor(Enum.StudioStyleGuideColor.InputFieldBackground),
		text = t:GetColor(Enum.StudioStyleGuideColor.MainText),
		muted = t:GetColor(Enum.StudioStyleGuideColor.DimmedText),
		border = t:GetColor(Enum.StudioStyleGuideColor.Border),
	}
end

-- ---------- toolbar + window ----------
local toolbar = plugin:CreateToolbar("Admin Hub by RUSHED")
local button = toolbar:CreateButton("AdminHubSetup", "Set up Admin Hub in this place", "", "Admin Hub")
button.ClickableWhenViewportHidden = true

local widget = plugin:CreateDockWidgetPluginGui("AdminHubSetup", DockWidgetPluginGuiInfo.new(
	Enum.InitialDockState.Right, false, false, 340, 560, 300, 420))
widget.Title = "Admin Hub"
widget.Name = "AdminHubSetup"

button.Click:Connect(function()
	widget.Enabled = not widget.Enabled
end)
widget:GetPropertyChangedSignal("Enabled"):Connect(function()
	button:SetActive(widget.Enabled)
end)

-- ---------- helpers ----------
local function record(name: string, fn: () -> ())
	local ok, id = pcall(function()
		return ChangeHistoryService:TryBeginRecording(name)
	end)
	local success, err = pcall(fn)
	if ok and id then
		ChangeHistoryService:FinishRecording(id, success and Enum.FinishRecordingOperation.Commit or Enum.FinishRecordingOperation.Cancel)
	end
	if not success then
		error(err, 0)
	end
end

local function installed(): Folder?
	local f = ServerScriptService:FindFirstChild("AdminHub")
	return f and f:IsA("Folder") and f or nil
end

local function settingsScript(): ModuleScript?
	local f = installed()
	local s = f and f:FindFirstChild("Settings")
	return s and s:IsA("ModuleScript") and s or nil
end

local function readSetting(pattern: string): string?
	local s = settingsScript()
	return s and string.match(s.Source, pattern)
end

local function writeSetting(pattern: string, replacement: string)
	local s = settingsScript()
	if not s then
		return false
	end
	local new, count = string.gsub(s.Source, pattern, replacement, 1)
	if count == 0 then
		return false
	end
	s.Source = new
	return true
end

local function install()
	for _, name in ORDER do
		if type(SOURCES[name]) ~= "string" then
			error("This copy of the plugin is missing the Admin Hub scripts. Download AdminHubPlugin.rbxmx from the Admin Hub website and put that in your Plugins folder instead.", 0)
		end
	end
	record("Install Admin Hub", function()
		local folder = installed()
		local keepSettings = folder and folder:FindFirstChild("Settings")
		if not folder then
			folder = Instance.new("Folder")
			folder.Name = "AdminHub"
			folder.Parent = ServerScriptService
		end
		for _, name in ORDER do
			if name == "Settings" and keepSettings then
				continue -- updating keeps your settings
			end
			local old = folder:FindFirstChild(name)
			if old then
				old:Destroy()
			end
			local s = Instance.new(CLASSES[name] or "ModuleScript")
			s.Name = name
			s.Source = SOURCES[name]
			s.Parent = folder
		end
		folder:SetAttribute("Version", VERSION)
	end)
end

-- ---------- UI ----------
local root = Instance.new("ScrollingFrame")
root.Size = UDim2.fromScale(1, 1)
root.CanvasSize = UDim2.new()
root.AutomaticCanvasSize = Enum.AutomaticSize.Y
root.ScrollBarThickness = 6
root.BorderSizePixel = 0
root.Parent = widget
local pad = Instance.new("UIPadding")
pad.PaddingTop, pad.PaddingBottom, pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 14), UDim.new(0, 14), UDim.new(0, 14), UDim.new(0, 14)
pad.Parent = root
local layout = Instance.new("UIListLayout")
layout.Padding = UDim.new(0, 10)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = root

local n = 0
local function nextOrder()
	n += 1
	return n
end

local themed = {}
local function text(str: string, size: number, bold: boolean?, muted: boolean?)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.new(1, 0, 0, 0)
	t.AutomaticSize = Enum.AutomaticSize.Y
	t.TextWrapped = true
	t.TextXAlignment = Enum.TextXAlignment.Left
	t.Font = bold and Enum.Font.BuilderSansBold or Enum.Font.BuilderSans
	t.TextSize = size
	t.Text = str
	t.RichText = true
	t.LayoutOrder = nextOrder()
	t.Parent = root
	table.insert(themed, { t, muted and "muted" or "text" })
	return t
end

local function btn(str: string, primary: boolean?)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, 0, 0, 34)
	b.AutoButtonColor = true
	b.Font = Enum.Font.BuilderSansBold
	b.TextSize = 15
	b.Text = str
	b.LayoutOrder = nextOrder()
	b.BackgroundColor3 = primary and ACCENT or Color3.fromRGB(120, 120, 130)
	b.BackgroundTransparency = primary and 0 or 0.75
	b.TextColor3 = Color3.new(1, 1, 1)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 9)
	c.Parent = b
	b.Parent = root
	if not primary then
		table.insert(themed, { b, "text" })
	end
	return b
end

local function input(placeholder: string)
	local box = Instance.new("TextBox")
	box.Size = UDim2.new(1, 0, 0, 32)
	box.ClearTextOnFocus = false
	box.PlaceholderText = placeholder
	box.Text = ""
	box.Font = Enum.Font.Code
	box.TextSize = 14
	box.TextXAlignment = Enum.TextXAlignment.Left
	box.LayoutOrder = nextOrder()
	local p = Instance.new("UIPadding")
	p.PaddingLeft = UDim.new(0, 10)
	p.Parent = box
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 8)
	c.Parent = box
	local s = Instance.new("UIStroke")
	s.Thickness = 1
	s.Parent = box
	box.Parent = root
	table.insert(themed, { box, "input" })
	return box
end

local title = text("<b>Admin Hub</b> <font size=\"13\">by RUSHED</font>", 22, true)
text("Moderate your game from in-game chat and from any browser.", 14, false, true)

local statusLabel = text("", 14)
local installBtn = btn("Install Admin Hub", true)

text("<b>1. Web panel game key</b>", 15)
text("Copy it from " .. WEBSITE .. " after you add your game. Leave it empty to use Admin Hub in game only.", 13, false, true)
local keyBox = input("ah_live_...")
local keySave = btn("Save game key")

text("<b>2. Roles from your group</b>", 15)
text("Optional. Staff roles come from group ranks; change the rank numbers in Settings.", 13, false, true)
local groupBox = input("Group ID, for example 1234567")
local groupSave = btn("Save group")

text("<b>3. Web requests</b>", 15)
text("The web panel needs \"Allow HTTP Requests\". In-game commands work without it.", 13, false, true)
local httpBtn = btn("Allow HTTP requests")

text("<b>More</b>", 15)
local openSettings = btn("Open Settings script")
local showFolder = btn("Show Admin Hub in Explorer")
local message = text("", 13, false, true)

local function applyTheme()
	local c = theme()
	root.BackgroundColor3 = c.bg
	root.ScrollBarImageColor3 = c.border
	for _, item in themed do
		local inst, kind = item[1], item[2]
		if kind == "input" then
			inst.BackgroundColor3 = c.card
			inst.TextColor3 = c.text
			inst.PlaceholderColor3 = c.muted
			inst:FindFirstChildOfClass("UIStroke").Color = c.border
		elseif inst:IsA("TextButton") then
			inst.TextColor3 = c.text
		else
			inst.TextColor3 = kind == "muted" and c.muted or c.text
		end
	end
end
applyTheme()
settings().Studio.ThemeChanged:Connect(applyTheme)

local function say(str: string)
	message.Text = str
end

local function refresh()
	local folder = installed()
	local version = folder and folder:GetAttribute("Version")
	local key = readSetting('GameKey%s*=%s*"([^"]*)"')
	local group = readSetting("GroupId%s*=%s*(%d+)")
	local lines = {}
	table.insert(lines, folder and string.format("✅ Installed (version %s)", tostring(version or "?")) or "⬜ Not installed in this place yet")
	table.insert(lines, (key and key ~= "") and "✅ Game key saved" or "⬜ No game key (in-game only)")
	table.insert(lines, HttpService.HttpEnabled and "✅ HTTP requests allowed" or "⬜ HTTP requests off")
	table.insert(lines, game.GameId ~= 0 and "✅ Place is published" or "⬜ Publish the place to use the web panel")
	statusLabel.Text = table.concat(lines, "\n")
	installBtn.Text = folder and (version == VERSION and "Reinstall Admin Hub" or "Update Admin Hub") or "Install Admin Hub"
	if key and keyBox.Text == "" then
		keyBox.Text = key
	end
	if group and group ~= "0" and groupBox.Text == "" then
		groupBox.Text = group
	end
	for _, b in { keySave, groupSave, openSettings, showFolder } do
		b.Active = folder ~= nil
		b.AutoButtonColor = folder ~= nil
		b.TextTransparency = folder and 0 or 0.5
	end
end

installBtn.MouseButton1Click:Connect(function()
	local wasInstalled = installed() ~= nil
	local ok, err = pcall(install)
	if ok then
		say(wasInstalled and "Updated. Your settings were kept." or "Installed in ServerScriptService > AdminHub. Press Play and type ;cmds in chat.")
	else
		say("Couldn't install: " .. tostring(err) .. "\nIf Studio asked about script injection, allow it and try again.")
	end
	refresh()
end)

keySave.MouseButton1Click:Connect(function()
	if not installed() then
		return say("Install Admin Hub first.")
	end
	local key = string.gsub(keyBox.Text, "%s", "")
	if key ~= "" and not string.match(key, "^[%w_%-]+$") then
		return say("That doesn't look like a game key. Copy it again from the website.")
	end
	local ok = pcall(record, "Admin Hub game key", function()
		writeSetting('GameKey%s*=%s*"[^"]*"', 'GameKey = "' .. key .. '"')
	end)
	say(ok and (key == "" and "Game key removed. Admin Hub will run in game only." or "Game key saved. Publish to connect the web panel.") or "Couldn't save the key.")
	refresh()
end)

groupSave.MouseButton1Click:Connect(function()
	if not installed() then
		return say("Install Admin Hub first.")
	end
	local id = tonumber((string.gsub(groupBox.Text, "%s", ""))) or 0
	if id < 0 or id ~= math.floor(id) then
		return say("Group ID should be a number.")
	end
	local ok = pcall(record, "Admin Hub group", function()
		writeSetting("GroupId%s*=%s*%d+", "GroupId = " .. tostring(id))
	end)
	say(ok and (id == 0 and "Group roles turned off." or "Group saved. Change rank numbers in the Settings script.") or "Couldn't save the group.")
	refresh()
end)

httpBtn.MouseButton1Click:Connect(function()
	local ok = pcall(function()
		HttpService.HttpEnabled = true
	end)
	say(ok and "HTTP requests allowed for this place." or "Turn it on in Home > Game Settings > Security > Allow HTTP Requests.")
	refresh()
end)

openSettings.MouseButton1Click:Connect(function()
	local s = settingsScript()
	if s then
		plugin:OpenScript(s)
	end
end)

showFolder.MouseButton1Click:Connect(function()
	local f = installed()
	if f then
		Selection:Set({ f })
	end
end)

widget:GetPropertyChangedSignal("Enabled"):Connect(refresh)
ServerScriptService.ChildAdded:Connect(refresh)
ServerScriptService.ChildRemoved:Connect(refresh)
HttpService:GetPropertyChangedSignal("HttpEnabled"):Connect(refresh)
refresh()
