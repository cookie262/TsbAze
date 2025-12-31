import { PermissionsBitField, ChannelType } from 'discord.js';
import { applyPermissions } from '../utils/permissionMapper.js';
import logger from '../utils/logger.js';

class ImportManager {
  static async importServer(guild, exportData, options, channelHandling = 'keep') {
    const summary = { roles: 0, channels: 0, permissions: 0 };

    try {
      // Remove all existing channels if selected
      if (channelHandling === 'remove') {
        await this.removeAllChannels(guild);
      }

      // Import roles if selected
      if (options === 'everything' || options === 'roles' || options === 'keep_old' || options === 'delete_old') {
        await this.importRoles(guild, exportData.roles);
        summary.roles = exportData.roles.length;
      }

      // Import channels if selected
      if (options === 'everything' || options === 'channels' || options === 'keep_old' || options === 'delete_old') {
        await this.importChannels(guild, exportData.channels);
        summary.channels = exportData.channels.length;
      }

      // Apply permissions if selected
      if (options === 'everything' || options === 'permissions' || options === 'keep_old' || options === 'delete_old') {
        await this.applyPermissions(guild, exportData);
        summary.permissions = 1; // Simplified count
      }

      logger.info(`Server import completed for ${guild.name} (${guild.id})`);
      return summary;
    } catch (error) {
      logger.error('Error importing server:', error);
      throw error;
    }
  }

  static async removeAllChannels(guild) {
    const channels = guild.channels.cache.filter(channel => channel.id !== guild.systemChannel?.id);
    for (const channel of channels.values()) {
      try {
        await channel.delete();
        await new Promise(resolve => setTimeout(resolve, 500)); // Rate limit protection
        logger.info(`Deleted channel: ${channel.name}`);
      } catch (error) {
        logger.error(`Error deleting channel ${channel.name}:`, error);
      }
    }
  }

  static async importRoles(guild, rolesData) {
    for (const roleData of rolesData.reverse()) { // Create from lowest to highest
      try {
        const existingRole = guild.roles.cache.find(role => role.name === roleData.name);
        if (existingRole) {
          logger.warn(`Role ${roleData.name} already exists, skipping.`);
          continue;
        }

        const permissions = new PermissionsBitField(roleData.permissions);

        await guild.roles.create({
          name: roleData.name,
          color: roleData.color,
          hoist: roleData.hoist,
          mentionable: roleData.mentionable,
          permissions: permissions,
          position: roleData.position,
        });

        // Add delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
        logger.info(`Created role: ${roleData.name}`);
      } catch (error) {
        logger.error(`Error creating role ${roleData.name}:`, error);
      }
    }
  }

  static async importChannels(guild, channelsData) {
    for (const channelData of channelsData) {
      try {
        if (channelData.type === 4) { // Category
          const category = await guild.channels.create({
            name: channelData.name,
            type: ChannelType.GuildCategory,
            position: channelData.position,
          });

          // Apply permission overwrites to category
          if (channelData.permissionOverwrites && channelData.permissionOverwrites.length > 0) {
            await applyPermissions(category, channelData.permissionOverwrites);
          }

          // Create child channels
          for (const childData of channelData.children || []) {
            await this.createChannel(guild, childData, category.id);
          }

          logger.info(`Created category: ${channelData.name}`);
        } else {
          await this.createChannel(guild, channelData);
        }

        // Add delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error) {
        logger.error(`Error creating channel ${channelData.name}:`, error);
      }
    }
  }

  static async createChannel(guild, channelData, parentId = null) {
    try {
      const existingChannel = guild.channels.cache.find(channel => channel.name === channelData.name);
      if (existingChannel) {
        logger.warn(`Channel ${channelData.name} already exists, updating permissions.`);

        // Update permissions on existing channel
        if (channelData.permissionOverwrites && channelData.permissionOverwrites.length > 0) {
          await applyPermissions(existingChannel, channelData.permissionOverwrites);
        }
        return;
      }

      let channelOptions = {
        name: channelData.name,
        type: channelData.type,
        position: channelData.position,
        parent: parentId,
      };

      if (channelData.type === 2) { // Voice channel
        channelOptions.bitrate = channelData.bitrate;
        channelOptions.userLimit = channelData.userLimit;
      } else if (channelData.type === 15) { // Forum channel
        channelOptions.availableTags = channelData.availableTags;
      }

      const channel = await guild.channels.create(channelOptions);

      // Apply permission overwrites
      if (channelData.permissionOverwrites && channelData.permissionOverwrites.length > 0) {
        await applyPermissions(channel, channelData.permissionOverwrites);
      }

      logger.info(`Created channel: ${channelData.name}`);
    } catch (error) {
      logger.error(`Error creating channel ${channelData.name}:`, error);
      throw error; // Re-throw to prevent silent failures
    }
  }

  static async applyPermissions(guild, exportData) {
    // Apply permissions to all channels based on the exported data
    for (const channelData of exportData.channels) {
      try {
        let channel;
        if (channelData.type === 4) { // Category
          channel = guild.channels.cache.find(ch => ch.name === channelData.name && ch.type === 4);
          if (channel && channelData.permissionOverwrites && channelData.permissionOverwrites.length > 0) {
            await applyPermissions(channel, channelData.permissionOverwrites);
          }

          // Apply to child channels
          for (const childData of channelData.children || []) {
            const childChannel = guild.channels.cache.find(ch => ch.name === childData.name);
            if (childChannel && childData.permissionOverwrites && childData.permissionOverwrites.length > 0) {
              await applyPermissions(childChannel, childData.permissionOverwrites);
            }
          }
        } else {
          channel = guild.channels.cache.find(ch => ch.name === channelData.name);
          if (channel && channelData.permissionOverwrites && channelData.permissionOverwrites.length > 0) {
            await applyPermissions(channel, channelData.permissionOverwrites);
          }
        }

        // Add delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (error) {
        logger.error(`Error applying permissions to channel ${channelData.name}:`, error);
      }
    }
    logger.info('Permissions applied to all channels');
  }
}

export default ImportManager;
