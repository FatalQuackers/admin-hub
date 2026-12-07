--!strict
-- Admin Hub Verify: sign in to the Admin Hub website by joining this game.
-- The website shows a 6-letter code. It arrives here through the join link (launch data),
-- or the player types it. This server tells Admin Hub which Roblox account used the code.
-- Roblox itself tells the server who is playing, so nobody can sign in as someone else.

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local API = "https://ddaxsaaqljibhhatyhpz.supabase.co/functions/v1/ah-api/auth/game"
local VERIFY_KEY = script:GetAttribute("VerifyKey") :: string? -- set only in Studio; never shared or committed

local remote = Instance.new("RemoteFunction")
remote.Name = "AdminHubVerify"
remote.Parent = ReplicatedStorage

local tries: { [number]: { number } } = {}

local function clean(code: unknown): string?
	if typeof(code) ~= "string" then return nil end
	local c = string.upper((code :: string):gsub("[^%w]", ""))
	return if #c == 6 then c else nil
end

local function verify(player: Player, raw: unknown): (boolean, string)
	local code = clean(raw)
	if not code then return false, "Codes are 6 letters and numbers." end
	-- at most 5 tries a minute per player
	local now, list = os.clock(), tries[player.UserId] or {}
	local recent = {}
	for _, t in list do if now - t < 60 then table.insert(recent, t) end end
	if #recent >= 5 then return false, "Too many tries. Wait a minute." end
	table.insert(recent, now)
	tries[player.UserId] = recent
	if not VERIFY_KEY or VERIFY_KEY == "" then return false, "This game isn't set up yet." end

	local ok, res = pcall(function()
		return HttpService:RequestAsync({
			Url = API, Method = "POST",
			Headers = { ["Content-Type"] = "application/json", ["x-verify-key"] = VERIFY_KEY :: string },
			Body = HttpService:JSONEncode({ code = code, userId = player.UserId, name = player.Name, display = player.DisplayName }),
		})
	end)
	if not ok then return false, "Couldn't reach Admin Hub. Try again." end
	local okJson, body = pcall(HttpService.JSONDecode, HttpService, (res :: any).Body)
	if not okJson or typeof(body) ~= "table" then return false, "Admin Hub didn't answer properly." end
	return body.ok == true, tostring(body.message or body.error or "Something went wrong.")
end

remote.OnServerInvoke = function(player: Player, code: unknown)
	local ok, msg = verify(player, code)
	return { ok = ok, message = msg }
end

Players.PlayerAdded:Connect(function(player)
	local data = player:GetJoinData()
	local launch = data and data.LaunchData
	if typeof(launch) == "string" and launch ~= "" then
		player:SetAttribute("AutoCode", string.upper(launch):sub(1, 6))
	end
end)

Players.PlayerRemoving:Connect(function(player) tries[player.UserId] = nil end)

-- first run only: tell Admin Hub this game's key (it stores just a hash, and refuses once a key is set)
if VERIFY_KEY and VERIFY_KEY ~= "" then
	task.spawn(pcall, HttpService.RequestAsync, HttpService, {
		Url = string.gsub(API, "/auth/game$", "/auth/verify-setup"), Method = "POST",
		Headers = { ["Content-Type"] = "application/json", ["x-verify-key"] = VERIFY_KEY :: string }, Body = "{}",
	})
end
