"""Builds the Roblox files for Admin Hub by RUSHED.

dist/AdminHubPlugin.rbxmx  -> drop into your Studio Plugins folder
dist/AdminHub.rbxmx        -> or drag into ServerScriptService by hand
"""
import os, html

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.join(HERE, "module")
DIST = os.path.join(HERE, "dist")
FILES = {  # name in Studio -> (file, class)
    "Main": ("Main.server.luau", "Script"),
    "Settings": ("Settings.luau", "ModuleScript"),
    "Core": ("Core.luau", "ModuleScript"),
    "Commands": ("Commands.luau", "ModuleScript"),
    "AntiExploit": ("AntiExploit.luau", "ModuleScript"),
    "Web": ("Web.luau", "ModuleScript"),
    "Announce": ("Announce.luau", "ModuleScript"),
    "Bridge": ("Bridge.luau", "ModuleScript"),
    "AdminHubClient": ("AdminHubClient.client.luau", "LocalScript"),
}

def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()

def cdata(src):
    assert "]]>" not in src, "source contains ]]>"
    return "<![CDATA[" + src + "]]>"

ref = 0
def item(cls, name, source=None, children=""):
    global ref
    ref += 1
    props = f'<string name="Name">{html.escape(name)}</string>'
    if source is not None:
        props += f'<ProtectedString name="Source">{cdata(source)}</ProtectedString>'
    return f'<Item class="{cls}" referent="RBX{ref}"><Properties>{props}</Properties>{children}</Item>'

def doc(body):
    return ('<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" '
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
            'xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">'
            + body + "</roblox>")

def long_string(src):
    level = 1
    while ("]" + "=" * level + "]") in src:
        level += 1
    eq = "=" * level
    return f"[{eq}[\n{src}]{eq}]"

def main():
    os.makedirs(DIST, exist_ok=True)
    sources = {name: read(os.path.join(MOD, f)) for name, (f, _) in FILES.items()}

    # model: Folder "AdminHub" with every script
    children = "".join(item(cls, name, sources[name]) for name, (_, cls) in FILES.items())
    with open(os.path.join(DIST, "AdminHub.rbxmx"), "w", encoding="utf-8") as f:
        f.write(doc(item("Folder", "AdminHub", None, children)))

    # plugin: the module's scripts embedded as text
    table = "{\n" + "".join(f"\t{name} = {long_string(src)},\n" for name, src in sources.items()) + "}"
    plugin_src = read(os.path.join(HERE, "plugin", "AdminHubPlugin.server.luau"))
    marker = "{} --[[SOURCES]]"
    assert marker in plugin_src
    plugin_src = plugin_src.replace(marker, table)
    # ready-made connections for admin systems, used by the plugin's Connect tab
    integ = os.path.join(HERE, "integrations")
    extras = {"fatalAdmin": read(os.path.join(integ, "fatalAdmin.luau")), "template": read(os.path.join(integ, "template.server.luau"))}
    extras_table = "{\n" + "".join(f"\t{name} = {long_string(src)},\n" for name, src in extras.items()) + "}"
    assert "{} --[[EXTRAS]]" in plugin_src
    plugin_src = plugin_src.replace("{} --[[EXTRAS]]", extras_table)
    with open(os.path.join(DIST, "AdminHubPlugin.rbxmx"), "w", encoding="utf-8") as f:
        f.write(doc(item("Script", "AdminHubPlugin", plugin_src)))
    with open(os.path.join(DIST, "AdminHubPlugin.luau"), "w", encoding="utf-8") as f:
        f.write(plugin_src)
    print("Built:", ", ".join(sorted(os.listdir(DIST))))

if __name__ == "__main__":
    main()

def build_verify():
    v = os.path.join(HERE, "verify")
    server = item("Script", "VerifyServer", read(os.path.join(v, "VerifyServer.server.luau")))
    client = item("LocalScript", "VerifyClient", read(os.path.join(v, "VerifyClient.client.luau")))
    with open(os.path.join(DIST, "AdminHubVerify.rbxmx"), "w", encoding="utf-8") as f:
        f.write(doc(item("Folder", "AdminHubVerify", None, server + client)))
    print("Built: AdminHubVerify.rbxmx (VerifyServer -> ServerScriptService, VerifyClient -> StarterPlayerScripts)")

build_verify()
