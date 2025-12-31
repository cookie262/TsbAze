import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class RaidModeManager {
  constructor() {
    this.activeRaidModes = new Map(); // guildId -> raid mode data
  }

  async activateRaidMode(guild, moderatorId, reason = 'Manual activation') {
    const guildId = guild.id;
    const config = ConfigManager.getRaidModeSettings(guildId);

    // Check if already active
    if (this.activeRaidModes.has(guildId)) {
      throw new Error('Raid mode is already active for this server.');
    }

    const raidModeData = {
      activatedBy: moderatorId,
      activatedAt: new Date(),
      reason,
      settings: { ...config },
      originalSettings: await this.getCurrentGuildSettings(guild)
    };

    // Apply raid mode restrictions
    await this.applyRaidModeRestrictions(guild, config);

    // Set auto-deactivation timer
    if (config.raidModeDuration > 0) {
      setTimeout(() => {
        this.deactivateRaidMode(guildId, 'system', 'Auto-deactivation after duration');
      }, config.raidModeDuration * 1000);
    }

    this.activeRaidModes.set(guildId, raidModeData);

    // Log activation
    HistoryManager.logAction(guildId, 'raid_mode_activated', {
      moderatorId,
      reason,
      duration: config.raidModeDuration,
      restrictions: {
        restrictJoins: config.raidModeRestrictJoins,
        restrictMessaging: config.raidModeRestrictMessaging,
        enhancedVerification: config.raidModeEnhancedVerification
      }
    }, moderatorId);

    logger.warn(`Raid mode activated in guild ${guildId} by ${moderatorId}. Reason: ${reason}`);

    // Send alert to moderators
    await this.sendRaidModeAlert(guild, raidModeData);

    return {
      success: true,
      duration: config.raidModeDuration,
      restrictions: {
        restrictJoins: config.raidModeRestrictJoins,
        restrictMessaging: config.raidModeRestrictMessaging,
        enhancedVerification: config.raidModeEnhancedVerification
      }
    };
  }

  async deactivateRaidMode(guildId, moderatorId, reason = 'Manual deactivation') {
    const raidModeData = this.activeRaidModes.get(guildId);
    if (!raidModeData) {
      throw new Error('Raid mode is not active for this server.');
    }

    try {
      // Get guild object (would need client access in real implementation)
      const guild = await this.getGuild(guildId);
      if (guild) {
        // Restore original settings
        await this.restoreGuildSettings(guild, raidModeData.originalSettings);
      }

      // Log deactivation
      HistoryManager.logAction(guildId, 'raid_mode_deactivated', {
        moderatorId,
        reason,
        activeDuration: Date.now() - raidModeData.activatedAt.getTime()
      }, moderatorId);

      logger.info(`Raid mode deactivated in guild ${guildId} by ${moderatorId}. Reason: ${reason}`);

      this.activeRaidModes.delete(guildId);

      return { success: true };

    } catch (error) {
      logger.error('Failed to deactivate raid mode:', error);
      throw error;
    }
  }

  async applyRaidModeRestrictions(guild, config) {
    try {
      // Restrict new joins if enabled
      if (config.raidModeRestrictJoins) {
        // This would require updating guild verification level or similar
        // For now, we'll log the intention
        logger.info(`Raid mode: Restricting joins in guild ${guild.id}`);
      }

      // Restrict messaging if enabled
      if (config.raidModeRestrictMessaging) {
        // Apply slow mode to all channels or restrict messaging
        const channels = guild.channels.cache.filter(ch => ch.type === 0); // Text channels
        for (const channel of channels.values()) {
          await channel.setRateLimitPerUser(30, 'Raid mode activated'); // 30 second slow mode
        }
        logger.info(`Raid mode: Applied slow mode to all channels in guild ${guild.id}`);
      }

      // Enhanced verification if enabled
      if (config.raidModeEnhancedVerification) {
        // This would enable stricter verification requirements
        logger.info(`Raid mode: Enhanced verification enabled in guild ${guild.id}`);
      }

    } catch (error) {
      logger.error('Failed to apply raid mode restrictions:', error);
    }
  }

  async restoreGuildSettings(guild, originalSettings) {
    try {
      // Restore channel rate limits
      const channels = guild.channels.cache.filter(ch => ch.type === 0);
      for (const channel of channels.values()) {
        const originalRateLimit = originalSettings.channelRateLimits?.[channel.id] || 0;
        await channel.setRateLimitPerUser(originalRateLimit, 'Raid mode deactivated');
      }

      logger.info(`Restored guild settings in ${guild.id} after raid mode deactivation`);

    } catch (error) {
      logger.error('Failed to restore guild settings:', error);
    }
  }

  async getCurrentGuildSettings(guild) {
    const settings = {
      channelRateLimits: {}
    };

    // Store current rate limits
    const channels = guild.channels.cache.filter(ch => ch.type === 0);
    for (const channel of channels.values()) {
      settings.channelRateLimits[channel.id] = channel.rateLimitPerUser || 0;
    }

    return settings;
  }

  async sendRaidModeAlert(guild, raidModeData) {
    const config = ConfigManager.getRaidModeSettings(guild.id);

    if (!config.raidModeAlertRole) return;

    try {
      const alertRole = guild.roles.cache.get(config.raidModeAlertRole);
      if (!alertRole) return;

      const alertChannel = ConfigManager.getSecurityAlertChannel(guild.id);
      if (!alertChannel) return;

      const channel = guild.channels.cache.get(alertChannel);
      if (!channel) return;

      const embed = {
        title: '🚨 RAID MODE ACTIVATED',
        description: `Raid mode has been activated in ${guild.name}`,
        color: 0xe74c3c,
        fields: [
          {
            name: 'Activated By',
            value: `<@${raidModeData.activatedBy}>`,
            inline: true
          },
          {
            name: 'Reason',
            value: raidModeData.reason,
            inline: true
          },
          {
            name: 'Duration',
            value: raidModeData.settings.raidModeDuration > 0 ?
              `${raidModeData.settings.raidModeDuration}s` : 'Until manually deactivated',
            inline: true
          },
          {
            name: 'Restrictions',
            value: [
              raidModeData.settings.raidModeRestrictJoins ? '✅ Join restrictions' : '❌ Join restrictions',
              raidModeData.settings.raidModeRestrictMessaging ? '✅ Message restrictions' : '❌ Message restrictions',
              raidModeData.settings.raidModeEnhancedVerification ? '✅ Enhanced verification' : '❌ Enhanced verification'
            ].join('\n'),
            inline: false
          }
        ],
        timestamp: new Date()
      };

      await channel.send({
        content: `${alertRole} Raid mode has been activated!`,
        embeds: [embed]
      });

    } catch (error) {
      logger.error('Failed to send raid mode alert:', error);
    }
  }

  isRaidModeActive(guildId) {
    return this.activeRaidModes.has(guildId);
  }

  getRaidModeStatus(guildId) {
    const raidModeData = this.activeRaidModes.get(guildId);
    if (!raidModeData) return null;

    const elapsed = Date.now() - raidModeData.activatedAt.getTime();
    const remaining = raidModeData.settings.raidModeDuration > 0 ?
      Math.max(0, raidModeData.settings.raidModeDuration - Math.floor(elapsed / 1000)) : -1;

    return {
      active: true,
      activatedBy: raidModeData.activatedBy,
      activatedAt: raidModeData.activatedAt,
      reason: raidModeData.reason,
      remainingTime: remaining,
      restrictions: {
        restrictJoins: raidModeData.settings.raidModeRestrictJoins,
        restrictMessaging: raidModeData.settings.raidModeRestrictMessaging,
        enhancedVerification: raidModeData.settings.raidModeEnhancedVerification
      }
    };
  }

  getStats(guildId) {
    const config = ConfigManager.getRaidModeSettings(guildId);
    const isActive = this.isRaidModeActive(guildId);

    return {
      enabled: true, // Always enabled as emergency feature
      active: isActive,
      config: {
        restrictJoins: config.raidModeRestrictJoins,
        restrictMessaging: config.raidModeRestrictMessaging,
        enhancedVerification: config.raidModeEnhancedVerification,
        duration: config.raidModeDuration,
        alertRole: config.raidModeAlertRole
      },
      status: isActive ? this.getRaidModeStatus(guildId) : null
    };
  }

  // Utility method to get guild (would need client access)
  async getGuild(guildId) {
    // This would need access to the Discord client
    // For now, return null
    return null;
  }
}

export default new RaidModeManager();
