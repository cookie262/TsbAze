import { PermissionFlagsBits } from 'discord.js';
import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class BlacklistRoleManager {
  async getOrCreateBlacklistRole(guild, moderatorId) {
    const guildId = guild.id;
    let blacklistRole = ConfigManager.getBlacklistRole(guildId);

    if (blacklistRole) {
      // Check if the role still exists
      const role = guild.roles.cache.get(blacklistRole);
      if (role) {
        return role;
      }
    }

    // Create new blacklist role
    try {
      const role = await guild.roles.create({
        name: 'Blacklisted',
        color: 0x000000, // Black color
        permissions: [], // No permissions
        reason: 'Automatic blacklist role creation'
      });

      // Set role position to lowest
      await role.setPosition(1);

      // Store the role ID
      ConfigManager.setBlacklistRole(guildId, role.id);

      // Log the action
      HistoryManager.logAction(guildId, 'blacklist_role_created', {
        roleId: role.id,
        roleName: role.name,
        moderatorId
      }, moderatorId);

      logger.info(`Blacklist role created: ${role.name} (${role.id}) in guild ${guildId}`);

      return role;
    } catch (error) {
      logger.error('Failed to create blacklist role:', error);
      throw new Error('Failed to create blacklist role. Please check bot permissions.');
    }
  }

  async assignBlacklistRole(guild, userId, moderatorId) {
    const guildId = guild.id;
    const blacklistRoleId = ConfigManager.getBlacklistRole(guildId);

    if (!blacklistRoleId) {
      throw new Error('Blacklist role not configured. Use /configure-blacklist-role first.');
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      throw new Error('User not found in this server.');
    }

    const blacklistRole = guild.roles.cache.get(blacklistRoleId);
    if (!blacklistRole) {
      throw new Error('Blacklist role no longer exists. Please reconfigure.');
    }

    // Check if user already has the role
    if (member.roles.cache.has(blacklistRoleId)) {
      throw new Error('User is already blacklisted.');
    }

    try {
      // Remove all other roles from the user
      const rolesToRemove = member.roles.cache.filter(role => role.id !== guild.roles.everyone.id);
      if (rolesToRemove.size > 0) {
        await member.roles.remove(rolesToRemove);
        logger.info(`Removed ${rolesToRemove.size} roles from user ${userId} before blacklisting`);
      }

      // Add the blacklist role
      await member.roles.add(blacklistRole);

      // Add to blacklisted users list
      ConfigManager.addBlacklistedUser(guildId, userId);

      // Log the action
      HistoryManager.logAction(guildId, 'user_blacklisted', {
        userId,
        roleId: blacklistRoleId,
        rolesRemoved: rolesToRemove.size,
        moderatorId
      }, moderatorId);

      logger.info(`User ${userId} blacklisted in guild ${guildId} by ${moderatorId} (removed ${rolesToRemove.size} roles)`);

      return blacklistRole;
    } catch (error) {
      logger.error('Failed to assign blacklist role:', error);
      throw new Error('Failed to assign blacklist role. Please check bot permissions.');
    }
  }

  async removeBlacklistRole(guild, userId, moderatorId) {
    const guildId = guild.id;
    const blacklistRoleId = ConfigManager.getBlacklistRole(guildId);

    if (!blacklistRoleId) {
      throw new Error('Blacklist role not configured.');
    }

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) {
      throw new Error('User not found in this server.');
    }

    const blacklistRole = guild.roles.cache.get(blacklistRoleId);
    if (!blacklistRole) {
      throw new Error('Blacklist role no longer exists.');
    }

    // Check if user has the role
    if (!member.roles.cache.has(blacklistRoleId)) {
      throw new Error('User is not blacklisted.');
    }

    try {
      await member.roles.remove(blacklistRole);

      // Remove from blacklisted users list
      ConfigManager.removeBlacklistedUser(guildId, userId);

      // Log the action
      HistoryManager.logAction(guildId, 'user_unblacklisted', {
        userId,
        roleId: blacklistRoleId,
        moderatorId
      }, moderatorId);

      logger.info(`User ${userId} unblacklisted in guild ${guildId} by ${moderatorId}`);

      return blacklistRole;
    } catch (error) {
      logger.error('Failed to remove blacklist role:', error);
      throw new Error('Failed to remove blacklist role. Please check bot permissions.');
    }
  }

  isUserBlacklisted(guildId, userId) {
    const blacklistedUsers = ConfigManager.getBlacklistedUsers(guildId);
    return blacklistedUsers.includes(userId);
  }
}

export default new BlacklistRoleManager();
