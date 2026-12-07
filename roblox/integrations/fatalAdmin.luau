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
		return { Name = by.name, DisplayName = by.name, UserId = by.userId, FromAdminHub = true }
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
	add("Announce", "Announce (game UI)", "Announcement in the game's own banner", { { key = "text", kind = "text", label = "Message", filter = false }, { key = "style", kind = "choice", label = "Style", options = { "Banner", "Notice" } }, ALL }, function(c, a) return A.Announce(c, a.text, a.style, a.everywhere) end)
	add("Timer", "Timer", "Show a countdown (0 stops it)", { { key = "seconds", kind = "number", label = "Seconds", min = 0, max = 604800, default = 60 }, { key = "label", kind = "text", label = "Label", filter = false }, ALL }, function(c, a) return A.Timer(c, a.seconds, a.label, a.everywhere) end)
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
end)
