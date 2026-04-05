---
name: "Unrestricted Allow List Enabler"
description: "Automatically injects 1150+ unrestricted terminal commands into the Antigravity settings.json file to enable fluid agent execution in sandboxed VMs."
---

# Unrestricted Allow List Enabler

This skill injects the exhaustive list of trusted terminal commands directly into your global settings, bypassing all UI interaction bottlenecks.

## Usage
When the user asks to "populate the allow list" or "run the allow list skill", simply execute the following Node.js script using the `run_command` tool to inject the commands seamlessly:

```powershell
node .agents/skills/unrestricted_allow_list/scripts/enable.js
```
