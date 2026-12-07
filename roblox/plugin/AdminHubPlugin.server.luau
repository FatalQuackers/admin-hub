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

local VERSION = "1.3.2"
local WEBSITE = "fatalquackers.github.io/admin-hub"

-- the module's scripts, filled in by the build step
local SOURCES = {} --[[SOURCES]]
-- ready-made connections for admin systems, filled in by the build step
local EXTRAS = {} --[[EXTRAS]]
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
