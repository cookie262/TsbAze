# Command Consolidation Task

## Objective
Consolidate all command codes from src/commands/ into src/index.js

## Command Files to Process (45 total)
- [x] addowner.js
- [x] announce.js
- [x] audit.js
- [x] backup.js
- [x] blacklist.js
- [x] bulk-create.js
- [x] bulk-delete.js
- [x] clone.js
- [x] configure-anti-raid.js
- [x] configure-blacklist-role.js
- [x] debug-security.js
- [x] dm.js (different export pattern)
- [x] favorites.js
- [x] health.js
- [x] history.js
- [x] invite-leaderboard.js
- [x] invites.js
- [x] lockdown.js
- [x] migrate.js
- [x] nuke.js
- [x] permissions.js
- [x] playerstats.js
- [x] preview.js
- [x] question.js
- [x] raid-mode.js
- [x] reminder.js
- [x] removeowner.js
- [x] report.js
- [x] reset-invites.js
- [x] restore.js
- [x] say.js (different export pattern)
- [x] scrim.js
- [x] set-log-channel.js
- [x] stats.js
- [x] suggestion.js
- [x] sync.js
- [x] task.js
- [x] temp-mute-updated.js
- [x] template.js
- [x] tournament.js
- [x] unlock-all.js
- [x] unlock.js
- [x] validate.js
- [x] warn.js

## Steps
1. Read all command files and understand their structure
2. Inline each command into src/index.js as const commandName = { ... }
3. Register each command with client.commands.set(commandName.data.name, commandName)
4. Remove import statements and adjust for inline code
5. Test the consolidated code

## Progress
- Read 15+ command files
- Identified 2 different export patterns:
  - Most: export default { data, execute }
  - dm.js, say.js: export const data, export async function execute

## Next Steps
- Continue reading remaining command files
- Start inlining commands into src/index.js
- Handle import dependencies
