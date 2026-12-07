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
