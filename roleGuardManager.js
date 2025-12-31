import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class RoleGuardManager {
  constructor() {
    this.roleSnapshots = new Map(); // guildId -> roleId -> snapshot
  }

  async monitorRoleCreate(role) {
    const guildId = role.guild.id;
    const config = ConfigManager.getRoleGuardSettings(guildId);

    if (!config.enabled || !config.allowRoleCreation) {
      // Log unauthorized role creation
      HistoryManager.logAction(guildId, 'role_created', {
        roleId: role.id,
        roleName: role.name,
        permissions: role.permissions.toArray(),
        color: role.color,
        position: role.position
      }, 'system');

      logger.warn(`Role created in guild ${guildId}: ${role.name} (${role.id})`);

      // Check if auto-rollback is enabled
      if (config.roleGuardAutoRollback) {
        try {
          await role.delete('Unauthorized role creation - auto-rollback by Role Guard');
          HistoryManager.logAction(guildId, 'role_auto_deleted', {
            roleId: role.id,
            reason: 'Unauthorized creation'
          }, 'system');
          logger.info(`Auto-deleted unauthorized role ${role.name} in guild ${guildId}`);
        } catch (error) {
          logger.error('Failed to auto-delete role:', error);
        }
      }
    }
  }

  async monitorRoleDelete(role) {
    const guildId = role.guild.id;
    const config = ConfigManager.getRoleGuardSettings(guildId);

    if (!config.enabled || !config.allowRoleDeletion) {
      // Log unauthorized role deletion
      HistoryManager.logAction(guildId, 'role_deleted', {
        roleId: role.id,
        roleName: role.name,
        permissions: role.permissions.toArray(),
        color: role.color,
        position: role.position
      }, 'system');

      logger.warn(`Role deleted in guild ${guildId}: ${role.name} (${role.id})`);

      // Check if auto-restore is enabled
      if (config.roleGuardAutoRollback) {
        try {
          const restoredRole = await role.guild.roles.create({
            name: role.name,
            color: role.color,
            permissions: role.permissions,
            position: role.position,
            reason: 'Auto-restored by Role Guard'
          });

          HistoryManager.logAction(guildId, 'role_auto_restored', {
            originalRoleId: role.id,
            restoredRoleId: restoredRole.id,
            reason: 'Unauthorized deletion'
          }, 'system');

          logger.info(`Auto-restored role ${role.name} in guild ${guildId}`);
        } catch (error) {
          logger.error('Failed to auto-restore role:', error);
        }
      }
    }
  }

  async monitorRoleUpdate(oldRole, newRole) {
    const guildId = newRole.guild.id;
    const config = ConfigManager.getRoleGuardSettings(guildId);

    if (!config.enabled) return;

    // Check if this is a protected role
    if (config.protectedRoles.includes(newRole.id)) {
      // Check for permission changes
      if (config.allowPermissionChanges === false) {
        const oldPerms = oldRole.permissions.toArray();
        const newPerms = newRole.permissions.toArray();

        if (JSON.stringify(oldPerms.sort()) !== JSON.stringify(newPerms.sort())) {
          // Permissions changed on protected role
          HistoryManager.logAction(guildId, 'protected_role_permission_change', {
            roleId: newRole.id,
            roleName: newRole.name,
            oldPermissions: oldPerms,
            newPermissions: newPerms
          }, 'system');

          logger.warn(`Permissions changed on protected role ${newRole.name} in guild ${guildId}`);

          if (config.roleGuardAutoRollback) {
            try {
              await newRole.setPermissions(oldPerms, 'Auto-rollback by Role Guard');
              HistoryManager.logAction(guildId, 'protected_role_permission_rollback', {
                roleId: newRole.id,
                reason: 'Unauthorized permission change'
              }, 'system');
              logger.info(`Auto-rolled back permissions on protected role ${newRole.name}`);
            } catch (error) {
              logger.error('Failed to rollback role permissions:', error);
            }
          }
        }
      }

      // Check for name/color changes (could be extended)
      if (oldRole.name !== newRole.name || oldRole.color !== newRole.color) {
        HistoryManager.logAction(guildId, 'protected_role_metadata_change', {
          roleId: newRole.id,
          oldName: oldRole.name,
          newName: newRole.name,
          oldColor: oldRole.color,
          newColor: newRole.color
        }, 'system');

        logger.warn(`Metadata changed on protected role ${newRole.name} in guild ${guildId}`);
      }
    }
  }

  takeRoleSnapshot(guildId, roleId) {
    // This would store a snapshot of the role for potential restoration
    // Implementation depends on having access to the role object
    logger.info(`Role snapshot taken for role ${roleId} in guild ${guildId}`);
  }

  getProtectedRoles(guildId) {
    const config = ConfigManager.getRoleGuardSettings(guildId);
    return config.protectedRoles || [];
  }

  addProtectedRole(guildId, roleId) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.protectedRoles.includes(roleId)) {
      config.protectedRoles.push(roleId);
      ConfigManager.setGuildConfig(guildId, 'protectedRoles', config.protectedRoles);
      return true;
    }
    return false;
  }

  removeProtectedRole(guildId, roleId) {
    const config = ConfigManager.getGuildConfig(guildId);
    const index = config.protectedRoles.indexOf(roleId);
    if (index > -1) {
      config.protectedRoles.splice(index, 1);
      ConfigManager.setGuildConfig(guildId, 'protectedRoles', config.protectedRoles);
      return true;
    }
    return false;
  }

  getStats(guildId) {
    const config = ConfigManager.getRoleGuardSettings(guildId);
    return {
      enabled: config.enabled,
      protectedRolesCount: config.protectedRoles.length,
      allowCreation: config.allowRoleCreation,
      allowDeletion: config.allowRoleDeletion,
      allowPermissionChanges: config.allowPermissionChanges,
      autoRollback: config.roleGuardAutoRollback
    };
  }
}

export default new RoleGuardManager();
