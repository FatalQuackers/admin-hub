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

add({ name = "announce", aliases = { "m" }, rank = "Moderator", params = { "text" }, help = "Announcement for everyone",
	run = function(ctx)
		if ctx.text == "" then
			return false, "Write a message"
		end
		local filtered = Core.filter(ctx.text, ctx.by.userId)
		if not filtered then
			return false, "Couldn't filter the message"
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
			return false, "Couldn't filter the message"
		end
		Core.sendAll("chat", { name = ctx.by.name, text = filtered })
		Core.event("chat", { userId = ctx.by.userId, name = ctx.by.name, text = filtered, staff = true })
		return true, "Sent to chat"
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
