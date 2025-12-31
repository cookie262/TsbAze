import LogManager from '../managers/logManager.js';
import logger from '../utils/logger.js';

export default {
  name: 'guildRoleUpdate',
  async execute(oldRole, newRole) {
    try {
      // Check for permission changes
      const oldPermissions = oldRole.permissions.toArray();
      const newPermissions = newRole.permissions.toArray();

      const addedPerms = newPermissions.filter(perm => !oldPermissions.includes(perm));
      const removedPerms = oldPermissions.filter(perm => !newPermissions.includes(perm));

      if (addedPerms.length > 0 || removedPerms.length > 0) {
        const changes = [];

        if (addedPerms.length > 0) {
          changes.push({
            type: 'Permission Added',
            target: `@${oldRole.name}`,
            oldPerms: oldPermissions.join(', ') || 'None',
            newPerms: newPermissions.join(', ')
          });
        }

        if (removedPerms.length > 0) {
          changes.push({
            type: 'Permission Removed',
            target: `@${oldRole.name}`,
            oldPerms: oldPermissions.join(', '),
            newPerms: newPermissions.join(', ') || 'None'
          });
        }

        // Detect high-risk permission escalations
        const highRiskPerms = ['Administrator', 'ManageGuild', 'BanMembers', 'KickMembers'];
        const hasHighRiskChanges = addedPerms.some(perm => highRiskPerms.includes(perm));

        if (hasHighRiskChanges) {
          await LogManager.detectPermissionDrift(newRole.guild, changes);
        }
      }

      // Check for role name changes
      if (oldRole.name !== newRole.name) {
        logger.info(`Role renamed: ${oldRole.name} -> ${newRole.name} in ${newRole.guild.name}`);
      }

    } catch (error) {
      logger.error('Guild role update event error:', error);
    }
  },
};
