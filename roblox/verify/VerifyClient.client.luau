--!strict
-- Admin Hub Verify: the sign-in screen.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("AdminHubVerify") :: RemoteFunction

local ACCENT = Color3.fromRGB(108, 71, 255)
local INK = Color3.fromRGB(22, 24, 39)
local FONT = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Bold)

local gui = Instance.new("ScreenGui")
gui.Name = "AdminHubVerify"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local bg = Instance.new("Frame")
bg.Size = UDim2.fromScale(1, 1)
bg.BackgroundColor3 = Color3.fromRGB(244, 243, 250)
bg.Parent = gui

local card = Instance.new("Frame")
card.AnchorPoint = Vector2.new(0.5, 0.5)
card.Position = UDim2.fromScale(0.5, 0.5)
card.Size = UDim2.new(0, 380, 0, 300)
card.BackgroundColor3 = Color3.new(1, 1, 1)
card.Parent = bg
Instance.new("UICorner", card).CornerRadius = UDim.new(0, 24)
local stroke = Instance.new("UIStroke", card); stroke.Color = Color3.fromRGB(225, 222, 240); stroke.Thickness = 1.5
local sizeLimit = Instance.new("UISizeConstraint", card); sizeLimit.MaxSize = Vector2.new(380, 300)
card.Size = UDim2.new(0.9, 0, 0, 300)

local pad = Instance.new("UIPadding", card)
pad.PaddingTop = UDim.new(0, 26); pad.PaddingBottom = UDim.new(0, 24); pad.PaddingLeft = UDim.new(0, 26); pad.PaddingRight = UDim.new(0, 26)
local list = Instance.new("UIListLayout", card)
list.Padding = UDim.new(0, 12); list.HorizontalAlignment = Enum.HorizontalAlignment.Center; list.SortOrder = Enum.SortOrder.LayoutOrder

local function label(text: string, size: number, color: Color3, order: number, h: number): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1; l.Size = UDim2.new(1, 0, 0, h); l.FontFace = FONT; l.TextSize = size
	l.TextColor3 = color; l.Text = text; l.TextWrapped = true; l.LayoutOrder = order; l.Parent = card
	return l
end

label("Admin Hub", 26, INK, 1, 32)
local sub = label("Type the code from the Admin Hub website.", 15, Color3.fromRGB(100, 102, 125), 2, 40)
sub.FontFace = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Medium)

local box = Instance.new("TextBox")
box.Size = UDim2.new(1, 0, 0, 58); box.LayoutOrder = 3; box.FontFace = FONT; box.TextSize = 30
box.PlaceholderText = "ABC123"; box.Text = ""; box.ClearTextOnFocus = false; box.TextColor3 = ACCENT
box.BackgroundColor3 = Color3.fromRGB(242, 239, 255); box.Parent = card
Instance.new("UICorner", box).CornerRadius = UDim.new(0, 14)

local go = Instance.new("TextButton")
go.Size = UDim2.new(1, 0, 0, 50); go.LayoutOrder = 4; go.FontFace = FONT; go.TextSize = 18
go.Text = "Sign in"; go.TextColor3 = Color3.new(1, 1, 1); go.BackgroundColor3 = ACCENT; go.AutoButtonColor = true; go.Parent = card
Instance.new("UICorner", go).CornerRadius = UDim.new(0, 14)

local status = label("", 14, Color3.fromRGB(100, 102, 125), 5, 36)

local busy = false
local function submit()
	if busy then return end
	busy = true; go.Text = "Checking…"; status.Text = ""
	local ok, res = pcall(function() return remote:InvokeServer(box.Text) end)
	busy = false
	if ok and typeof(res) == "table" and res.ok then
		go.Text = "Signed in ✓"; go.BackgroundColor3 = Color3.fromRGB(34, 160, 90)
		status.TextColor3 = Color3.fromRGB(34, 140, 80); status.Text = res.message
		TweenService:Create(card, TweenInfo.new(0.25, Enum.EasingStyle.Back), { Size = UDim2.new(0.92, 0, 0, 300) }):Play()
	else
		go.Text = "Sign in"
		status.TextColor3 = Color3.fromRGB(200, 60, 70)
		status.Text = if ok and typeof(res) == "table" then res.message else "Something went wrong. Try again."
	end
end
go.Activated:Connect(submit)
box.FocusLost:Connect(function(enter) if enter then submit() end end)

-- code from the website's Join button fills in and sends by itself
local auto = player:GetAttribute("AutoCode")
if not auto then task.wait(1); auto = player:GetAttribute("AutoCode") end
if typeof(auto) == "string" and #auto == 6 then box.Text = auto; submit() end
