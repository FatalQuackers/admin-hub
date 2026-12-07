--[[
	Admin Hub by RUSHED: player side
	Shows staff messages, announcements and countdowns, and handles fly when staff turn it on.
	Admin Hub copies this into StarterPlayerScripts for you.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("AdminHub"):WaitForChild("Client")

local ACCENT = Color3.fromRGB(108, 71, 255)
local INK = Color3.fromRGB(22, 24, 39)
local MUTED = Color3.fromRGB(91, 96, 116)
local TONES = { warn = Color3.fromRGB(245, 159, 0), good = Color3.fromRGB(18, 184, 134), info = ACCENT }
local FONT = Enum.Font.BuilderSans
local FONT_BOLD = Enum.Font.BuilderSansBold

-- ---------- screen ----------
local gui = Instance.new("ScreenGui")
gui.Name = "AdminHub"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 2000000000 -- above the game's own UI so staff messages are always seen
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = player:WaitForChild("PlayerGui")

local function corner(parent: Instance, r: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, r)
	c.Parent = parent
end

local function label(parent: Instance, text: string, size: number, bold: boolean, color: Color3)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Font = bold and FONT_BOLD or FONT
	t.TextSize = size
	t.TextColor3 = color
	t.Text = text
	t.TextWrapped = true
	t.TextXAlignment = Enum.TextXAlignment.Left
	t.AutomaticSize = Enum.AutomaticSize.Y
	t.Size = UDim2.new(1, 0, 0, 0)
	t.Parent = parent
	return t
end

-- toasts stack in the top right
local stack = Instance.new("Frame")
stack.Name = "Toasts"
stack.BackgroundTransparency = 1
stack.AnchorPoint = Vector2.new(1, 0)
stack.Position = UDim2.new(1, -16, 0, 64)
stack.Size = UDim2.new(0, 320, 1, -80)
stack.Parent = gui
local stackLayout = Instance.new("UIListLayout")
stackLayout.Padding = UDim.new(0, 8)
stackLayout.HorizontalAlignment = Enum.HorizontalAlignment.Right
stackLayout.SortOrder = Enum.SortOrder.LayoutOrder
stackLayout.Parent = stack

local order = 0
local function toast(title: string, body: string, tone: string?)
	order += 1
	local card = Instance.new("Frame")
	card.LayoutOrder = order
	card.BackgroundColor3 = Color3.new(1, 1, 1)
	card.Size = UDim2.new(1, 0, 0, 0)
	card.AutomaticSize = Enum.AutomaticSize.Y
	card.Parent = stack
	corner(card, 14)
	local stroke = Instance.new("UIStroke")
	stroke.Color = INK
	stroke.Transparency = 0.86
	stroke.Thickness = 1.5
	stroke.Parent = card
	local pad = Instance.new("UIPadding")
	pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 12), UDim.new(0, 12)
	pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 18), UDim.new(0, 14)
	pad.Parent = card
	local stripe = Instance.new("Frame")
	stripe.BackgroundColor3 = TONES[tone or "info"] or ACCENT
	stripe.BorderSizePixel = 0
	stripe.Position = UDim2.new(0, -10, 0, 0)
	stripe.Size = UDim2.new(0, 4, 1, 0)
	stripe.Parent = card
	corner(stripe, 2)
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 2)
	list.SortOrder = Enum.SortOrder.LayoutOrder
	list.Parent = card
	label(card, title, 17, true, INK).LayoutOrder = 1
	if body and body ~= "" then
		label(card, body, 15, false, MUTED).LayoutOrder = 2
	end
	task.delay(6, function()
		TweenService:Create(card, TweenInfo.new(0.25), { BackgroundTransparency = 1 }):Play()
		for _, d in card:GetDescendants() do
			if d:IsA("TextLabel") then
				TweenService:Create(d, TweenInfo.new(0.25), { TextTransparency = 1 }):Play()
			elseif d:IsA("UIStroke") then
				TweenService:Create(d, TweenInfo.new(0.25), { Transparency = 1 }):Play()
			end
		end
		task.wait(0.3)
		card:Destroy()
	end)
end

-- announcement banner across the top
local function banner(title: string, body: string)
	local b = Instance.new("Frame")
	b.AnchorPoint = Vector2.new(0.5, 0)
	b.Position = UDim2.new(0.5, 0, 0, -120)
	b.Size = UDim2.new(0.6, 0, 0, 0)
	b.AutomaticSize = Enum.AutomaticSize.Y
	b.BackgroundColor3 = ACCENT
	b.Parent = gui
	corner(b, 16)
	local limit = Instance.new("UISizeConstraint")
	limit.MaxSize = Vector2.new(720, math.huge)
	limit.MinSize = Vector2.new(280, 0)
	limit.Parent = b
	local pad = Instance.new("UIPadding")
	pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 14), UDim.new(0, 14)
	pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 20), UDim.new(0, 20)
	pad.Parent = b
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 2)
	list.SortOrder = Enum.SortOrder.LayoutOrder
	list.Parent = b
	label(b, title, 15, true, Color3.fromRGB(225, 218, 255)).LayoutOrder = 1
	label(b, body, 20, true, Color3.new(1, 1, 1)).LayoutOrder = 2
	TweenService:Create(b, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Position = UDim2.new(0.5, 0, 0, 56) }):Play()
	task.delay(7, function()
		local t = TweenService:Create(b, TweenInfo.new(0.3), { Position = UDim2.new(0.5, 0, 0, -160) })
		t:Play()
		t.Completed:Wait()
		b:Destroy()
	end)
end

-- countdown in the middle of the screen
local countdownLabel: TextLabel? = nil
local function countdown(seconds: number, text: string)
	if countdownLabel then
		countdownLabel:Destroy()
	end
	local t = Instance.new("TextLabel")
	t.AnchorPoint = Vector2.new(0.5, 0.5)
	t.Position = UDim2.new(0.5, 0, 0.32, 0)
	t.Size = UDim2.new(0, 520, 0, 140)
	t.BackgroundTransparency = 1
	t.Font = FONT_BOLD
	t.TextScaled = true
	t.TextColor3 = Color3.new(1, 1, 1)
	t.TextStrokeTransparency = 0.4
	t.Parent = gui
	countdownLabel = t
	task.spawn(function()
		for n = seconds, 1, -1 do
			if countdownLabel ~= t then
				return
			end
			t.Text = (text ~= "" and (text .. "\n") or "") .. tostring(n)
			t.Size = UDim2.new(0, 560, 0, 160)
			TweenService:Create(t, TweenInfo.new(0.25), { Size = UDim2.new(0, 520, 0, 140) }):Play()
			task.wait(1)
		end
		if countdownLabel == t then
			t.Text = "Go!"
			task.wait(1.2)
			t:Destroy()
		end
	end)
end

-- ---------- fly (only when staff turn it on for you) ----------
local flyConn: RBXScriptConnection? = nil
local function setFly(on: boolean)
	if flyConn then
		flyConn:Disconnect()
		flyConn = nil
	end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not humanoid or not root then
		return
	end
	for _, name in { "AdminHubFlyAttachment", "AdminHubFlyVelocity", "AdminHubFlyAlign" } do
		local old = root:FindFirstChild(name)
		if old then
			old:Destroy()
		end
	end
	humanoid.PlatformStand = false
	if not on then
		return
	end
	local att = Instance.new("Attachment")
	att.Name = "AdminHubFlyAttachment"
	att.Parent = root
	local lv = Instance.new("LinearVelocity")
	lv.Name = "AdminHubFlyVelocity"
	lv.Attachment0 = att
	lv.MaxForce = math.huge
	lv.RelativeTo = Enum.ActuatorRelativeTo.World
	lv.VectorVelocity = Vector3.zero
	lv.Parent = root
	local align = Instance.new("AlignOrientation")
	align.Name = "AdminHubFlyAlign"
	align.Mode = Enum.OrientationAlignmentMode.OneAttachment
	align.Attachment0 = att
	align.MaxTorque = math.huge
	align.Responsiveness = 30
	align.Parent = root
	humanoid.PlatformStand = true
	flyConn = RunService.RenderStepped:Connect(function()
		local cam = workspace.CurrentCamera
		local up = 0
		if UserInputService:IsKeyDown(Enum.KeyCode.Space) then
			up += 1
		end
		if UserInputService:IsKeyDown(Enum.KeyCode.LeftControl) or UserInputService:IsKeyDown(Enum.KeyCode.Q) then
			up -= 1
		end
		lv.VectorVelocity = humanoid.MoveDirection * 60 + Vector3.new(0, up * 40, 0)
		local look = Vector3.new(cam.CFrame.LookVector.X, 0, cam.CFrame.LookVector.Z)
		if look.Magnitude > 0.01 then
			align.CFrame = CFrame.lookAt(Vector3.zero, look.Unit)
		end
	end)
end

player.CharacterAdded:Connect(function()
	task.wait(0.5)
	if player:GetAttribute("AdminHubFly") then
		setFly(true)
	end
end)

-- ---------- your own chat messages ----------
-- Passed to the server so staff commands and chat sharing work with any chat setup.
-- The server checks who you are and your role itself.
local TextChatService = game:GetService("TextChatService")
pcall(function()
	TextChatService.SendingMessage:Connect(function(message: TextChatMessage)
		if message.Text and message.Text ~= "" then
			remote:FireServer("chat", message.Text)
		end
	end)
end)

-- ---------- messages from the server ----------
remote.OnClientEvent:Connect(function(kind, data)
	if kind == "notify" then
		toast(tostring(data.title or ""), tostring(data.body or ""), data.tone)
	elseif kind == "banner" then
		banner(tostring(data.title or "Announcement"), tostring(data.body or ""))
	elseif kind == "countdown" then
		countdown(tonumber(data.seconds) or 10, tostring(data.label or ""))
	elseif kind == "exe-announce" then
		-- show it in Exe 6's announcement window; Exe needs the host to be one of its staff
		local shown = pcall(function()
			local storage = ReplicatedStorage:FindFirstChild("EXE6_STORAGE")
			local auth = storage.events.auth.Auth:InvokeServer("IsAuthorized", data.Host)
			assert(auth, "not Exe staff")
			require(storage.modules.Alerts).PromptAnnounce(data)
		end)
		if not shown then
			banner(tostring(data.Header or "Announcement"), tostring(data.Description or ""))
		end
	elseif kind == "chat" then
		-- a staff message from the website, shown in the chat window (text is already filtered by the server)
		local tcs = game:GetService("TextChatService")
		local channels = tcs:FindFirstChild("TextChannels")
		local general = channels and channels:FindFirstChild("RBXGeneral")
		local who = tostring(data.name or "Staff"):gsub("[<>&]", "")
		local text = tostring(data.text or ""):gsub("[<>&]", "")
		if general and general:IsA("TextChannel") then
			general:DisplaySystemMessage(string.format('<font color="#8B6CFF"><b>[Staff] %s:</b></font> %s', who, text))
		else
			toast("[Staff] " .. who, text, "info")
		end
	elseif kind == "fly" then
		setFly(data == true)
		toast(data and "You can fly" or "Fly is off", data and "Move to fly. Space goes up, Q or Ctrl goes down." or "", "info")
	end
end)
