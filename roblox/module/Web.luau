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
