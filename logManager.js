import { EmbedBuilder } from 'discord.js';
import ConfigManager from './configManager.js';
import WarningManager from './warningManager.js';
import HistoryManager from './historyManager.js';
import InviteManager from './inviteManager.js';
import logger from '../utils/logger.js';

class LogManager {
  constructor() {
    this.logTypes = {
      member_join: '👋 Member Join',
      member_leave: '👋 Member Leave',
      moderation: '🛡️ Moderation',
      behavior_anomaly: '🧠 Behavior Anomaly',
      risk_escalation: '⏳ Risk Escalation',
      permission_drift: '🔐 Permission Drift',
      identity_correlation: '🧬 Identity Correlation',
      moderator_behavior: '📊 Moderator Behavior',
      pre_raid_signal: '🚨 Pre-Raid Signal',
      system_decisions: '🧾 System Decisions'
    };

    this.batchBuffers = new Map(); // guildId -> logType -> [entries]
    this.batchTimers = new Map(); // guildId -> logType -> timer
    this.BATCH_INTERVAL = 30000; // 30 seconds
    this.MAX_BATCH_SIZE = 10;
  }

  // Get configured channel for a log type
  getLogChannel(guildId, logType) {
    const config = ConfigManager.getGuildConfig(guildId);
    return config.logChannels?.[logType] || null;
  }

  // Set log channel for a type
  setLogChannel(guildId, logType, channelId) {
    ConfigManager.setGuildConfig(guildId, `logChannels.${logType}`, channelId);
  }

  // Remove log channel for a type
  removeLogChannel(guildId, logType) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (config.logChannels) {
      delete config.logChannels[logType];
      ConfigManager.setGuildConfig(guildId, 'logChannels', config.logChannels);
    }
  }

  // Get all configured log channels for a guild
  getAllLogChannels(guildId) {
    const config = ConfigManager.getGuildConfig(guildId);
    return config.logChannels || {};
  }

  // Send a log entry (with batching for non-critical logs)
  async log(guild, logType, data, options = {}) {
    const { batch = true, priority = 'normal' } = options;

    if (batch && priority === 'normal') {
      this.addToBatch(guild.id, logType, data);
    } else {
      await this.sendLogEmbed(guild, logType, [data]);
    }
  }

  // Add entry to batch buffer
  addToBatch(guildId, logType, data) {
    if (!this.batchBuffers.has(guildId)) {
      this.batchBuffers.set(guildId, new Map());
    }

    const guildBuffers = this.batchBuffers.get(guildId);
    if (!guildBuffers.has(logType)) {
      guildBuffers.set(logType, []);
    }

    const buffer = guildBuffers.get(logType);
    buffer.push(data);

    // Start batch timer if not already running
    if (!this.batchTimers.has(`${guildId}-${logType}`)) {
      this.startBatchTimer(guildId, logType);
    }

    // Send immediately if buffer is full
    if (buffer.length >= this.MAX_BATCH_SIZE) {
      this.flushBatch(guildId, logType);
    }
  }

  // Start batch timer
  startBatchTimer(guildId, logType) {
    const timerKey = `${guildId}-${logType}`;
    const timer = setTimeout(() => {
      this.flushBatch(guildId, logType);
    }, this.BATCH_INTERVAL);

    this.batchTimers.set(timerKey, timer);
  }

  // Flush batch and send logs
  async flushBatch(guildId, logType) {
    const timerKey = `${guildId}-${logType}`;
    if (this.batchTimers.has(timerKey)) {
      clearTimeout(this.batchTimers.get(timerKey));
      this.batchTimers.delete(timerKey);
    }

    const guildBuffers = this.batchBuffers.get(guildId);
    if (!guildBuffers) return;

    const buffer = guildBuffers.get(logType);
    if (!buffer || buffer.length === 0) return;

    const entries = [...buffer];
    buffer.length = 0; // Clear buffer

    try {
      const guild = await this.getGuild(guildId);
      if (guild) {
        await this.sendLogEmbed(guild, logType, entries);
      }
    } catch (error) {
      logger.error(`Error flushing batch for ${logType}:`, error);
    }
  }

  // Send log embed to channel
  async sendLogEmbed(guild, logType, entries) {
    const channelId = this.getLogChannel(guild.id, logType);
    if (!channelId) return;

    const channel = guild.channels.cache.get(channelId);
    if (!channel) {
      logger.warn(`Log channel ${channelId} not found for ${logType} in guild ${guild.id}`);
      return;
    }

    try {
      const embed = this.buildLogEmbed(logType, entries);
      await channel.send({ embeds: [embed] });
    } catch (error) {
      logger.error(`Error sending ${logType} log:`, error);
    }
  }

  // Build embed for log entries
  buildLogEmbed(logType, entries) {
    const embed = new EmbedBuilder()
      .setTitle(`${this.logTypes[logType]} Log`)
      .setColor(this.getLogColor(logType))
      .setTimestamp();

    if (entries.length === 1) {
      // Single entry
      const entry = entries[0];
      embed.setDescription(entry.description || 'Log entry');

      if (entry.fields) {
        entry.fields.forEach(field => {
          embed.addFields(field);
        });
      }

      if (entry.confidence) {
        embed.addFields({
          name: '🔍 Confidence',
          value: entry.confidence,
          inline: true
        });
      }

      if (entry.reason) {
        embed.addFields({
          name: '📋 Reason',
          value: entry.reason,
          inline: false
        });
      }

      if (entry.affectedUsers) {
        embed.addFields({
          name: '👥 Affected Users',
          value: entry.affectedUsers.map(id => `<@${id}>`).join(', '),
          inline: false
        });
      }
    } else {
      // Batched entries
      const descriptions = entries.map((entry, index) =>
        `${index + 1}. ${entry.description || 'Log entry'}`
      );

      embed.setDescription(descriptions.join('\n'));

      // Add summary field
      embed.addFields({
        name: '📊 Summary',
        value: `${entries.length} events batched`,
        inline: true
      });
    }

    return embed;
  }

  // Get color for log type
  getLogColor(logType) {
    const colors = {
      member_join: 0x27ae60,      // Green
      member_leave: 0xe74c3c,     // Red
      moderation: 0x3498db,       // Blue
      behavior_anomaly: 0x9b59b6, // Purple
      risk_escalation: 0xf39c12,  // Orange
      permission_drift: 0xe67e22, // Orange-red
      identity_correlation: 0x1abc9c, // Teal
      moderator_behavior: 0x34495e, // Dark blue-gray
      pre_raid_signal: 0xc0392b,  // Dark red
      system_decisions: 0x95a5a6  // Gray
    };
    return colors[logType] || 0x95a5a6;
  }

  // Get guild object (cache it)
  async getGuild(guildId) {
    // This would need to be implemented to get guild from client
    // For now, return null - will be passed in from calling code
    return null;
  }

  // ===== SPECIFIC LOG TYPE IMPLEMENTATIONS =====

  // Member join log
  async logMemberJoin(guild, member, inviteData = null) {
    const entry = {
      description: `${member.user.username} joined the server`,
      fields: [
        { name: '👤 User', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '📅 Account Age', value: this.formatAccountAge(member.user.createdAt), inline: true },
        { name: '⏰ Joined At', value: `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:F>`, inline: true }
      ]
    };

    if (inviteData?.usedInvite) {
      entry.fields.push({
        name: '🔗 Invite Used',
        value: `Code: ${inviteData.usedInvite.code}${inviteData.usedInvite.creator ? ` by <@${inviteData.usedInvite.creator}>` : ''}`,
        inline: false
      });
    }

    await this.log(guild, 'member_join', entry);
  }

  // Member leave log
  async logMemberLeave(guild, member) {
    const entry = {
      description: `${member.user.username} left the server`,
      fields: [
        { name: '👤 User', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '📅 Joined At', value: `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:F>`, inline: true },
        { name: '⏰ Left At', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
      ]
    };

    await this.log(guild, 'member_leave', entry);
  }

  // Moderation action log
  async logModeration(guild, action, moderator, target, reason = null, details = {}) {
    const entry = {
      description: `${moderator.username} performed ${action} on ${target.username}`,
      fields: [
        { name: '🛡️ Moderator', value: `<@${moderator.id}>`, inline: true },
        { name: '👤 Target', value: `<@${target.id}>`, inline: true },
        { name: '⚡ Action', value: action, inline: true }
      ]
    };

    if (reason) {
      entry.fields.push({ name: '📋 Reason', value: reason, inline: false });
    }

    if (details.duration) {
      entry.fields.push({ name: '⏱️ Duration', value: this.formatDuration(details.duration), inline: true });
    }

    await this.log(guild, 'moderation', entry, { priority: 'high' });
  }

  // Behavior anomaly detection
  async detectBehaviorAnomaly(guild, member, anomalyType, confidence, details) {
    const entry = {
      description: `Behavior anomaly detected for ${member.user.username}`,
      confidence: confidence,
      reason: details.reason,
      affectedUsers: [member.id],
      fields: [
        { name: '👤 User', value: `<@${member.id}>`, inline: true },
        { name: '🔍 Anomaly Type', value: anomalyType, inline: true },
        { name: '📊 Confidence', value: confidence, inline: true }
      ]
    };

    await this.log(guild, 'behavior_anomaly', entry, { priority: 'high' });
  }

  // Risk escalation monitoring
  async checkRiskEscalation(guild, userId) {
    const warnings = WarningManager.getWarnings(guild.id, userId);
    const totalWarnings = WarningManager.getTotalWarnings(guild.id, userId);
    const maxWarns = ConfigManager.getPunishmentSettings(guild.id).maxWarns;

    if (totalWarnings >= maxWarns * 0.7) { // 70% of max warnings
      const entry = {
        description: `User approaching warning limit`,
        confidence: 'High',
        reason: `User has ${totalWarnings}/${maxWarns} warnings`,
        affectedUsers: [userId],
        fields: [
          { name: '👤 User', value: `<@${userId}>`, inline: true },
          { name: '⚠️ Current Warnings', value: `${totalWarnings}/${maxWarns}`, inline: true },
          { name: '📈 Risk Level', value: 'Escalating', inline: true }
        ]
      };

      await this.log(guild, 'risk_escalation', entry, { priority: 'high' });
    }
  }

  // Permission drift detection
  async detectPermissionDrift(guild, changes) {
    const entry = {
      description: `Permission changes detected`,
      confidence: 'Medium',
      reason: 'Silent permission modifications',
      fields: changes.map(change => ({
        name: `🔐 ${change.type}`,
        value: `${change.target}: ${change.oldPerms} → ${change.newPerms}`,
        inline: false
      }))
    };

    await this.log(guild, 'permission_drift', entry, { priority: 'high' });
  }

  // Identity correlation analysis
  async analyzeIdentityCorrelation(guild, member, correlations) {
    const entry = {
      description: `Identity correlations detected for ${member.user.username}`,
      confidence: 'Medium',
      reason: 'Similar join patterns or usernames detected',
      affectedUsers: [member.id, ...correlations.map(c => c.userId)],
      fields: [
        { name: '👤 Primary User', value: `<@${member.id}>`, inline: true },
        { name: '🔗 Correlations Found', value: correlations.length.toString(), inline: true },
        { name: '📊 Similarity Score', value: 'High', inline: true }
      ]
    };

    await this.log(guild, 'identity_correlation', entry);
  }

  // Moderator behavior analytics
  async analyzeModeratorBehavior(guild, moderatorId, period = 7) {
    const history = HistoryManager.getUserActivitySummary(guild.id, moderatorId, period);
    const moderationActions = history.actionsByType.moderation || 0;

    if (moderationActions > 50) { // Threshold for analysis
      const entry = {
        description: `High moderation activity detected`,
        confidence: 'Medium',
        reason: `Moderator performed ${moderationActions} actions in ${period} days`,
        affectedUsers: [moderatorId],
        fields: [
          { name: '🛡️ Moderator', value: `<@${moderatorId}>`, inline: true },
          { name: '⚡ Actions (7d)', value: moderationActions.toString(), inline: true },
          { name: '📊 Pattern', value: 'High Activity', inline: true }
        ]
      };

      await this.log(guild, 'moderator_behavior', entry);
    }
  }

  // Pre-raid signal detection
  async detectPreRaidSignal(guild, signalType, details) {
    const entry = {
      description: `Pre-raid signal detected: ${signalType}`,
      confidence: details.confidence || 'Medium',
      reason: details.reason,
      fields: [
        { name: '🚨 Signal Type', value: signalType, inline: true },
        { name: '📊 Severity', value: details.severity || 'Medium', inline: true },
        { name: '⏰ Detected At', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
      ]
    };

    if (details.metrics) {
      entry.fields.push({
        name: '📈 Metrics',
        value: Object.entries(details.metrics).map(([k, v]) => `${k}: ${v}`).join('\n'),
        inline: false
      });
    }

    await this.log(guild, 'pre_raid_signal', entry, { priority: 'high' });
  }

  // System decisions logging
  async logSystemDecision(guild, decision, context) {
    const entry = {
      description: `System decision: ${decision}`,
      confidence: 'High',
      reason: context.reason,
      fields: [
        { name: '🤖 Decision', value: decision, inline: true },
        { name: '📋 Context', value: context.trigger, inline: true },
        { name: '⚡ Action Taken', value: context.action || 'Logged only', inline: true }
      ]
    };

    if (context.affectedUsers) {
      entry.affectedUsers = context.affectedUsers;
      entry.fields.push({
        name: '👥 Affected Users',
        value: context.affectedUsers.map(id => `<@${id}>`).join(', '),
        inline: false
      });
    }

    await this.log(guild, 'system_decisions', entry);
  }

  // ===== UTILITY METHODS =====

  formatAccountAge(createdAt) {
    const now = new Date();
    const age = now - createdAt;
    const days = Math.floor(age / (1000 * 60 * 60 * 24));
    return `${days} days old`;
  }

  formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  }

  // Cleanup method for graceful shutdown
  cleanup() {
    // Flush all pending batches
    for (const [guildId, guildBuffers] of this.batchBuffers) {
      for (const logType of guildBuffers.keys()) {
        this.flushBatch(guildId, logType);
      }
    }

    // Clear all timers
    for (const timer of this.batchTimers.values()) {
      clearTimeout(timer);
    }

    this.batchBuffers.clear();
    this.batchTimers.clear();
  }
}

export default new LogManager();
