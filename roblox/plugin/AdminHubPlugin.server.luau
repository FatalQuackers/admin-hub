--[[
	Admin Hub by RUSHED: Studio plugin
	Adds an "Admin Hub" button to the Plugins tab. Click it to install or update
	Admin Hub in the open place and set your game key, group and web connection.
	The plugin copies readable scripts into your game. It never loads code from the internet.
]]

local ServerScriptService = game:GetService("ServerScriptService")
local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local Selection = game:GetService("Selection")

local VERSION = "1.0.0"
local WEBSITE = "fatalquackers.github.io/flare-web-panel"

-- the module's scripts, filled in by the build step
local SOURCES = {} --[[SOURCES]]
local ORDER = { "Main", "Settings", "Core", "Commands", "AntiExploit", "Web", "AdminHubClient" }
local CLASSES = { Main = "Script", AdminHubClient = "LocalScript" }

-- ---------- colours ----------
local ACCENT = Color3.fromRGB(108, 71, 255)
local function theme()
	local t = settings().Studio.Theme
	return {
		bg = t:GetColor(Enum.StudioStyleGuideColor.MainBackground),
		card = t:GetColor(Enum.StudioStyleGuideColor.InputFieldBackground),
		text = t:GetColor(Enum.StudioStyleGuideColor.MainText),
		muted = t:GetColor(Enum.StudioStyleGuideColor.DimmedText),
		border = t:GetColor(Enum.StudioStyleGuideColor.Border),
	}
end

-- ---------- toolbar + window ----------
local toolbar = plugin:CreateToolbar("Admin Hub by RUSHED")
local button = toolbar:CreateButton("AdminHubSetup", "Set up Admin Hub in this place", "", "Admin Hub")
button.ClickableWhenViewportHidden = true

local widget = plugin:CreateDockWidgetPluginGui("AdminHubSetup", DockWidgetPluginGuiInfo.new(
	Enum.InitialDockState.Right, false, false, 340, 560, 300, 420))
widget.Title = "Admin Hub"
widget.Name = "AdminHubSetup"

button.Click:Connect(function()
	widget.Enabled = not widget.Enabled
end)
widget:GetPropertyChangedSignal("Enabled"):Connect(function()
	button:SetActive(widget.Enabled)
end)

-- ---------- helpers ----------
local function record(name: string, fn: () -> ())
	local ok, id = pcall(function()
		return ChangeHistoryService:TryBeginRecording(name)
	end)
	local success, err = pcall(fn)
	if ok and id then
		ChangeHistoryService:FinishRecording(id, success and Enum.FinishRecordingOperation.Commit or Enum.FinishRecordingOperation.Cancel)
	end
	if not success then
		error(err, 0)
	end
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

local function readSetting(pattern: string): string?
	local s = settingsScript()
	return s and string.match(s.Source, pattern)
end

local function writeSetting(pattern: string, replacement: string)
	local s = settingsScript()
	if not s then
		return false
	end
	local new, count = string.gsub(s.Source, pattern, replacement, 1)
	if count == 0 then
		return false
	end
	s.Source = new
	return true
end

local function install()
	for _, name in ORDER do
		if type(SOURCES[name]) ~= "string" then
			error("This copy of the plugin is missing the Admin Hub scripts. Download AdminHubPlugin.rbxmx from the Admin Hub website and put that in your Plugins folder instead.", 0)
		end
	end
	record("Install Admin Hub", function()
		local folder = installed()
		local keepSettings = folder and folder:FindFirstChild("Settings")
		if not folder then
			folder = Instance.new("Folder")
			folder.Name = "AdminHub"
			folder.Parent = ServerScriptService
		end
		for _, name in ORDER do
			if name == "Settings" and keepSettings then
				continue -- updating keeps your settings
			end
			local old = folder:FindFirstChild(name)
			if old then
				old:Destroy()
			end
			local s = Instance.new(CLASSES[name] or "ModuleScript")
			s.Name = name
			s.Source = SOURCES[name]
			s.Parent = folder
		end
		folder:SetAttribute("Version", VERSION)
	end)
end

-- ---------- UI ----------
local root = Instance.new("ScrollingFrame")
root.Size = UDim2.fromScale(1, 1)
root.CanvasSize = UDim2.new()
root.AutomaticCanvasSize = Enum.AutomaticSize.Y
root.ScrollBarThickness = 6
root.BorderSizePixel = 0
root.Parent = widget
local pad = Instance.new("UIPadding")
pad.PaddingTop, pad.PaddingBottom, pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 14), UDim.new(0, 14), UDim.new(0, 14), UDim.new(0, 14)
pad.Parent = root
local layout = Instance.new("UIListLayout")
layout.Padding = UDim.new(0, 10)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = root

local n = 0
local function nextOrder()
	n += 1
	return n
end

local themed = {}
local function text(str: string, size: number, bold: boolean?, muted: boolean?)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.new(1, 0, 0, 0)
	t.AutomaticSize = Enum.AutomaticSize.Y
	t.TextWrapped = true
	t.TextXAlignment = Enum.TextXAlignment.Left
	t.Font = bold and Enum.Font.BuilderSansBold or Enum.Font.BuilderSans
	t.TextSize = size
	t.Text = str
	t.RichText = true
	t.LayoutOrder = nextOrder()
	t.Parent = root
	table.insert(themed, { t, muted and "muted" or "text" })
	return t
end

local function btn(str: string, primary: boolean?)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, 0, 0, 34)
	b.AutoButtonColor = true
	b.Font = Enum.Font.BuilderSansBold
	b.TextSize = 15
	b.Text = str
	b.LayoutOrder = nextOrder()
	b.BackgroundColor3 = primary and ACCENT or Color3.fromRGB(120, 120, 130)
	b.BackgroundTransparency = primary and 0 or 0.75
	b.TextColor3 = Color3.new(1, 1, 1)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 9)
	c.Parent = b
	b.Parent = root
	if not primary then
		table.insert(themed, { b, "text" })
	end
	return b
end

local function input(placeholder: string)
	local box = Instance.new("TextBox")
	box.Size = UDim2.new(1, 0, 0, 32)
	box.ClearTextOnFocus = false
	box.PlaceholderText = placeholder
	box.Text = ""
	box.Font = Enum.Font.Code
	box.TextSize = 14
	box.TextXAlignment = Enum.TextXAlignment.Left
	box.LayoutOrder = nextOrder()
	local p = Instance.new("UIPadding")
	p.PaddingLeft = UDim.new(0, 10)
	p.Parent = box
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 8)
	c.Parent = box
	local s = Instance.new("UIStroke")
	s.Thickness = 1
	s.Parent = box
	box.Parent = root
	table.insert(themed, { box, "input" })
	return box
end

local title = text("<b>Admin Hub</b> <font size=\"13\">by RUSHED</font>", 22, true)
text("Moderate your game from in-game chat and from any browser.", 14, false, true)

local statusLabel = text("", 14)
local installBtn = btn("Install Admin Hub", true)

text("<b>1. Web panel game key</b>", 15)
text("Copy it from " .. WEBSITE .. " after you add your game. Leave it empty to use Admin Hub in game only.", 13, false, true)
local keyBox = input("ah_live_...")
local keySave = btn("Save game key")

text("<b>2. Roles from your group</b>", 15)
text("Optional. Staff roles come from group ranks; change the rank numbers in Settings.", 13, false, true)
local groupBox = input("Group ID, for example 1234567")
local groupSave = btn("Save group")

text("<b>3. Web requests</b>", 15)
text("The web panel needs \"Allow HTTP Requests\". In-game commands work without it.", 13, false, true)
local httpBtn = btn("Allow HTTP requests")

text("<b>More</b>", 15)
local openSettings = btn("Open Settings script")
local showFolder = btn("Show Admin Hub in Explorer")
local message = text("", 13, false, true)

local function applyTheme()
	local c = theme()
	root.BackgroundColor3 = c.bg
	root.ScrollBarImageColor3 = c.border
	for _, item in themed do
		local inst, kind = item[1], item[2]
		if kind == "input" then
			inst.BackgroundColor3 = c.card
			inst.TextColor3 = c.text
			inst.PlaceholderColor3 = c.muted
			inst:FindFirstChildOfClass("UIStroke").Color = c.border
		elseif inst:IsA("TextButton") then
			inst.TextColor3 = c.text
		else
			inst.TextColor3 = kind == "muted" and c.muted or c.text
		end
	end
end
applyTheme()
settings().Studio.ThemeChanged:Connect(applyTheme)

local function say(str: string)
	message.Text = str
end

local function refresh()
	local folder = installed()
	local version = folder and folder:GetAttribute("Version")
	local key = readSetting('GameKey%s*=%s*"([^"]*)"')
	local group = readSetting("GroupId%s*=%s*(%d+)")
	local lines = {}
	table.insert(lines, folder and string.format("✅ Installed (version %s)", tostring(version or "?")) or "⬜ Not installed in this place yet")
	table.insert(lines, (key and key ~= "") and "✅ Game key saved" or "⬜ No game key (in-game only)")
	table.insert(lines, HttpService.HttpEnabled and "✅ HTTP requests allowed" or "⬜ HTTP requests off")
	table.insert(lines, game.GameId ~= 0 and "✅ Place is published" or "⬜ Publish the place to use the web panel")
	statusLabel.Text = table.concat(lines, "\n")
	installBtn.Text = folder and (version == VERSION and "Reinstall Admin Hub" or "Update Admin Hub") or "Install Admin Hub"
	if key and keyBox.Text == "" then
		keyBox.Text = key
	end
	if group and group ~= "0" and groupBox.Text == "" then
		groupBox.Text = group
	end
	for _, b in { keySave, groupSave, openSettings, showFolder } do
		b.Active = folder ~= nil
		b.AutoButtonColor = folder ~= nil
		b.TextTransparency = folder and 0 or 0.5
	end
end

installBtn.MouseButton1Click:Connect(function()
	local wasInstalled = installed() ~= nil
	local ok, err = pcall(install)
	if ok then
		say(wasInstalled and "Updated. Your settings were kept." or "Installed in ServerScriptService > AdminHub. Press Play and type ;cmds in chat.")
	else
		say("Couldn't install: " .. tostring(err) .. "\nIf Studio asked about script injection, allow it and try again.")
	end
	refresh()
end)

keySave.MouseButton1Click:Connect(function()
	if not installed() then
		return say("Install Admin Hub first.")
	end
	local key = string.gsub(keyBox.Text, "%s", "")
	if key ~= "" and not string.match(key, "^[%w_%-]+$") then
		return say("That doesn't look like a game key. Copy it again from the website.")
	end
	local ok = pcall(record, "Admin Hub game key", function()
		writeSetting('GameKey%s*=%s*"[^"]*"', 'GameKey = "' .. key .. '"')
	end)
	say(ok and (key == "" and "Game key removed. Admin Hub will run in game only." or "Game key saved. Publish to connect the web panel.") or "Couldn't save the key.")
	refresh()
end)

groupSave.MouseButton1Click:Connect(function()
	if not installed() then
		return say("Install Admin Hub first.")
	end
	local id = tonumber((string.gsub(groupBox.Text, "%s", ""))) or 0
	if id < 0 or id ~= math.floor(id) then
		return say("Group ID should be a number.")
	end
	local ok = pcall(record, "Admin Hub group", function()
		writeSetting("GroupId%s*=%s*%d+", "GroupId = " .. tostring(id))
	end)
	say(ok and (id == 0 and "Group roles turned off." or "Group saved. Change rank numbers in the Settings script.") or "Couldn't save the group.")
	refresh()
end)

httpBtn.MouseButton1Click:Connect(function()
	local ok = pcall(function()
		HttpService.HttpEnabled = true
	end)
	say(ok and "HTTP requests allowed for this place." or "Turn it on in Home > Game Settings > Security > Allow HTTP Requests.")
	refresh()
end)

openSettings.MouseButton1Click:Connect(function()
	local s = settingsScript()
	if s then
		plugin:OpenScript(s)
	end
end)

showFolder.MouseButton1Click:Connect(function()
	local f = installed()
	if f then
		Selection:Set({ f })
	end
end)

widget:GetPropertyChangedSignal("Enabled"):Connect(refresh)
ServerScriptService.ChildAdded:Connect(refresh)
ServerScriptService.ChildRemoved:Connect(refresh)
HttpService:GetPropertyChangedSignal("HttpEnabled"):Connect(refresh)
refresh()
