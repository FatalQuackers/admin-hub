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

local VERSION = "1.3.0"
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
