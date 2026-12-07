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
