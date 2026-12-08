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
