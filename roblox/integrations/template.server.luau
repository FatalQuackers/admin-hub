--[[
	Admin Hub bridge: connect your own admin system
	Each Bridge.addCommand below adds a button to the Admin Hub website's Commands page.
	Fill in run() with what your admin system already does. Delete the examples you don't need.
	Full guide: https://fatalquackers.github.io/admin-hub/docs/#bridge
]]
local ServerScriptService = game:GetService("ServerScriptService")
local Players = game:GetService("Players")
local Bridge = require(ServerScriptService:WaitForChild("AdminHub"):WaitForChild("Bridge"))

-- Example 1: a command on players
Bridge.addCommand({
	name = "GiveCoins",
	label = "Give coins",
	system = "My Admin",
	help = "Adds coins to players",
	rank = "Admin", -- Trial Moderator, Moderator, Admin, Head Admin or Owner
	params = {
		{ key = "players", kind = "players", label = "Players" },
		{ key = "amount", kind = "number", label = "Coins", min = 1, max = 1000000, default = 100 },
	},
	run = function(by, args) -- by = { userId, name, role } of the staff member on the website
		for _, userId in args.players do
			local player = Players:GetPlayerByUserId(userId)
			if player then
				-- give args.amount coins to player here, the way your admin system does it
			end
		end
		return true, "Gave " .. args.amount .. " coins"
	end,
})

-- Example 2: a command for the whole server, with a pick list
Bridge.addCommand({
	name = "StartEvent",
	label = "Start event",
	system = "My Admin",
	help = "Starts a server event",
	rank = "Moderator",
	params = {
		{ key = "event", kind = "choice", label = "Event", options = { "Double coins", "Meteor shower" } },
		{ key = "minutes", kind = "number", label = "Minutes", min = 1, max = 120, default = 10 },
	},
	run = function(by, args)
		-- start args.event for args.minutes here
		return true, args.event .. " started"
	end,
})

-- When staff use your own panel, call Bridge.log so it shows in Admin Hub's activity:
-- Bridge.log(staffPlayer, "Gave coins", targetPlayer.Name, "500")
