--!nonstrict
--[[
	Admin Hub by RUSHED: Studio plugin
	Installs the Admin Hub module into your game and lets you change its settings without code.
	It opens as its own floating window (drag it anywhere, or dock it if you like).
]]

local ChangeHistoryService = game:GetService("ChangeHistoryService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Selection = game:GetService("Selection")
local ServerScriptService = game:GetService("ServerScriptService")
local TweenService = game:GetService("TweenService")

local VERSION = "1.3.3"
local WEBSITE = "fatalquackers.github.io/admin-hub"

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

-- chat: commands, reports and (optionally) sharing with the web panel.
-- Messages arrive two ways, so this works whatever chat system the game uses:
--   1. Player.Chatted (Roblox's default chat path)
--   2. each player's Admin Hub script, which passes on their own messages as they send them
-- The same message arriving both ways is only handled once.
local recent: { [number]: { text: string, at: number } } = {}
local function handleChat(player: Player, message: string)
	local last = recent[player.UserId]
	local now = os.clock()
	if last and last.text == message and now - last.at < 3 then
		return
	end
	recent[player.UserId] = { text = message, at = now }

	if not tryReport(player, message) then
		Commands.fromChat(player, message)
	end
	local isCommand = string.sub(message, 1, #Core.Settings.Prefix) == Core.Settings.Prefix
	if Core.Settings.ShareChatWithWeb and not isCommand then
		-- only filtered text ever leaves Roblox
		local filtered = Core.filter(message, player.UserId)
		if filtered then
			Core.event("chat", { userId = player.UserId, name = player.Name, text = filtered })
		end
	end
end

local function hook(player: Player)
	player.Chatted:Connect(function(message)
		handleChat(player, message)
	end)
end
for _, p in Players:GetPlayers() do
	hook(p)
end
Players.PlayerAdded:Connect(hook)

local sent: { [number]: { number } } = {}
Core.Remote.OnServerEvent:Connect(function(player, kind, text)
	if kind ~= "chat" or typeof(text) ~= "string" or #text == 0 or #text > 300 then
		return
	end
	-- at most 8 messages in 10 seconds from one player
	local now, keep = os.clock(), {}
	for _, t in sent[player.UserId] or {} do
		if now - t < 10 then table.insert(keep, t) end
	end
	if #keep >= 8 then return end
	table.insert(keep, now)
	sent[player.UserId] = keep
	handleChat(player, text)
end)

Players.PlayerRemoving:Connect(function(player)
	recent[player.UserId] = nil
	sent[player.UserId] = nil
end)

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
-- only take over chat delivery once slow mode is actually used, so other admin systems keep theirs
local hooked = false
function Core.ensureSlowmodeHook()
	if hooked then return end
	hooked = true
	local channels = TextChatService:FindFirstChild("TextChannels")
	if channels then
		for _, c in channels:GetChildren() do
			applySlowmode(c)
		end
		channels.ChildAdded:Connect(applySlowmode)
	end
end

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

-- Users pairs user IDs with roles, like [12345678] = "Admin".
-- A plain list of IDs, like { 12345678, 87654321 }, means those people are co-owners (Owner).
do
	local list = Settings.Users or {}
	local ids = {}
	for i = 1, #list do
		if typeof(list[i]) == "number" then table.insert(ids, list[i]) end
	end
	for i = #list, 1, -1 do list[i] = nil end
	for _, id in ids do list[id] = list[id] or "Owner" end
	Settings.Users = list
end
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

-- the game's owner (for a group game, the group's owner), worked out once
local ownerIdCache: number? = nil
function Core.ownerId(): number?
	if ownerIdCache then return ownerIdCache end
	if game.CreatorType == Enum.CreatorType.User then
		ownerIdCache = game.CreatorId
	else
		local ok, info = pcall(GroupService.GetGroupInfoAsync, GroupService, game.CreatorId)
		if ok and info and info.Owner then ownerIdCache = info.Owner.Id end
	end
	return ownerIdCache
end

-- staff added on the Admin Hub website (sent down with each check-in)
Core.WebStaff = {} :: { [number]: string }

function Core.setWebStaff(list: { any })
	local fresh = {}
	for _, s in list do
		if typeof(s) == "table" and typeof(s.userId) == "number" and Core.power(s.role) > 0 and s.role ~= "Owner" then -- website staff can't be Owner
			fresh[s.userId] = s.role
		end
	end
	for id in Core.WebStaff do
		if fresh[id] ~= Core.WebStaff[id] then rankCache[id] = nil end
	end
	for id in fresh do
		if fresh[id] ~= Core.WebStaff[id] then rankCache[id] = nil end
	end
	Core.WebStaff = fresh
end

function Core.roleOf(userId: number): string?
	if rankCache[userId] == nil then
		local r = computeRole(userId)
		local web = Core.WebStaff[userId]
		if web and Core.power(web) > Core.power(r) then
			r = web
		end
		rankCache[userId] = (r or false) :: any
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
local function filterAs(text: string, userId: number): (string?, string?)
	local ok, result = pcall(function()
		local filtered = TextService:FilterStringAsync(text, userId, Enum.TextFilterContext.PublicChat)
		return filtered:GetNonChatStringForBroadcastAsync()
	end)
	if ok then
		return result, nil
	end
	return nil, tostring(result)
end

-- Roblox only filters text for someone who is in this server. Text from the website
-- is filtered as the staff member who sent it when they're here, otherwise as another
-- staff member who is in this server. With no staff here it isn't shown.
function Core.filterUserFor(fromUserId: number): number?
	if Players:GetPlayerByUserId(fromUserId) then
		return fromUserId
	end
	for _, p in Players:GetPlayers() do
		if Core.isStaff(p.UserId) then
			return p.UserId
		end
	end
	return nil
end

Core.FILTER_HELP = "Roblox only filters text for someone in that server. Join that server, or wait until a staff member is in it."

function Core.filter(text: string, fromUserId: number): string?
	local uid = Core.filterUserFor(fromUserId)
	if not uid then
		warn("[Admin Hub] Text not shown: no staff in this server for Roblox's filter")
		return nil
	end
	local result, err = filterAs(text, uid)
	if not result then
		warn("[Admin Hub] Text filter failed, message not shown:", err)
	end
	return result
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
local Announce = require(script.Parent.Announce)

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
			return false, Core.FILTER_HELP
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

add({ name = "announce", aliases = { "m" }, rank = "Moderator", params = { "text" }, help = "Announcement for everyone",
	run = function(ctx)
		if ctx.text == "" then
			return false, "Write a message"
		end
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, Core.FILTER_HELP
		end
		local used = Announce.send(ctx.asServer and "Server" or ctx.by.name, filtered, ctx.by.userId)
		local names = { exe = "Exe 6", global = "Global Message", custom = "custom", remote = "own" }
		return true, names[used] and ("Announced with your game's " .. names[used] .. " announcements") or "Announced"
	end })

add({ name = "say", rank = "Trial Moderator", params = { "text" }, help = "Send a message into the server's chat",
	run = function(ctx)
		if ctx.text == "" then
			return false, "Write a message"
		end
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, Core.FILTER_HELP
		end
		Core.sendAll("chat", { name = ctx.by.name, text = filtered })
		Core.event("chat", { userId = ctx.by.userId, name = ctx.by.name, text = filtered, staff = true })
		return true, "Sent to chat"
	end })

add({ name = "notify", aliases = { "pm" }, rank = "Trial Moderator", params = { "players", "text" }, help = "Private message",
	run = function(ctx)
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, Core.FILTER_HELP
		end
		for _, p in ctx.targets do
			Core.send(p, "notify", { title = "Message from " .. ctx.by.name, body = filtered })
		end
		return true, "Messaged " .. names(ctx.targets)
	end })

add({ name = "slowmode", rank = "Moderator", params = { "number" }, help = "Seconds between chat messages (0 = off)",
	run = function(ctx)
		Core.Slowmode = math.clamp(ctx.number or 0, 0, 60)
		if Core.Slowmode > 0 and Core.ensureSlowmodeHook then
			Core.ensureSlowmodeHook()
		end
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

add({ name = "cmds", aliases = { "commands", "help" }, rank = "Trial Moderator", params = { "text" }, help = "List your commands. Add a word to search, like cmds weather",
	run = function(ctx)
		local q = string.lower(ctx.text or "")
		local function hit(...)
			if q == "" then return true end
			local hay = string.lower(table.concat({ ... }, " "))
			for word in string.gmatch(q, "%S+") do
				if not string.find(hay, word, 1, true) then return false end
			end
			return true
		end
		local seen, out = {}, {}
		for _, def in list do
			if not seen[def] and Core.power(ctx.by.role) >= Core.power(def.rank) and (q == "" or def.name ~= "cmds") and hit(def.name, def.help or "") then
				seen[def] = true
				table.insert(out, Core.Settings.Prefix .. def.name)
			end
		end
		table.sort(out)
		-- the game's own admin commands synced to the website
		local game_ = {}
		local okB, Bridge = pcall(require, script.Parent.Bridge)
		if okB then
			for _, c in Bridge.describe() do
				if Core.power(ctx.by.role) >= Core.power(c.rank) and hit(c.label, c.name, c.help or "", c.system or "") then
					table.insert(game_, c.label)
				end
			end
		end
		local body = #out > 0 and table.concat(out, "  ") or "None match."
		if #game_ > 0 then
			body ..= "\n\nOn the website (Commands page): " .. table.concat(game_, ", ")
		end
		if ctx.byPlayer then
			Core.send(ctx.byPlayer, "notify", { title = q == "" and "Your commands" or "Matching commands", body = body })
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

-- parts that push or carry a character. Exploiters add these on their own screen, which
-- the server never sees, so one the server can see means the game is moving the player.
local MOVERS = {
	LinearVelocity = true, BodyVelocity = true, BodyPosition = true, AlignPosition = true, VectorForce = true,
	LineForce = true, BodyThrust = true, BodyForce = true, RocketPropulsion = true,
}
local LAUNCH_MAX = 15 -- seconds a game launch can last before checks start again anyway

local function launched(s)
	s.launchedAt = os.clock()
	s.last = nil
	s.air = 0
	s.strikes = 0
end

local function watchCharacter(player: Player, character: Model)
	local s = state[player]
	if not s then
		return
	end
	s.grace = os.clock() + GRACE_AFTER_SPAWN
	s.last = nil
	s.air = 0
	s.strikes = 0
	s.launchedAt = nil
	-- a server script moving or flinging the player (teleports, throws, knockback) changes
	-- these properties here; a player's own movement doesn't fire these signals on the server
	local root = character:WaitForChild("HumanoidRootPart", 10)
	if not root or character ~= player.Character then
		return
	end
	root:GetPropertyChangedSignal("CFrame"):Connect(function() launched(s) end)
	root:GetPropertyChangedSignal("AssemblyLinearVelocity"):Connect(function() launched(s) end)
	character.DescendantAdded:Connect(function(d)
		if MOVERS[d.ClassName] then
			launched(s)
		end
	end)
end

local function track(player: Player)
	state[player] = { grace = os.clock() + GRACE_AFTER_SPAWN, air = 0, strikes = 0 }
	player.CharacterAdded:Connect(function(c)
		watchCharacter(player, c)
	end)
	if player.Character then
		task.spawn(watchCharacter, player, player.Character)
	end
end

-- is the game itself moving this character right now?
local function gameIsMoving(player: Player, s, character: Model, humanoid: Humanoid, root: BasePart): boolean
	if player:GetAttribute("AdminHubSkip") then -- set this from your own scripts during special moves
		return true
	end
	-- the server simulates this character (cutscenes, rides, server-side throws)
	local okOwner, owner = pcall(root.GetNetworkOwner, root)
	if okOwner and owner ~= player then
		return true
	end
	local st = humanoid:GetState()
	if st == Enum.HumanoidStateType.Ragdoll or st == Enum.HumanoidStateType.FallingDown then
		return true
	end
	-- a mover the server can see, or welded to something outside the character (a vehicle, a trident...)
	for _, d in character:GetDescendants() do
		if MOVERS[d.ClassName] and (not d:IsA("Constraint") or d.Enabled) then
			return true
		end
	end
	for _, j in root:GetJoints() do
		local a, b = j.Part0 or j.Attachment0, j.Part1 or j.Attachment1
		for _, x in { a, b } do
			if x and not x:IsDescendantOf(character) then
				return true
			end
		end
	end
	-- a launch stays excused until they land (or LAUNCH_MAX runs out)
	if s.launchedAt then
		local t = os.clock() - s.launchedAt
		if t < 0.6 or (t < LAUNCH_MAX and humanoid.FloorMaterial == Enum.Material.Air) then
			return true
		end
		s.launchedAt = nil
	end
	return false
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
		or player:GetAttribute("AdminHubFly") or Core.isStaff(player.UserId) or gameIsMoving(player, s, character, humanoid, root) then
		s.last = root.Position
		s.air = 0
		s.strikes = 0
		return
	end
	local checks = cfg.Checks or {} -- Settings.AntiExploit.Checks = { Speed = false } turns one check off

	local pos = root.Position
	if s.last then
		local flat = Vector3.new(pos.X - s.last.X, 0, pos.Z - s.last.Z).Magnitude
		-- teleport: a big jump in one check
		if flat > cfg.MaxTeleport then
			if checks.Teleport ~= false then
				flag(player, "Teleport", string.format("Moved %d studs in %.1fs", flat, dt), string.format("limit %d", cfg.MaxTeleport), 97)
			end
		elseif checks.Speed ~= false then
			-- speed: allow for the game's own WalkSpeed plus some lag; it has to keep
			-- happening (3 checks in a row) so lag spikes and quick boosts aren't flagged
			local speed = flat / dt
			local limit = math.max(cfg.MaxSpeed, humanoid.WalkSpeed * 1.6)
			if speed > limit then
				s.strikes += 1
				if s.strikes >= 3 then
					local conf = math.clamp(math.floor(70 + (speed / limit - 1) * 40), 70, 99)
					flag(player, "Speed", string.format("%d studs/s", speed), string.format("limit %d", limit), conf)
					s.strikes = 0
				end
			else
				s.strikes = 0
			end
		end
	end
	s.last = pos

	-- fly: in the air for a long time without falling
	raycastParams.FilterDescendantsInstances = { character }
	local ground = workspace:Raycast(pos, Vector3.new(0, -12, 0), raycastParams)
	local falling = root.AssemblyLinearVelocity.Y < -8
	if checks.Fly ~= false and not ground and not falling and humanoid:GetState() ~= Enum.HumanoidStateType.Swimming then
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
local RunService = game:GetService("RunService")

local Core = require(script.Parent.Core)
local Commands = require(script.Parent.Commands)
local Announce = require(script.Parent.Announce)
local Bridge = require(script.Parent.Bridge)

local Web = {}

local VERSION = "1.3.3"
-- Studio test servers have no JobId, so give them a made-up one for this session
local JOB_ID = if game.JobId ~= "" then game.JobId else "studio-" .. HttpService:GenerateGUID(false)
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

local function staffConfig()
	local users = {}
	for id, role in Core.Settings.Users or {} do
		if typeof(id) == "number" and typeof(role) == "string" then
			table.insert(users, { userId = id, role = role })
		end
	end
	return {
		ownerId = Core.ownerId(),
		groupId = tonumber(Core.Settings.GroupId) or 0,
		groupRanks = Core.Settings.GroupRanks or {},
		users = users,
	}
end

local function checkIn()
	local body = {
		version = VERSION,
		placeId = game.PlaceId,
		universeId = game.GameId,
		jobId = JOB_ID,
		studio = RunService:IsStudio(),
		-- so the website can explain empty pages (for example chat sharing turned off)
		info = { chat = Core.Settings.ShareChatWithWeb == true, prefix = Core.Settings.Prefix, announce = Announce.mode() },
		-- staff set up in the plugin, so the website can list them and let them sign in
		staffConfig = staffConfig(),
		-- commands from your game's own admin system (see the Bridge script)
		bridge = Bridge.describe(),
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
			local why = if ok then (response.StatusCode .. " " .. string.sub(response.Body or "", 1, 120)) else tostring(response)
			warn("[Admin Hub] Couldn't reach the web panel:", why)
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
	if typeof(decoded.staff) == "table" then
		Core.setWebStaff(decoded.staff)
	end
	for _, cmd in decoded.commands or {} do
		-- the website already checked the staff member's role, and we check it again here
		local by = cmd.by or {}
		local role = Core.roleOf(by.userId or 0) or by.role
		local byInfo = { userId = by.userId or 0, name = by.name or "Web panel", role = role }
		local done, message
		if cmd.name == "bridge" then
			local v = cmd.values or {}
			done, message = Bridge.run(byInfo, v.cmd, v.args)
		else
			done, message = Commands.run(cmd.name, byInfo, nil, cmd.values or {})
		end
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
				Body = HttpService:JSONEncode({ jobId = JOB_ID }),
			})
		end)
	end)
end

return Web
]=],
	Announce = [=[
--[[
	Admin Hub by RUSHED: announcements
	Shows announcements with the announcement UI your game already has, when it has one.
	Settings.Announcements picks which:
	  "auto"      use the first one found below (default)
	  "custom"    a ModuleScript called AdminHubAnnounce in ServerScriptService that returns
	              function(title: string, message: string, seconds: number, byUserId: number)
	  "exe"       Exe 6's announcement screen
	  "global"    the "Global Message" kit (a GlobalMessageAccess script with a MessageModule)
	  "remote"    your game's own announcement RemoteEvent, fired to every player.
	              Set AnnounceRemote to its path (for example "ReplicatedStorage.AdminSystem.Remotes.BroadcastAnnounce")
	              and AnnounceArgs to what it expects, in order, from: name, text, userId, title, seconds.
	              Common ones (like a RemoteEvent called BroadcastAnnounce) are found automatically.
	  "adminhub"  Admin Hub's own banner
	Text is always run through Roblox's filter before it gets here.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

local Core = require(script.Parent.Core)

local Announce = {}

local function customHook(): ((string, string, number, number) -> ())?
	local m = ServerScriptService:FindFirstChild("AdminHubAnnounce", true)
	if m and m:IsA("ModuleScript") then
		local ok, fn = pcall(require, m)
		if ok and type(fn) == "function" then
			return fn
		end
	end
	return nil
end

local function exeRemote(): RemoteEvent? -- Exe 6 is installed
	local storage = ReplicatedStorage:FindFirstChild("EXE6_STORAGE")
	local events = storage and storage:FindFirstChild("events")
	local activities = events and events:FindFirstChild("Activities")
	local r = activities and activities:FindFirstChild("Announcement")
	return if r and r:IsA("RemoteEvent") then r else nil
end

local function globalMessage(): any
	local access = ServerScriptService:FindFirstChild("GlobalMessageAccess", true)
	local m = access and access:FindFirstChild("MessageModule")
	if m and m:IsA("ModuleScript") then
		local ok, mod = pcall(require, m)
		if ok and type(mod) == "table" and type(mod.SendRawMessageToAll) == "function" then
			return mod
		end
	end
	return nil
end

-- remotes some games already use for announcements, and the order of what they expect
local KNOWN_REMOTES = {
	BroadcastAnnounce = { "name", "text", "userId" },
}

local function findPath(path: string): Instance?
	local node: Instance? = game
	for part in string.gmatch(path, "[^%.]+") do
		if not node then return nil end
		node = if node == game then game:FindFirstChildOfClass(part) or game:FindFirstChild(part) else node:FindFirstChild(part)
	end
	return node
end

local function gameRemote(): (RemoteEvent?, { string }?)
	local path = Core.Settings.AnnounceRemote
	if type(path) == "string" and path ~= "" then
		local r = findPath(path)
		if r and r:IsA("RemoteEvent") then
			local args = {}
			for a in string.gmatch(tostring(Core.Settings.AnnounceArgs or "name,text,userId"), "[^,%s]+") do table.insert(args, a) end
			return r, args
		end
		return nil, nil
	end
	for name, args in KNOWN_REMOTES do
		local r = ReplicatedStorage:FindFirstChild(name, true)
		if r and r:IsA("RemoteEvent") and not r:IsDescendantOf(ReplicatedStorage:FindFirstChild("AdminHub") or Instance.new("Folder")) then
			return r, args
		end
	end
	return nil, nil
end

-- which systems this game has, for the plugin and the web panel
function Announce.available(): { string }
	local out = {}
	if customHook() then table.insert(out, "custom") end
	if exeRemote() then table.insert(out, "exe") end
	if globalMessage() then table.insert(out, "global") end
	if gameRemote() then table.insert(out, "remote") end
	table.insert(out, "adminhub")
	return out
end

function Announce.mode(): string
	local wanted = string.lower(tostring(Core.Settings.Announcements or "auto"))
	local have = Announce.available()
	if wanted ~= "auto" and table.find(have, wanted) then
		return wanted
	end
	return have[1]
end

local function escapeRich(s: string): string
	return (s:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end

-- title: who it's from (or "Server"); message: already filtered; byUserId: staff member's user ID (0 if none)
function Announce.send(title: string, message: string, byUserId: number?, seconds: number?)
	local secs = seconds or math.clamp(#message / 3, 6, 20)
	local host = byUserId and byUserId > 0 and byUserId or (game.CreatorType == Enum.CreatorType.User and game.CreatorId or 1)
	local mode = Announce.mode()
	local ok, err = pcall(function()
		if mode == "custom" then
			(customHook() :: any)(title, message, secs, host)
		elseif mode == "exe" then
			-- each player's Admin Hub script opens it in Exe 6, checking first that Exe will accept it
			Core.sendAll("exe-announce", { Icon = "", Header = title, Description = message, Duration = secs, Host = host, Timestamp = os.time() })
		elseif mode == "remote" then
			local r, args = gameRemote()
			local values = { name = title, text = message, userId = host, title = title, seconds = secs }
			local list = {}
			for i, a in args :: { string } do list[i] = values[a] end
			;(r :: RemoteEvent):FireAllClients(table.unpack(list, 1, #(args :: { string })))
		elseif mode == "global" then
			globalMessage().SendRawMessageToAll(string.format("<b>%s</b>: %s", escapeRich(title), escapeRich(message)), secs)
		else
			Core.sendAll("banner", { title = title, body = message })
		end
	end)
	if not ok then
		warn("[Admin Hub] Your game's announcement UI failed, using Admin Hub's banner instead:", err)
		Core.sendAll("banner", { title = title, body = message })
		return "adminhub"
	end
	return mode
end

return Announce
]=],
	Bridge = [=[
--[[
	Admin Hub by RUSHED: bridge to your game's own admin system
	Lets the admin panel your game already has show its commands on the Admin Hub website,
	and send what its staff do to Admin Hub's activity log. Use it from any server script:

		local Bridge = require(game.ServerScriptService.AdminHub.Bridge)

		Bridge.addCommand({
			name = "GiveCoins",              -- unique, letters and numbers
			label = "Give coins",            -- shown on the website
			system = "My Admin",             -- your admin system's name (groups the commands)
			help = "Adds coins to players",
			rank = "Admin",                  -- Admin Hub role needed: Trial Moderator, Moderator, Admin, Head Admin, Owner
			params = {
				{ key = "players", kind = "players" },                      -- players in the server
				{ key = "amount", kind = "number", label = "Coins", min = 1, max = 1000000, default = 100 },
				{ key = "reason", kind = "text", label = "Reason" },        -- run through Roblox's filter (required = true to insist on it)
				-- text your own admin filters itself: filter = "game", then filter as by.filterUserId
				-- (Roblox only filters for someone in the server, so that's staff here if the sender isn't)
				{ key = "loud", kind = "bool", label = "Tell everyone" },
				{ key = "kind", kind = "choice", label = "Type", options = { "Gold", "Gems" } },
			},
			-- by = { userId, name, role } of the staff member on the website; args = checked values.
			-- Return true/false and a short message.
			run = function(by, args) return true, "Done" end,
		})

		Bridge.log(staffNameOrPlayer, "Gave coins", "PlayerName", "500")  -- shows in Admin Hub's activity
]]

local Players = game:GetService("Players")

local Core = require(script.Parent.Core)

local Bridge = {}

local defs: { [string]: any } = {}
local order: { string } = {}
local KINDS = { players = true, text = true, number = true, bool = true, choice = true }

function Bridge.addCommand(def)
	assert(type(def) == "table", "Bridge.addCommand needs a table")
	assert(type(def.name) == "string" and string.match(def.name, "^[%w_]+$"), "Bridge command needs a name made of letters, numbers or _")
	assert(type(def.run) == "function", "Bridge command " .. def.name .. " needs a run function")
	local params = {}
	for _, p in def.params or {} do
		if type(p) == "table" and type(p.key) == "string" and KINDS[p.kind] then
			table.insert(params, p)
		end
	end
	def.params = params
	def.rank = Core.power(def.rank) > 0 and def.rank or "Admin"
	if not defs[def.name] then
		table.insert(order, def.name)
	end
	defs[def.name] = def
	script:SetAttribute("Commands", #order) -- shown in Studio so you can see how many game commands synced
end

function Bridge.has(name: string): boolean
	return defs[name] ~= nil
end

function Bridge.log(staff: any, action: string, target: string?, detail: string?)
	local name = if typeof(staff) == "Instance" and staff:IsA("Player") then staff.Name else tostring(staff or "Staff")
	Core.log(name, tostring(action), target and tostring(target) or "", detail and tostring(detail) or "")
end

-- what the website needs to draw the commands (no functions)
function Bridge.describe()
	local out = {}
	for _, name in order do
		local d = defs[name]
		local params = {}
		for _, p in d.params do
			table.insert(params, {
				key = p.key, kind = p.kind, label = p.label or (p.kind == "players" and "Players" or p.key), min = p.min, max = p.max,
				default = p.default, options = p.options, placeholder = p.placeholder,
			})
		end
		table.insert(out, {
			name = name, label = d.label or name, system = d.system or "Your game", help = d.help or "",
			rank = d.rank, params = params,
		})
	end
	return out
end

-- run one from the website: role checked again here, every value checked against its param
function Bridge.run(by, name: string, args)
	local d = type(name) == "string" and defs[name]
	if not d then
		return false, "Your game doesn't have that command any more"
	end
	if Core.power(by.role) < Core.power(d.rank) then
		return false, string.format("%s needs %s or higher", d.label or name, d.rank)
	end
	args = type(args) == "table" and args or {}
	local clean, names = {}, {}
	for _, p in d.params do
		local v = args[p.key]
		if p.kind == "players" then
			local ids = {}
			for _, id in (type(v) == "table" and v or {}) do
				local plr = Players:GetPlayerByUserId(tonumber(id) or 0)
				if plr then
					table.insert(ids, plr.UserId)
					table.insert(names, plr.Name)
				end
			end
			if #ids == 0 then
				return false, "None of those players are in this server"
			end
			clean[p.key] = ids
		elseif p.kind == "number" then
			local n = tonumber(v) or p.default or 0
			if p.min then n = math.max(n, p.min) end
			if p.max then n = math.min(n, p.max) end
			clean[p.key] = n
		elseif p.kind == "bool" then
			clean[p.key] = v == true
		elseif p.kind == "choice" then
			clean[p.key] = (type(p.options) == "table" and table.find(p.options, v)) and v or nil
			if clean[p.key] == nil then
				return false, "Pick one of the options for " .. (p.label or p.key)
			end
		else -- text: always through Roblox's filter
			local s = type(v) == "string" and string.sub(v, 1, 200) or ""
			if s == "" and p.required then
				return false, "Fill in " .. (p.label or p.key)
			end
			if s ~= "" and p.filter ~= false and p.filter ~= "game" then
				local f = Core.filter(s, by.userId)
				if not f and p.required then
					return false, Core.FILTER_HELP
				end
				s = f or "" -- optional text (like a reason) is left out if it can't be filtered
			end
			clean[p.key] = s
		end
	end
	-- text the game's own admin filters itself: Roblox needs someone in this server to filter as
	for _, p in d.params do
		if p.kind == "text" and p.filter == "game" and clean[p.key] ~= "" then
			local uid = Core.filterUserFor(by.userId)
			if not uid then
				return false, Core.FILTER_HELP
			end
			by = table.clone(by)
			by.filterUserId = uid
			break
		end
	end
	local ok, done, message = pcall(d.run, by, clean)
	if not ok then
		warn("[Admin Hub] " .. name .. " from your game's admin failed:", done)
		return false, "Your game's admin system hit an error running " .. (d.label or name)
	end
	if done then
		Core.log(by.name, d.label or name, table.concat(names, ", "), "from the website")
	end
	return done == true, tostring(message or (done and "Done" or "Didn't work"))
end

return Bridge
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
gui.DisplayOrder = 2000000000 -- above the game's own UI so staff messages are always seen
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

-- ---------- your own chat messages ----------
-- Passed to the server so staff commands and chat sharing work with any chat setup.
-- The server checks who you are and your role itself.
local TextChatService = game:GetService("TextChatService")
pcall(function()
	TextChatService.SendingMessage:Connect(function(message: TextChatMessage)
		if message.Text and message.Text ~= "" then
			remote:FireServer("chat", message.Text)
		end
	end)
end)

-- ---------- messages from the server ----------
remote.OnClientEvent:Connect(function(kind, data)
	if kind == "notify" then
		toast(tostring(data.title or ""), tostring(data.body or ""), data.tone)
	elseif kind == "banner" then
		banner(tostring(data.title or "Announcement"), tostring(data.body or ""))
	elseif kind == "countdown" then
		countdown(tonumber(data.seconds) or 10, tostring(data.label or ""))
	elseif kind == "exe-announce" then
		-- show it in Exe 6's announcement window; Exe needs the host to be one of its staff
		local shown = pcall(function()
			local storage = ReplicatedStorage:FindFirstChild("EXE6_STORAGE")
			local auth = storage.events.auth.Auth:InvokeServer("IsAuthorized", data.Host)
			assert(auth, "not Exe staff")
			require(storage.modules.Alerts).PromptAnnounce(data)
		end)
		if not shown then
			banner(tostring(data.Header or "Announcement"), tostring(data.Description or ""))
		end
	elseif kind == "chat" then
		-- a staff message from the website, shown in the chat window (text is already filtered by the server)
		local tcs = game:GetService("TextChatService")
		local channels = tcs:FindFirstChild("TextChannels")
		local general = channels and channels:FindFirstChild("RBXGeneral")
		local who = tostring(data.name or "Staff"):gsub("[<>&]", "")
		local text = tostring(data.text or ""):gsub("[<>&]", "")
		if general and general:IsA("TextChannel") then
			general:DisplaySystemMessage(string.format('<font color="#8B6CFF"><b>[Staff] %s:</b></font> %s', who, text))
		else
			toast("[Staff] " .. who, text, "info")
		end
	elseif kind == "fly" then
		setFly(data == true)
		toast(data and "You can fly" or "Fly is off", data and "Move to fly. Space goes up, Q or Ctrl goes down." or "", "info")
	end
end)
]=],
}
-- ready-made connections for admin systems, filled in by the build step
local EXTRAS = {
	fatalAdmin = [=[
---------------------------------------------------------------- Admin Hub sync
-- Added at the end of fatalAdmin so Admin Hub (ServerScriptService.AdminHub) can:
--   * show these actions on the Admin Hub website and run them through the code above
--   * add what staff do in this panel to Admin Hub's activity log
-- Website roles: fatalAdmin rank 1 = Moderator (self-only actions on other players need Admin),
-- rank 2 = Admin, rank 3 = Head Admin. Remove this block to stop syncing.
task.spawn(function()
	local folder = game:GetService("ServerScriptService"):WaitForChild("AdminHub", 30)
	local mod = folder and folder:WaitForChild("Bridge", 10)
	if not mod then return end
	local ok, Bridge = pcall(require, mod)
	if not ok then warn("[fatalAdmin] Admin Hub bridge didn't load:", Bridge) return end

	local READ_ONLY = {
		Hello = true, Players = true, AdminList = true, BarList = true, TridentCatalog = true, TridentList = true,
		CodeList = true, ArenaList = true, BossList = true, ReleaseList = true, Inspect = true, ServerInfo = true,
	}

	-- 1. what staff do in the panel shows up in Admin Hub's activity
	local function describe(t)
		if type(t) == "table" then
			local names = {}
			for _, id in t do
				local p = Players:GetPlayerByUserId(tonumber(id) or 0)
				table.insert(names, p and p.Name or tostring(id))
			end
			return table.concat(names, ", ")
		end
		return if t == nil then "" else tostring(t):sub(1, 60)
	end
	for name, fn in A do
		if not READ_ONLY[name] and type(fn) == "function" then
			A[name] = function(c, ...)
				local res = fn(c, ...)
				if type(res) == "table" and res.Ok and typeof(c) == "Instance" then -- website runs are logged by Admin Hub itself
					Bridge.log(c, name, describe((...)), "fatalAdmin panel")
				end
				return res
			end
		end
	end

	-- 2. the website runs actions as the staff member, through the same functions
	local function caller(by)
		-- UserId is who Roblox's text filter runs as: the sender, or staff in this server when the sender isn't here
		return { Name = by.name, DisplayName = by.name, UserId = by.filterUserId or by.userId, FromAdminHub = true }
	end
	local function keys(t)
		local out = {}
		if type(t) == "table" then for k in t do table.insert(out, tostring(k)) end end
		table.sort(out)
		return out
	end
	local ROLE = { [1] = "Moderator", [2] = "Admin", [3] = "Head Admin" }
	local function roleFor(action)
		local r = MIN_RANK[action] or 2
		if SELF_ONLY[action] then r = math.max(r, 2) end
		return ROLE[r] or "Head Admin"
	end
	local function result(res)
		if type(res) ~= "table" then return true, "Done" end
		return res.Ok == true, res.Message or res.Reason or (res.Ok and ("Done" .. (res.Count and (" (" .. res.Count .. ")") or "")) or "Didn't work")
	end
	-- live lists from the game's own config, so new weathers, zones and bosses show up by themselves
	local function configKeys(name)
		local cfg = ReplicatedStorage:FindFirstChild("Config")
		local m = cfg and cfg:FindFirstChild(name)
		local okM, t = pcall(function() return m and require(m) end)
		return keys(okM and type(t) == "table" and t.ByKey or nil)
	end
	local function choiceOr(key, label, options, placeholder)
		if #options > 0 then return { key = key, kind = "choice", label = label, options = options } end
		return { key = key, kind = "text", label = label, placeholder = placeholder, filter = false }
	end
	local bossNames = {}
	for _, m in (game:GetService("ServerStorage"):FindFirstChild("BossModels") or Instance.new("Folder")):GetChildren() do table.insert(bossNames, m.Name) end
	table.sort(bossNames)
	local WEATHER = choiceOr("key", "Weather", configKeys("WeatherConfig"), "Storm")
	local ZONE = choiceOr("key", "Event zone", configKeys("EventZoneConfig"), "LavaRift")
	local BOSS = choiceOr("name", "Boss", bossNames, "Demon")

	local P = { key = "players", kind = "players", label = "Players" }
	local ALL = { key = "everywhere", kind = "bool", label = "All servers" }
	local function add(action, label, help, params, call)
		if type(A[action]) ~= "function" then return end
		Bridge.addCommand({
			name = "fa_" .. action, label = label, system = "fatalAdmin", help = help, rank = roleFor(action), params = params,
			run = function(by, a) return result(call(caller(by), a)) end,
		})
	end

	-- players
	add("Kick", "Kick", "Kick players from the server", { P, { key = "reason", kind = "text", label = "Reason" } }, function(c, a) return A.Kick(c, a.players, a.reason) end)
	add("Freeze", "Freeze", "Freeze or unfreeze players", { P, { key = "on", kind = "bool", label = "Frozen", default = true } }, function(c, a) return A.Freeze(c, a.players, a.on) end)
	add("Speed", "Walk speed", "Set players' walk speed", { P, { key = "speed", kind = "number", label = "Walk speed", min = 0, max = 200, default = 16 } }, function(c, a) return A.Speed(c, a.players, a.speed) end)
	add("Fun", "Fun effect", "Fling, ragdoll and more", { P, { key = "kind", kind = "choice", label = "Effect", options = keys(FUN) } }, function(c, a) return A.Fun(c, a.players, a.kind) end)
	add("GiveMoney", "Give money", "Add money to players", { P, { key = "amount", kind = "number", label = "Amount", min = 0, max = 1e12, default = 1000 } }, function(c, a) return A.GiveMoney(c, a.players, a.amount) end)
	add("SetMoney", "Set money", "Set players' money", { P, { key = "amount", kind = "number", label = "Amount", min = 0, max = 1e12, default = 0 } }, function(c, a) return A.SetMoney(c, a.players, a.amount) end)
	add("SetPower", "Set power", "Set players' throw power", { P, { key = "value", kind = "number", label = "Power", min = 0, max = 1e9, default = 1 } }, function(c, a) return A.SetPower(c, a.players, a.value) end)
	add("MaxPower", "Max power", "Max out players' throw power", { P }, function(c, a) return A.MaxPower(c, a.players) end)
	add("GiveStrength", "Give strength", "Add strength to players", { P, { key = "amount", kind = "number", label = "Amount", min = 0, max = 1e12, default = 100 } }, function(c, a) return A.GiveStrength(c, a.players, a.amount) end)
	add("LuckyThrows", "Lucky throws", "Give lucky throws", { P, { key = "n", kind = "number", label = "Throws", min = 1, max = 999, default = 5 } }, function(c, a) return A.LuckyThrows(c, a.players, a.n) end)
	if type(POTIONS) == "table" then
		add("Potion", "Give potion", "Give potions", { P, { key = "kind", kind = "choice", label = "Potion", options = keys(POTIONS) }, { key = "n", kind = "number", label = "How many", min = 1, max = 999, default = 1 } }, function(c, a) return A.Potion(c, a.players, a.kind, a.n) end)
	end
	add("UnlockAll", "Unlock all", "Unlock everything for players", { P }, function(c, a) return A.UnlockAll(c, a.players) end)
	add("GiveAnimal", "Give animal", "Give an animal by its model name", { P, { key = "model", kind = "text", label = "Animal model name", placeholder = "KomodoDragon", filter = false }, { key = "size", kind = "number", label = "Size", min = 0.5, max = 5, default = 1 } }, function(c, a) return A.GiveAnimal(c, a.players, a.model, nil, a.size) end)
	add("GiveAllAnimals", "Give all animals", "Give every animal", { P }, function(c, a) return A.GiveAllAnimals(c, a.players) end)
	if type(RESET_SECTIONS) == "table" then
		local sections = keys(RESET_SECTIONS)
		table.insert(sections, 1, "All")
		add("ResetData", "Reset data", "Reset part of players' saved data (Owners only)", { P, { key = "which", kind = "choice", label = "What to reset", options = sections } }, function(c, a) return A.ResetData(c, a.players, a.which) end)
	end

	-- whole server or every server
	add("Announce", "Announce (game UI)", "Announcement in the game's own banner", { { key = "text", kind = "text", label = "Message", filter = "game", required = true }, { key = "style", kind = "choice", label = "Style", options = { "Banner", "Notice" } }, ALL }, function(c, a) return A.Announce(c, a.text, a.style, a.everywhere) end)
	add("Timer", "Timer", "Show a countdown (0 stops it)", { { key = "seconds", kind = "number", label = "Seconds", min = 0, max = 604800, default = 60 }, { key = "label", kind = "text", label = "Label", filter = "game" }, ALL }, function(c, a) return A.Timer(c, a.seconds, a.label, a.everywhere) end)
	if type(BOOSTS) == "table" then
		add("Boost", "Boost", "Server boost", { { key = "kind", kind = "choice", label = "Boost", options = keys(BOOSTS) }, { key = "mult", kind = "number", label = "Multiplier", min = 1, max = 10, default = 2 }, { key = "minutes", kind = "number", label = "Minutes", min = 1, max = 240, default = 10 }, ALL }, function(c, a) return A.Boost(c, a.kind, a.mult, a.minutes, a.everywhere) end)
	end
	add("WeatherStart", "Start weather", "Start a weather event", { WEATHER, { key = "minutes", kind = "number", label = "Minutes", min = 1, max = 240, default = 10 }, ALL }, function(c, a) return A.WeatherStart(c, a.key, a.minutes, a.everywhere) end)
	add("WeatherStop", "Stop weather", "Stop the weather event", { ALL }, function(c, a) return A.WeatherStop(c, a.everywhere) end)
	add("BossStart", "Start boss", "Start a boss fight", { BOSS, { key = "hp", kind = "number", label = "HP multiplier", min = 0.1, max = 100, default = 1 }, { key = "minutes", kind = "number", label = "Minutes", min = 1, max = 240, default = 10 } }, function(c, a) return A.BossStart(c, a.name, a.hp, a.minutes) end)
	add("BossStop", "Stop boss", "Stop the boss", {}, function(c) return A.BossStop(c) end)
	add("EventZoneStart", "Start event zone", "Open an event zone", { ZONE, { key = "minutes", kind = "number", label = "Minutes", min = 1, max = 240, default = 10 }, ALL }, function(c, a) return A.EventZoneStart(c, a.key, a.minutes, a.everywhere) end)
	add("EventZoneStop", "Stop event zone", "Stop the event zone", { ALL }, function(c, a) return A.EventZoneStop(c, a.everywhere) end)
	add("DayNight", "Day or night", "Switch to day or night", { { key = "night", kind = "bool", label = "Night" }, ALL }, function(c, a) return A.DayNight(c, a.night, a.everywhere) end)
	add("AbuseStart", "Start admin abuse", "Start admin abuse", {}, function(c) return A.AbuseStart(c) end)
	add("AbuseStop", "Stop admin abuse", "Stop admin abuse", {}, function(c) return A.AbuseStop(c) end)
	add("KickAll", "Kick everyone", "Kick every player (for updates)", { { key = "reason", kind = "text", label = "Reason" }, ALL }, function(c, a) return A.KickAll(c, a.everywhere, a.reason) end)
	add("Ban", "Ban (fatalAdmin)", "Ban by username in fatalAdmin's ban list", { { key = "name", kind = "text", label = "Username", filter = false }, { key = "reason", kind = "text", label = "Reason" } }, function(c, a) return A.Ban(c, a.name, a.reason) end)
	add("Unban", "Unban (fatalAdmin)", "Unban by username", { { key = "name", kind = "text", label = "Username", filter = false } }, function(c, a) return A.Unban(c, a.name) end)

	-- 3. every other action, so nothing is missing. Fields come from each action's arguments;
	--    actions added to fatalAdmin later still show up, with a simple values box.
	local HttpService = game:GetService("HttpService")
	local OWNER_ONLY = { SetAdmin = true, CodeCreate = true, CodeDelete = true, ReleaseAt = true, ReleaseCancel = true, UpdateTest = true, ResetData = true }
	local SKIP = { Hello = true, GoTo = true, Bring = true } -- need the staff member standing in the server
	local SIGS = {
		Equip = { "t", "index" }, SetBar = { "t", "index" }, Inspect = { "t" }, BringToDev = { "t", "username" },
		SayAs = { "persona", "text", "mode", "everywhere" }, SetAdmin = { "name", "grant", "rank" },
		PollStart = { "seconds", "question", "options" }, PollStop = {}, TridentLock = { "trident", "locked" },
		UpdateTest = { "key", "on" }, CodeCreate = { "code", "rewards", "maxUses", "days" }, CodeDelete = { "code" },
		Cutscene = { "kind", "everywhere" }, ArenaStart = { "arena", "hpMult", "minutes", "everywhere" }, ArenaStop = { "everywhere" },
		Event = { "kind", "arg", "minutes", "everywhere" }, CustomVote = { "title", "names", "images", "everywhere" },
		CustomVoteReset = { "everywhere" }, ReleaseAt = { "release", "minutesFromNow" }, ReleaseCancel = { "release" },
		ServerInfo = {}, Players = {}, AdminList = {}, BarList = {}, TridentCatalog = {}, TridentList = {}, CodeList = {},
		ArenaList = {}, BossList = {}, ReleaseList = {},
	}
	-- names from a list action's result (arrays of strings, or of tables with Name / Key / Title)
	local function namesFrom(action)
		local okL, res = pcall(A[action] or function() end, caller({ name = "Admin Hub", userId = 0 }))
		local out = {}
		local function scan(t, depth)
			if type(t) ~= "table" or depth > 2 or #out > 0 then return end
			for _, v in t do
				if type(v) == "string" then table.insert(out, v)
				elseif type(v) == "table" and (v.Key or v.Name or v.Id) and type(v.Key or v.Name or v.Id) == "string" then table.insert(out, v.Key or v.Name or v.Id) end
			end
			if #out == 0 then for _, v in t do scan(v, depth + 1) end end
		end
		if okL then scan(res, 0) end
		return out
	end
	local LISTS = { arena = namesFrom("ArenaList"), release = namesFrom("ReleaseList"), trident = namesFrom("TridentCatalog") }
	local FIELD = {
		t = P, everywhere = ALL,
		index = { kind = "number", label = "Number", min = 1, max = 999, default = 1 },
		username = { kind = "text", label = "Username", filter = false },
		persona = { kind = "text", label = "Speak as", filter = "game" }, text = { kind = "text", label = "Message", filter = "game", required = true },
		mode = { kind = "text", label = "Mode", filter = false },
		name = { kind = "text", label = "Username", filter = false }, grant = { kind = "bool", label = "Give admin", default = true },
		rank = { kind = "number", label = "Rank (1-3)", min = 1, max = 3, default = 2 },
		seconds = { kind = "number", label = "Seconds", min = 5, max = 600, default = 60 },
		question = { kind = "text", label = "Question", filter = "game", required = true },
		options = { kind = "text", label = "Options, split with |", placeholder = "Yes | No", list = true, filter = "game" },
		trident = choiceOr("trident", "Trident", LISTS.trident, "Trident name"), locked = { kind = "bool", label = "Locked", default = true },
		key = { kind = "text", label = "Key", filter = false }, on = { kind = "bool", label = "On", default = true },
		code = { kind = "text", label = "Code", filter = false }, rewards = { kind = "text", label = "Rewards", filter = false },
		maxUses = { kind = "number", label = "Max uses", min = 1, max = 1000000, default = 100 },
		days = { kind = "number", label = "Days", min = 1, max = 365, default = 7 },
		kind = { kind = "text", label = "Kind", filter = false }, arg = { kind = "text", label = "Extra", filter = false },
		arena = choiceOr("arena", "Arena", LISTS.arena, "Arena key"),
		hpMult = { kind = "number", label = "HP multiplier", min = 0.1, max = 100, default = 1 },
		minutes = { kind = "number", label = "Minutes", min = 0, max = 240, default = 10 },
		title = { kind = "text", label = "Title", filter = "game" },
		names = { kind = "text", label = "Names, split with |", list = true, filter = "game" },
		images = { kind = "text", label = "Image ids, split with |", list = true, filter = false },
		release = choiceOr("release", "Release", LISTS.release, "Release key"),
		minutesFromNow = { kind = "number", label = "Minutes from now", min = 0, max = 100000, default = 60 },
	}
	local function nice(action) return (action:gsub("(%l)(%u)", "%1 %2"):gsub("^%u", string.upper)) end
	local function summary(res)
		if type(res) ~= "table" then return true, tostring(res) end
		if res.Ok == false then return false, tostring(res.Reason or "Didn't work") end
		if res.Message then return true, tostring(res.Message) end
		local copy = table.clone(res) copy.Ok = nil
		local okJ, j = pcall(HttpService.JSONEncode, HttpService, copy)
		return true, okJ and (j == "[]" and "Done" or j:sub(1, 280)) or "Done"
	end
	local function split(v)
		local out = {}
		for part in string.gmatch(tostring(v or ""), "[^|]+") do
			local x = part:gsub("^%s+", ""):gsub("%s+$", "")
			if x ~= "" then table.insert(out, x) end
		end
		return out
	end
	for action, fn in A do
		if type(fn) ~= "function" or SKIP[action] or Bridge.has("fa_" .. action) then continue end
		local sig = SIGS[action]
		local params = {}
		if sig then
			for _, argName in sig do
				local f = table.clone(FIELD[argName] or { kind = "text", label = nice(argName), filter = false })
				f.key = argName
				table.insert(params, f)
			end
		else
			params = { { key = "values", kind = "text", label = "Values, split with | (players: me, all, or user IDs)", filter = false } }
		end
		Bridge.addCommand({
			name = "fa_" .. action, label = nice(action), system = "fatalAdmin",
			help = READ_ONLY[action] and "Shows information from fatalAdmin" or ("fatalAdmin's " .. nice(action) .. " action"),
			rank = OWNER_ONLY[action] and "Owner" or (READ_ONLY[action] and "Moderator" or roleFor(action)),
			params = params,
			run = function(by, a)
				local args = {}
				if sig then
					for i, argName in sig do
						local f = FIELD[argName]
						args[i] = (f and f.list) and split(a[argName]) or a[argName]
					end
				else
					for i, v in split(a.values) do args[i] = tonumber(v) or v end
				end
				return summary(fn(caller(by), table.unpack(args, 1, sig and #sig or #args)))
			end,
		})
	end
end)
]=],
	template = [=[
--[[
	Admin Hub bridge: connect your own admin system
	Each Bridge.addCommand below adds a button to the Admin Hub website's Commands page.
	Fill in run() with what your admin system already does. Delete the examples you don't need.
	Full guide: https://fatalquackers.github.io/admin-hub/docs/#bridge
]]
local ServerScriptService = game:GetService("ServerScriptService")
local Players = game:GetService("Players")
local Bridge = require(ServerScriptService:WaitForChild("AdminHub"):WaitForChild("Bridge"))

-- Example 1: a command on players
Bridge.addCommand({
	name = "GiveCoins",
	label = "Give coins",
	system = "My Admin",
	help = "Adds coins to players",
	rank = "Admin", -- Trial Moderator, Moderator, Admin, Head Admin or Owner
	params = {
		{ key = "players", kind = "players", label = "Players" },
		{ key = "amount", kind = "number", label = "Coins", min = 1, max = 1000000, default = 100 },
	},
	run = function(by, args) -- by = { userId, name, role } of the staff member on the website
		for _, userId in args.players do
			local player = Players:GetPlayerByUserId(userId)
			if player then
				-- give args.amount coins to player here, the way your admin system does it
			end
		end
		return true, "Gave " .. args.amount .. " coins"
	end,
})

-- Example 2: a command for the whole server, with a pick list
Bridge.addCommand({
	name = "StartEvent",
	label = "Start event",
	system = "My Admin",
	help = "Starts a server event",
	rank = "Moderator",
	params = {
		{ key = "event", kind = "choice", label = "Event", options = { "Double coins", "Meteor shower" } },
		{ key = "minutes", kind = "number", label = "Minutes", min = 1, max = 120, default = 10 },
	},
	run = function(by, args)
		-- start args.event for args.minutes here
		return true, args.event .. " started"
	end,
})

-- When staff use your own panel, call Bridge.log so it shows in Admin Hub's activity:
-- Bridge.log(staffPlayer, "Gave coins", targetPlayer.Name, "500")
]=],
}
local ORDER = { "Main", "Settings", "Core", "Commands", "Announce", "Bridge", "AntiExploit", "Web", "AdminHubClient" }
local CLASSES = { Main = "Script", AdminHubClient = "LocalScript" }
local ROLES = { "Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner" } -- Owner = co-owner

local DEFAULTS = {
	GameKey = "",
	ApiUrl = "https://ddaxsaaqljibhhatyhpz.supabase.co/functions/v1/ah-hub",
	Prefix = ";",
	GroupId = 0,
	GroupRanks = { Owner = 255, ["Head Admin"] = 250, Admin = 200, Moderator = 100, ["Trial Moderator"] = 50 },
	Users = {},
	AntiExploit = { Enabled = true, MaxSpeed = 32, MaxAirTime = 3, MaxTeleport = 150, AutoKick = false },
	ShareChatWithWeb = true,
	Announcements = "auto",
	AnnounceRemote = "",
	AnnounceArgs = "name,text,userId",
}

-- ---------- colours (follow Studio's light/dark theme) ----------
local ACCENT = Color3.fromRGB(108, 71, 255)
local GOOD = Color3.fromRGB(18, 184, 134)
local WARN = Color3.fromRGB(245, 159, 0)
local C = {}
local function readTheme()
	local t = settings().Studio.Theme
	local _, _, v = t:GetColor(Enum.StudioStyleGuideColor.MainBackground):ToHSV()
	local dark = v < 0.5
	C.bg = t:GetColor(Enum.StudioStyleGuideColor.MainBackground)
	C.card = dark and Color3.fromRGB(43, 45, 58) or Color3.fromRGB(255, 255, 255)
	C.soft = dark and Color3.fromRGB(52, 54, 70) or Color3.fromRGB(243, 241, 252)
	C.text = t:GetColor(Enum.StudioStyleGuideColor.MainText)
	C.muted = t:GetColor(Enum.StudioStyleGuideColor.DimmedText)
	C.border = dark and Color3.fromRGB(70, 72, 92) or Color3.fromRGB(226, 223, 240)
	C.dark = dark
end
readTheme()

-- ---------- toolbar + floating window ----------
local toolbar = plugin:CreateToolbar("Admin Hub by RUSHED")
local toolbarButton = toolbar:CreateButton("AdminHubOpen", "Open Admin Hub", "rbxasset://textures/ui/GuiImagePlaceholder.png", "Admin Hub")
toolbarButton.ClickableWhenViewportHidden = true

local widget = plugin:CreateDockWidgetPluginGui("AdminHubWindow", DockWidgetPluginGuiInfo.new(
	Enum.InitialDockState.Float, false, true, 560, 640, 440, 480))
widget.Title = "Admin Hub by RUSHED"
widget.Name = "AdminHubWindow"
widget.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
toolbarButton.Click:Connect(function() widget.Enabled = not widget.Enabled end)
widget:GetPropertyChangedSignal("Enabled"):Connect(function() toolbarButton:SetActive(widget.Enabled) end)

-- ---------- helpers ----------
local function record(name: string, fn: () -> ())
	local ok, id = pcall(function() return ChangeHistoryService:TryBeginRecording(name) end)
	local success, err = pcall(fn)
	if ok and id then
		ChangeHistoryService:FinishRecording(id, success and Enum.FinishRecordingOperation.Commit or Enum.FinishRecordingOperation.Cancel)
	end
	if not success then error(err, 0) end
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

local function deepCopy(t)
	local o = {}
	for k, v in t do o[k] = type(v) == "table" and deepCopy(v) or v end
	return o
end

-- read the Settings script (a copy, so Studio's require cache never gets in the way)
local function loadSettings()
	local out = deepCopy(DEFAULTS)
	local s = settingsScript()
	if not s then return out end
	local copy = s:Clone()
	local ok, t = pcall(require, copy)
	copy:Destroy()
	if ok and type(t) == "table" then
		for k, v in t do
			if type(v) == "table" and type(out[k]) == "table" and k ~= "Users" then
				for k2, v2 in v do out[k][k2] = v2 end
			elseif k == "Users" and type(v) == "table" then
				-- a plain list of IDs means co-owners
				out.Users = {}
				for id, role in v do
					if type(role) == "number" then out.Users[role] = "Owner" else out.Users[id] = role end
				end
			else
				out[k] = v
			end
		end
	end
	return out
end

local function q(s: string) return string.format("%q", s) end

local function settingsSource(s): string
	local users = {}
	local ids = {}
	for id in s.Users do table.insert(ids, id) end
	table.sort(ids)
	for _, id in ids do table.insert(users, string.format("\t\t[%d] = %s,", id, q(s.Users[id]))) end
	local r = s.GroupRanks
	local a = s.AntiExploit
	return table.concat({
		"--[[",
		"\tAdmin Hub by RUSHED: settings",
		"\tThe Admin Hub plugin writes this file when you click Save. You can also edit it by hand.",
		"\tThis script lives in ServerScriptService, so players can never see it (including the game key).",
		"]]",
		"",
		"return {",
		"\t-- Your game key from the Admin Hub website. Leave empty to use Admin Hub in game only.",
		"\tGameKey = " .. q(s.GameKey) .. ",",
		"",
		"\t-- Where the web panel lives. You don't need to change this.",
		"\tApiUrl = " .. q(s.ApiUrl) .. ",",
		"",
		"\t-- Type this before a command in chat, for example ;kick Name",
		"\tPrefix = " .. q(s.Prefix) .. ",",
		"",
		"\t-- Give roles from a Roblox group (0 = off). Each role goes to everyone at or above that rank number.",
		"\tGroupId = " .. tostring(math.floor(tonumber(s.GroupId) or 0)) .. ",",
		"\tGroupRanks = {",
		string.format("\t\tOwner = %d,", r.Owner or 255),
		string.format("\t\t[\"Head Admin\"] = %d,", r["Head Admin"] or 250),
		string.format("\t\tAdmin = %d,", r.Admin or 200),
		string.format("\t\tModerator = %d,", r.Moderator or 100),
		string.format("\t\t[\"Trial Moderator\"] = %d,", r["Trial Moderator"] or 50),
		"\t},",
		"",
		"\t-- Roles for specific people by user ID. The game's owner is always Owner.",
		"\t-- Staff you add on the Admin Hub website get their role in game too.",
		"\tUsers = {",
		table.concat(users, "\n"),
		"\t},",
		"",
		"\t-- Anti-exploit checks run on the server and only watch movement.",
		"\tAntiExploit = {",
		"\t\tEnabled = " .. tostring(a.Enabled ~= false) .. ",",
		"\t\tMaxSpeed = " .. tostring(tonumber(a.MaxSpeed) or 32) .. ", -- studs per second (raised automatically if your game sets a higher WalkSpeed)",
		"\t\tMaxAirTime = " .. tostring(tonumber(a.MaxAirTime) or 3) .. ", -- seconds in the air, not falling",
		"\t\tMaxTeleport = " .. tostring(tonumber(a.MaxTeleport) or 150) .. ", -- studs moved in one check",
		"\t\tAutoKick = " .. tostring(a.AutoKick == true) .. ", -- kick straight away instead of waiting for staff",
		"\t},",
		"",
		"\t-- Send filtered chat to the web panel (kept for 7 days).",
		"\tShareChatWithWeb = " .. tostring(s.ShareChatWithWeb ~= false) .. ",",
		"",
		"\t-- \"auto\", \"exe\", \"global\", \"custom\" or \"adminhub\". Auto uses your game's own announcement UI if it has one.",
		"\tAnnouncements = " .. q(s.Announcements or "auto") .. ",",
		"",
		"\t-- For \"remote\": your game's announcement RemoteEvent and what it expects, in order (name, text, userId, title, seconds).",
		"\t-- Leave AnnounceRemote empty to let Admin Hub find common ones.",
		"\tAnnounceRemote = " .. q(s.AnnounceRemote or "") .. ",",
		"\tAnnounceArgs = " .. q(s.AnnounceArgs or "name,text,userId") .. ",",
		"}",
		"",
	}, "\n")
end

local function saveSettings(s)
	record("Admin Hub settings", function()
		local script = settingsScript()
		if not script then error("Install Admin Hub first", 0) end
		script.Source = settingsSource(s)
	end)
end

local function install()
	for _, name in ORDER do
		if type(SOURCES[name]) ~= "string" then
			error("This copy of the plugin is missing the Admin Hub scripts. Download AdminHubPlugin.rbxmx from " .. WEBSITE .. " and put that in your Plugins folder instead.", 0)
		end
	end
	local current = settingsScript() and loadSettings() or nil
	local fromVersion = installed() and installed():GetAttribute("Version")
	if current and (fromVersion == nil or fromVersion == "1.0.0") then
		-- 1.0.0 had chat sharing off by default; the web panel's Chat page needs it on
		current.ShareChatWithWeb = true
	end
	record("Install Admin Hub", function()
		local folder = installed()
		if not folder then
			folder = Instance.new("Folder")
			folder.Name = "AdminHub"
			folder.Parent = ServerScriptService
		end
		for _, name in ORDER do
			local old = folder:FindFirstChild(name)
			if old then old:Destroy() end
			local s = Instance.new(CLASSES[name] or "ModuleScript")
			s.Name = name
			s.Source = SOURCES[name]
			s.Parent = folder
		end
		-- updating keeps every setting, and adds any new ones
		if current then
			folder.Settings.Source = settingsSource(current)
		end
		folder:SetAttribute("Version", VERSION)
	end)
end

local S -- the settings being edited (loaded below)

-- which announcement systems this place has
local function detectAnnouncements()
	local found = {}
	local custom = ServerScriptService:FindFirstChild("AdminHubAnnounce", true)
	if custom and custom:IsA("ModuleScript") then found.custom = true end
	local exe = ReplicatedStorage:FindFirstChild("EXE6_STORAGE")
	if exe and exe:FindFirstChild("Announcement", true) then found.exe = true end
	local gm = ServerScriptService:FindFirstChild("GlobalMessageAccess", true)
	if gm and gm:FindFirstChild("MessageModule") then found.global = true end
	local custom = S and S.AnnounceRemote ~= "" and S.AnnounceRemote
	local known = ReplicatedStorage:FindFirstChild("BroadcastAnnounce", true)
	if custom or (known and known:IsA("RemoteEvent")) then found.remote = custom or known:GetFullName() end
	found.adminhub = true
	return found
end

-- ---------- UI building blocks ----------
local themed = {}
local function paintAs(inst, role) table.insert(themed, { inst, role }) return inst end

local function make(class, props, parent)
	local i = Instance.new(class)
	for k, v in props do i[k] = v end
	if parent then i.Parent = parent end
	return i
end
local function corner(p, r) return make("UICorner", { CornerRadius = UDim.new(0, r) }, p) end
local function padding(p, t, r, b, l)
	return make("UIPadding", { PaddingTop = UDim.new(0, t), PaddingRight = UDim.new(0, r or t), PaddingBottom = UDim.new(0, b or t), PaddingLeft = UDim.new(0, l or r or t) }, p)
end
local function vlist(p, gap) return make("UIListLayout", { Padding = UDim.new(0, gap), SortOrder = Enum.SortOrder.LayoutOrder }, p) end
local function hlist(p, gap, align)
	return make("UIListLayout", { Padding = UDim.new(0, gap), FillDirection = Enum.FillDirection.Horizontal, SortOrder = Enum.SortOrder.LayoutOrder, VerticalAlignment = align or Enum.VerticalAlignment.Center }, p)
end

local orderN = 0
local function nextOrder() orderN += 1 return orderN end

local function label(parent, text, size, bold, role)
	return paintAs(make("TextLabel", {
		BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y,
		TextWrapped = true, RichText = true, TextXAlignment = Enum.TextXAlignment.Left,
		Font = bold and Enum.Font.BuilderSansBold or Enum.Font.BuilderSans, TextSize = size, Text = text, LayoutOrder = nextOrder(),
	}, parent), role or "text")
end

local function card(parent)
	local c = paintAs(make("Frame", { Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = nextOrder() }, parent), "card")
	corner(c, 12)
	paintAs(make("UIStroke", { Thickness = 1 }, c), "stroke")
	padding(c, 14)
	vlist(c, 8)
	return c
end

local function button(parent, text, kind, width)
	local b = make("TextButton", {
		Size = UDim2.new(width and 0 or 1, width or 0, 0, 34), AutoButtonColor = true, Font = Enum.Font.BuilderSansBold,
		TextSize = 14, Text = text, LayoutOrder = nextOrder(),
	}, parent)
	corner(b, 9)
	if kind == "primary" then
		b.BackgroundColor3 = ACCENT
		b.TextColor3 = Color3.new(1, 1, 1)
	else
		paintAs(b, "softbtn")
	end
	return b
end

local function input(parent, placeholder, text, width)
	local box = paintAs(make("TextBox", {
		Size = UDim2.new(width and 0 or 1, width or 0, 0, 32), ClearTextOnFocus = false, PlaceholderText = placeholder,
		Text = text or "", Font = Enum.Font.BuilderSans, TextSize = 14, TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = nextOrder(),
	}, parent), "input")
	padding(box, 0, 10, 0, 10)
	corner(box, 8)
	paintAs(make("UIStroke", { Thickness = 1, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, box), "stroke")
	return box
end

local function row(parent, height)
	local r = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, height or 34), LayoutOrder = nextOrder() }, parent)
	hlist(r, 8)
	return r
end

local function toggle(parent, title, sub, value, onChange)
	local r = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = nextOrder() }, parent)
	local textBox = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, -60, 0, 0), AutomaticSize = Enum.AutomaticSize.Y }, r)
	vlist(textBox, 1)
	label(textBox, title, 15, true)
	if sub then label(textBox, sub, 13, false, "muted") end
	local track = make("TextButton", { Text = "", AutoButtonColor = false, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, 0, 0.5, 0), Size = UDim2.new(0, 44, 0, 24) }, r)
	corner(track, 12)
	local knob = make("Frame", { Size = UDim2.new(0, 18, 0, 18), BackgroundColor3 = Color3.new(1, 1, 1) }, track)
	corner(knob, 9)
	local state = value
	local function draw(animate)
		local goal = { Position = state and UDim2.new(1, -21, 0.5, -9) or UDim2.new(0, 3, 0.5, -9) }
		if animate then TweenService:Create(knob, TweenInfo.new(0.15), goal):Play() else knob.Position = goal.Position end
		track.BackgroundColor3 = state and ACCENT or C.border
	end
	draw(false)
	track.MouseButton1Click:Connect(function()
		state = not state
		draw(true)
		onChange(state)
	end)
	return function(v) state = v draw(false) end
end

-- ---------- window layout ----------
local root = paintAs(make("Frame", { Size = UDim2.fromScale(1, 1), BorderSizePixel = 0 }, widget), "bg")

local header = make("Frame", { Size = UDim2.new(1, 0, 0, 74), BackgroundColor3 = ACCENT, BorderSizePixel = 0 }, root)
make("UIGradient", { Color = ColorSequence.new(Color3.fromRGB(108, 71, 255), Color3.fromRGB(141, 108, 255)), Rotation = 20 }, header)
padding(header, 14, 18, 12, 18)
local brand = make("TextLabel", {
	BackgroundTransparency = 1, Size = UDim2.new(1, -120, 0, 26), Font = Enum.Font.BuilderSansExtraBold, TextSize = 22,
	TextColor3 = Color3.new(1, 1, 1), TextXAlignment = Enum.TextXAlignment.Left, RichText = true,
	Text = 'Admin Hub <font size="13" transparency="0.25">by RUSHED</font>',
}, header)
local subtitle = make("TextLabel", {
	BackgroundTransparency = 1, Position = UDim2.new(0, 0, 0, 28), Size = UDim2.new(1, -120, 0, 18), Font = Enum.Font.BuilderSans,
	TextSize = 14, TextColor3 = Color3.fromRGB(230, 224, 255), TextXAlignment = Enum.TextXAlignment.Left, Text = "Moderate your game from chat and from any browser.",
}, header)
local pill = make("TextLabel", {
	AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 0, 0, 2), Size = UDim2.new(0, 110, 0, 26), Font = Enum.Font.BuilderSansBold,
	TextSize = 13, TextColor3 = Color3.new(1, 1, 1), BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 0.82, Text = "",
}, header)
corner(pill, 13)

local tabBar = paintAs(make("Frame", { Position = UDim2.new(0, 0, 0, 74), Size = UDim2.new(1, 0, 0, 44), BorderSizePixel = 0 }, root), "card")
padding(tabBar, 7, 12, 7, 12)
hlist(tabBar, 6)
local tabLine = make("Frame", { Position = UDim2.new(0, 0, 1, -1), Size = UDim2.new(1, 0, 0, 1), BorderSizePixel = 0 }, tabBar)

local body = paintAs(make("ScrollingFrame", {
	Position = UDim2.new(0, 0, 0, 118), Size = UDim2.new(1, 0, 1, -118 - 56), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y,
	ScrollBarThickness = 5, BorderSizePixel = 0, BackgroundTransparency = 1,
}, root), "scroll")

local footer = paintAs(make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 0, 1, 0), Size = UDim2.new(1, 0, 0, 56), BorderSizePixel = 0 }, root), "card")
local footLine = make("Frame", { Size = UDim2.new(1, 0, 0, 1), BorderSizePixel = 0 }, footer)
padding(footer, 11, 14, 11, 14)
local footMsg = paintAs(make("TextLabel", {
	BackgroundTransparency = 1, Size = UDim2.new(1, -150, 1, 0), Font = Enum.Font.BuilderSans, TextSize = 13, TextWrapped = true,
	TextXAlignment = Enum.TextXAlignment.Left, Text = "",
}, footer), "muted")
local saveBtn = make("TextButton", {
	AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 0, 0, 0), Size = UDim2.new(0, 140, 1, 0), BackgroundColor3 = ACCENT,
	TextColor3 = Color3.new(1, 1, 1), Font = Enum.Font.BuilderSansBold, TextSize = 14, Text = "Save changes", AutoButtonColor = true,
}, footer)
corner(saveBtn, 9)

local function say(text, tone)
	footMsg.Text = text
	footMsg.TextColor3 = tone == "good" and GOOD or tone == "warn" and WARN or C.muted
end

-- ---------- state ----------
S = loadSettings()
local dirty = false
local function markDirty()
	dirty = true
	saveBtn.Text = "Save changes •"
	say("You have unsaved changes.", "warn")
end

-- ---------- pages ----------
local pages = {}
local tabButtons = {}
local tabCount = 0
local render
local currentTab = "Setup"

local function page(name, build)
	pages[name] = build
	tabCount += 1
	local b = make("TextButton", { AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.new(0, 0, 1, 0), Font = Enum.Font.BuilderSansBold, TextSize = 14, Text = name, AutoButtonColor = false, LayoutOrder = tabCount }, tabBar)
	padding(b, 0, 12, 0, 12)
	corner(b, 8)
	tabButtons[name] = b
	b.MouseButton1Click:Connect(function()
		currentTab = name
		render()
	end)
end

local applyTheme

render = function()
	for _, c in body:GetChildren() do if not c:IsA("UIPadding") and not c:IsA("UIListLayout") then c:Destroy() end end
	themed = {}
	if not body:FindFirstChildOfClass("UIPadding") then padding(body, 16) vlist(body, 12) end
	local folder = installed()
	if not folder and currentTab ~= "Setup" and currentTab ~= "Help" then currentTab = "Setup" end
	pages[currentTab](body)
	for name, b in tabButtons do
		local on = name == currentTab
		b.BackgroundColor3 = on and ACCENT or C.soft
		b.BackgroundTransparency = on and 0 or 1
		b.TextColor3 = on and Color3.new(1, 1, 1) or C.muted
	end
	local version = folder and folder:GetAttribute("Version")
	pill.Text = folder and (version == VERSION and "Installed" or "Update ready") or "Not installed"
	saveBtn.Visible = folder ~= nil and currentTab ~= "Setup" and currentTab ~= "Help"
	applyTheme()
end

-- Setup: install, key, HTTP, status
page("Setup", function(p)
	local folder = installed()
	local version = folder and folder:GetAttribute("Version")
	local c = card(p)
	label(c, "Status", 16, true)
	local checks = {
		{ folder ~= nil, folder and ("Installed in ServerScriptService (version " .. tostring(version or "?") .. ")") or "Not installed in this place yet" },
		{ S.GameKey ~= "", S.GameKey ~= "" and "Web panel key saved" or "No web panel key yet (Admin Hub works in game only)" },
		{ HttpService.HttpEnabled, HttpService.HttpEnabled and "HTTP requests allowed" or "HTTP requests are off (the web panel needs them)" },
		{ game.GameId ~= 0, game.GameId ~= 0 and "Place is published" or "Publish the place to use the web panel" },
	}
	for _, ch in checks do
		local r = row(c, 22)
		local dot = make("Frame", { Size = UDim2.new(0, 10, 0, 10), BackgroundColor3 = ch[1] and GOOD or WARN }, r)
		corner(dot, 5)
		local l = label(r, ch[2], 14)
		l.Size = UDim2.new(1, -20, 0, 0)
	end
	local installBtn = button(c, folder and (version == VERSION and "Reinstall Admin Hub" or "Update Admin Hub to " .. VERSION) or "Install Admin Hub", "primary")
	installBtn.MouseButton1Click:Connect(function()
		local was = installed() ~= nil
		local ok, err = pcall(install)
		if ok then
			S = loadSettings()
			say(was and "Updated. Your settings were kept." or "Installed. Press Play and type " .. S.Prefix .. "cmds in chat.", "good")
		else
			say("Couldn't install: " .. tostring(err) .. " If Studio asked about script injection, allow it and try again.", "warn")
		end
		render()
	end)
	if not HttpService.HttpEnabled then
		local h = button(c, "Allow HTTP requests")
		h.MouseButton1Click:Connect(function()
			local ok = pcall(function() HttpService.HttpEnabled = true end)
			say(ok and "HTTP requests allowed for this place." or "Turn it on in Game Settings > Security.", ok and "good" or "warn")
			render()
		end)
	end

	local k = card(p)
	label(k, "Web panel", 16, true)
	label(k, "Sign in at <b>" .. WEBSITE .. "</b>, connect this game and paste the key it shows you here.", 13, false, "muted")
	local keyBox = input(k, "ah_live_...", S.GameKey ~= "" and S.GameKey or "")
	keyBox.TextTransparency = 0
	local saveKey = button(k, "Save key", "primary")
	saveKey.MouseButton1Click:Connect(function()
		if not installed() then return say("Install Admin Hub first.", "warn") end
		local key = string.gsub(keyBox.Text, "%s", "")
		if key ~= "" and not string.match(key, "^ah_live_[%w]+$") then
			return say("That doesn't look like an Admin Hub key. Copy it again from the website.", "warn")
		end
		S.GameKey = key
		local ok, err = pcall(saveSettings, S)
		say(ok and (key == "" and "Key removed. Admin Hub runs in game only." or "Key saved. Press Play or publish to connect.") or tostring(err), ok and "good" or "warn")
		render()
	end)
end)

-- Staff: group ranks and people
page("Staff", function(p)
	local g = card(p)
	label(g, "Roles from your group", 16, true)
	label(g, "Everyone at or above a rank number gets that role. Leave the group ID at 0 to turn this off.", 13, false, "muted")
	local gr = row(g, 32)
	label(gr, "Group ID", 14, true).Size = UDim2.new(0, 130, 0, 0)
	local gid = input(gr, "0", tostring(S.GroupId or 0), 160)
	gid.FocusLost:Connect(function()
		local n = tonumber((gid.Text:gsub("%s", "")))
		if n and n >= 0 then S.GroupId = math.floor(n) markDirty() else gid.Text = tostring(S.GroupId) end
	end)
	for _, roleName in { "Owner", "Head Admin", "Admin", "Moderator", "Trial Moderator" } do
		local r = row(g, 32)
		label(r, roleName, 14).Size = UDim2.new(0, 130, 0, 0)
		local box = input(r, "rank", tostring(S.GroupRanks[roleName] or 0), 90)
		box.FocusLost:Connect(function()
			local n = tonumber(box.Text)
			if n and n >= 0 and n <= 255 then S.GroupRanks[roleName] = math.floor(n) markDirty() else box.Text = tostring(S.GroupRanks[roleName]) end
		end)
	end

	local u = card(p)
	label(u, "People", 16, true)
	label(u, "Give a role to one person. Pick Owner for co-owners you share the game with. Everyone here can sign in to the website with the same role.", 13, false, "muted")
	local addRow = row(u, 34)
	local nameBox = input(addRow, "Username or user ID", "", 190)
	local roleIndex = 2
	local roleBtn = button(addRow, ROLES[roleIndex], nil, 140)
	roleBtn.MouseButton1Click:Connect(function()
		roleIndex = roleIndex % #ROLES + 1
		roleBtn.Text = ROLES[roleIndex]
	end)
	local addBtn = button(addRow, "Add", "primary", 70)
	addBtn.MouseButton1Click:Connect(function()
		local text = nameBox.Text:gsub("%s", "")
		if text == "" then return end
		local id = tonumber(text)
		if not id then
			local ok, found = pcall(Players.GetUserIdFromNameAsync, Players, text)
			if not ok or not found then return say("No Roblox user called " .. text .. ".", "warn") end
			id = found
		end
		S.Users[id] = ROLES[roleIndex]
		markDirty()
		render()
	end)
	local ids = {}
	for id in S.Users do table.insert(ids, id) end
	table.sort(ids)
	if #ids == 0 then label(u, "No one added yet.", 13, false, "muted") end
	for _, id in ids do
		local r = row(u, 30)
		local ok, name = pcall(Players.GetNameFromUserIdAsync, Players, id)
		local l = label(r, string.format("<b>%s</b>  <font transparency=\"0.4\">%d</font>", ok and name or "User", id), 14)
		l.Size = UDim2.new(1, -230, 0, 0)
		label(r, S.Users[id], 14, false, "muted").Size = UDim2.new(0, 130, 0, 0)
		local rm = button(r, "Remove", nil, 80)
		rm.MouseButton1Click:Connect(function()
			S.Users[id] = nil
			markDirty()
			render()
		end)
	end
end)

-- Game: prefix, chat, anti-exploit
page("Game", function(p)
	local c = card(p)
	label(c, "Chat commands", 16, true)
	local r = row(c, 32)
	label(r, "Prefix", 14, true).Size = UDim2.new(0, 130, 0, 0)
	local pre = input(r, ";", S.Prefix, 70)
	pre.FocusLost:Connect(function()
		local v = pre.Text:gsub("%s", "")
		if #v >= 1 and #v <= 3 then S.Prefix = v markDirty() else pre.Text = S.Prefix end
	end)
	label(c, "Staff type the prefix before a command, like <b>" .. S.Prefix .. "kick Name</b>. If another admin system uses the same prefix, pick a different one so they don't clash.", 13, false, "muted")
	toggle(c, "Share chat with the web panel", "Only filtered text is sent, and it's kept for 7 days.", S.ShareChatWithWeb ~= false, function(v) S.ShareChatWithWeb = v markDirty() end)

	local a = card(p)
	label(a, "Anti-exploit", 16, true)
	toggle(a, "Watch movement", "Flags impossible speed, flying and teleporting. It runs on the server only.", S.AntiExploit.Enabled ~= false, function(v) S.AntiExploit.Enabled = v markDirty() end)
	for _, f in { { "MaxSpeed", "Max speed", "studs/s" }, { "MaxAirTime", "Max air time", "seconds" }, { "MaxTeleport", "Max jump in one check", "studs" } } do
		local rr = row(a, 32)
		label(rr, f[2], 14).Size = UDim2.new(0, 170, 0, 0)
		local box = input(rr, "", tostring(S.AntiExploit[f[1]]), 80)
		label(rr, f[3], 13, false, "muted").Size = UDim2.new(0, 80, 0, 0)
		box.FocusLost:Connect(function()
			local n = tonumber(box.Text)
			if n and n > 0 then S.AntiExploit[f[1]] = n markDirty() else box.Text = tostring(S.AntiExploit[f[1]]) end
		end)
	end
	toggle(a, "Kick automatically", "Kick when Admin Hub is very sure, instead of waiting for staff.", S.AntiExploit.AutoKick == true, function(v) S.AntiExploit.AutoKick = v markDirty() end)
end)

-- Announcements: use the game's own UI
page("Announcements", function(p)
	local found = detectAnnouncements()
	local c = card(p)
	label(c, "Which announcement UI to use", 16, true)
	label(c, "Admin Hub can show announcements with the UI your game already has. Auto picks the first one it finds.", 13, false, "muted")
	local options = {
		{ "auto", "Auto", "Use your game's own UI when there is one." },
		{ "custom", "Your own script", "A ModuleScript called AdminHubAnnounce in ServerScriptService that returns function(title, message, seconds, byUserId)." },
		{ "exe", "Exe 6", "Shows in Exe 6's announcement window." },
		{ "global", "Global Message kit", "Uses the GlobalMessageAccess script's messages." },
		{ "remote", "Your game's announcement remote", "Fires your own announcement RemoteEvent to every player, like your admin panel does." },
		{ "adminhub", "Admin Hub banner", "A banner across the top of the screen." },
	}
	for _, o in options do
		local available = o[1] == "auto" or found[o[1]]
		local chosen = (S.Announcements or "auto") == o[1]
		local b = make("TextButton", { Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, Text = "", AutoButtonColor = available, LayoutOrder = nextOrder() }, c)
		paintAs(b, chosen and "chosen" or "soft")
		corner(b, 10)
		padding(b, 10, 12, 10, 12)
		vlist(b, 2)
		label(b, o[2] .. (o[1] ~= "auto" and (available and '  <font color="#12B886">found in this place</font>' or '  <font transparency="0.4">not in this place</font>') or ""), 14, true)
		label(b, o[3], 13, false, "muted")
		if available then
			b.MouseButton1Click:Connect(function()
				S.Announcements = o[1]
				markDirty()
				render()
			end)
		end
	end

	local r = card(p)
	label(r, "Your announcement remote", 16, true)
	label(r, (found.remote and ("Using <b>" .. tostring(found.remote) .. "</b>. ") or "None found yet. ") .. "If your admin panel has its own announcement RemoteEvent, put its path here, then list what it expects in order, from: name, text, userId, title, seconds.", 13, false, "muted")
	local path = input(r, "ReplicatedStorage.AdminSystem.Remotes.BroadcastAnnounce", S.AnnounceRemote or "")
	path.FocusLost:Connect(function()
		local v = path.Text:gsub("^%s+", ""):gsub("%s+$", "")
		if v ~= (S.AnnounceRemote or "") then S.AnnounceRemote = v markDirty() end
	end)
	local args = input(r, "name,text,userId", S.AnnounceArgs or "name,text,userId")
	args.FocusLost:Connect(function()
		local v = args.Text:gsub("%s", "")
		if v == "" then v = "name,text,userId" end
		if v ~= S.AnnounceArgs then S.AnnounceArgs = v markDirty() end
	end)
end)

-- Connect: link the game's own admin system so its commands show on the website
local function scanAdminSystems()
	local hub = installed()
	local found = { others = {}, using = {} }
	local fa = ServerScriptService:FindFirstChild("fatalAdmin")
	if fa and fa:IsA("Script") then
		found.fatalAdmin = { script = fa, connected = string.find(fa.Source, "-- Admin Hub sync", 1, true) ~= nil }
	end
	found.exe = ReplicatedStorage:FindFirstChild("EXE6_STORAGE") ~= nil
	found.template = ServerScriptService:FindFirstChild("AdminHubBridge")
	for _, d in ServerScriptService:GetDescendants() do
		if d:IsA("LuaSourceContainer") and not (hub and d:IsDescendantOf(hub)) then
			local ok, src = pcall(function() return d.Source end)
			if ok and string.find(src, "Bridge.addCommand", 1, true) and d ~= fa then
				table.insert(found.using, d)
			elseif d:IsA("Script") and d ~= fa then
				local n = string.lower(d.Name)
				if (string.find(n, "admin") or string.find(n, "command")) and #found.others < 8 then table.insert(found.others, d) end
			end
		end
	end
	return found
end

page("Connect", function(p)
	local f = scanAdminSystems()
	local c = card(p)
	label(c, "Your admin systems", 16, true)
	label(c, "Connected admin systems show their commands on the website's Commands page, and what your staff do in them shows in Admin Hub's activity.", 13, false, "muted")
	local any = false
	if f.fatalAdmin then
		any = true
		local r = row(c, 34)
		label(r, f.fatalAdmin.connected and '<b>fatalAdmin</b>  <font color="#12B886">connected</font>' or "<b>fatalAdmin</b>  found", 14).Size = UDim2.new(1, -180, 0, 0)
		if not f.fatalAdmin.connected then
			local b = button(r, "Connect fatalAdmin", "primary", 170)
			b.MouseButton1Click:Connect(function()
				local ok, err = pcall(function()
					record("Connect fatalAdmin to Admin Hub", function()
						f.fatalAdmin.script.Source = f.fatalAdmin.script.Source .. "\n" .. EXTRAS.fatalAdmin
					end)
				end)
				say(ok and "fatalAdmin connected. Press Play or publish and its commands appear on the website." or ("Couldn't connect: " .. tostring(err)), ok and "good" or "warn")
				render()
			end)
		end
	end
	if f.exe then
		any = true
		label(c, "<b>Exe 6</b>  found. Announcements open in Exe 6's own window (see the Announcements tab).", 14)
	end
	for _, s in f.using do
		any = true
		local r = row(c, 30)
		label(r, "<b>" .. s.Name .. "</b>  " .. '<font color="#12B886">uses the bridge</font>', 14).Size = UDim2.new(1, -100, 0, 0)
		local o = button(r, "Open", nil, 90)
		o.MouseButton1Click:Connect(function() plugin:OpenScript(s) end)
	end
	if #f.others > 0 then
		label(c, "These look like admin scripts that aren't connected yet:", 13, false, "muted")
		for _, s in f.others do
			any = true
			local r = row(c, 30)
			label(r, (s:GetFullName():gsub("^ServerScriptService%.", "")), 14).Size = UDim2.new(1, -100, 0, 0)
			local o = button(r, "Open", nil, 90)
			o.MouseButton1Click:Connect(function() plugin:OpenScript(s) end)
		end
	end
	if not any then label(c, "No admin system found in ServerScriptService. Admin Hub's own commands work on their own.", 14) end

	local t = card(p)
	label(t, "Connect any other admin system", 16, true)
	label(t, "Add a bridge script with two worked examples, then fill in what your admin system already does. Each command you add becomes a button on the website, with the right fields.", 13, false, "muted")
	local b = button(t, f.template and "Open the bridge script" or "Add a bridge script", "primary")
	b.MouseButton1Click:Connect(function()
		local s = ServerScriptService:FindFirstChild("AdminHubBridge")
		if not s then
			local ok, err = pcall(function()
				record("Add Admin Hub bridge script", function()
					s = Instance.new("Script")
					s.Name = "AdminHubBridge"
					s.Source = EXTRAS.template
					s.Parent = ServerScriptService
				end)
			end)
			if not ok then return say("Couldn't add it: " .. tostring(err), "warn") end
			say("Added ServerScriptService.AdminHubBridge. Fill in the examples, then press Play.", "good")
		end
		plugin:OpenScript(s)
		render()
	end)
	label(t, "Guide and API docs: <b>" .. WEBSITE .. "/docs</b>", 13, false, "muted")
end)

-- Help
page("Help", function(p)
	local c = card(p)
	label(c, "Using Admin Hub", 16, true)
	label(c, "In game, staff type <b>" .. S.Prefix .. "cmds</b> to see their commands, for example <b>" .. S.Prefix .. "kick Name reason</b>, <b>" .. S.Prefix .. "announce message</b> or <b>" .. S.Prefix .. "ban Name 1d reason</b>.\nAnyone can type <b>" .. S.Prefix .. "report Name reason</b>.", 14)
	label(c, "On the web, sign in at <b>" .. WEBSITE .. "</b> to see servers and players, read chat and run every command from your browser.", 14)
	local b = button(c, "Show Admin Hub in Explorer")
	b.MouseButton1Click:Connect(function() local f = installed() if f then Selection:Set({ f }) end end)
	local o = button(c, "Open the Settings script")
	o.MouseButton1Click:Connect(function() local s = settingsScript() if s then plugin:OpenScript(s) end end)
end)

saveBtn.MouseButton1Click:Connect(function()
	local ok, err = pcall(saveSettings, S)
	if ok then
		dirty = false
		saveBtn.Text = "Save changes"
		say("Saved. Changes apply the next time a server starts.", "good")
	else
		say("Couldn't save: " .. tostring(err), "warn")
	end
end)

-- ---------- theme ----------
applyTheme = function()
	readTheme()
	root.BackgroundColor3 = C.bg
	for _, item in themed do
		local inst, role = item[1], item[2]
		if not inst.Parent then continue end
		if role == "text" then inst.TextColor3 = C.text
		elseif role == "muted" then inst.TextColor3 = C.muted
		elseif role == "card" then inst.BackgroundColor3 = C.card
		elseif role == "stroke" then inst.Color = C.border
		elseif role == "line" then inst.BackgroundColor3 = C.border
		elseif role == "soft" then inst.BackgroundColor3 = C.soft
		elseif role == "chosen" then inst.BackgroundColor3 = C.dark and Color3.fromRGB(62, 52, 110) or Color3.fromRGB(232, 225, 255)
		elseif role == "softbtn" then inst.BackgroundColor3 = C.soft inst.TextColor3 = C.text
		elseif role == "input" then inst.BackgroundColor3 = C.soft inst.TextColor3 = C.text inst.PlaceholderColor3 = C.muted
		elseif role == "scroll" then inst.ScrollBarImageColor3 = C.border
		end
	end
	tabBar.BackgroundColor3 = C.card
	footer.BackgroundColor3 = C.card
	tabLine.BackgroundColor3 = C.border
	footLine.BackgroundColor3 = C.border
	body.ScrollBarImageColor3 = C.border
end
settings().Studio.ThemeChanged:Connect(function() render() end)

widget:GetPropertyChangedSignal("Enabled"):Connect(function()
	if widget.Enabled then
		if not dirty then S = loadSettings() end
		render()
	end
end)
ServerScriptService.ChildAdded:Connect(function(c) if c.Name == "AdminHub" and widget.Enabled then S = loadSettings() render() end end)
ServerScriptService.ChildRemoved:Connect(function(c) if c.Name == "AdminHub" and widget.Enabled then render() end end)
HttpService:GetPropertyChangedSignal("HttpEnabled"):Connect(function() if widget.Enabled and currentTab == "Setup" then render() end end)
render()
