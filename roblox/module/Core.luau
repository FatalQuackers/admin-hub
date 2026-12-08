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
