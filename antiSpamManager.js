import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class AntiSpamManager {
  constructor() {
    this.messageHistory = new Map(); // guildId -> userId -> message timestamps
    this.userWarnings = new Map(); // guildId -> userId -> warning count
    this.mutedUsers = new Map(); // guildId -> userId -> mute expiry
  }

  recordMessage(guildId, userId, channelId, messageId) {
    const config = ConfigManager.getSpamSettings(guildId);
    if (!config.enabled) return;

    // Check if channel or user role is ignored
    if (config.ignoredChannels.includes(channelId)) return;

    if (!this.messageHistory.has(guildId)) {
      this.messageHistory.set(guildId, new Map());
    }

    const guildHistory = this.messageHistory.get(guildId);
    if (!guildHistory.has(userId)) {
      guildHistory.set(userId, []);
    }

    const userMessages = guildHistory.get(userId);
    const now = Date.now();

    // Add current message timestamp
    userMessages.push(now);

    // Remove messages older than time window
    const cutoff = now - (config.timeWindow * 1000);
    const recentMessages = userMessages.filter(timestamp => timestamp > cutoff);

    guildHistory.set(userId, recentMessages);

    // Check for spam
    if (recentMessages.length >= config.threshold) {
      this.handleSpamDetection(guildId, userId, channelId, recentMessages.length);
    }

    // Clean up old entries periodically
    this.cleanupOldEntries();
  }

  handleSpamDetection(guildId, userId, channelId, messageCount) {
    const config = ConfigManager.getSpamSettings(guildId);

    // Initialize warning count if not exists
    if (!this.userWarnings.has(guildId)) {
      this.userWarnings.set(guildId, new Map());
    }
    const guildWarnings = this.userWarnings.get(guildId);
    const currentWarnings = guildWarnings.get(userId) || 0;

    // Increment warning
    guildWarnings.set(userId, currentWarnings + 1);

    // Log the spam detection
    HistoryManager.logAction(guildId, 'spam_detected', {
      userId,
      channelId,
      messageCount,
      warningCount: currentWarnings + 1,
      threshold: config.threshold,
      timeWindow: config.timeWindow
    }, userId);

    logger.warn(`Spam detected: User ${userId} in guild ${guildId} sent ${messageCount} messages in ${config.timeWindow}s`);

    // Determine action based on warning count
    if (currentWarnings + 1 >= config.warnThreshold) {
      // Apply mute
      this.applyMute(guildId, userId, config.muteDuration);
    } else {
      // Just warn (could send DM or log)
      this.sendWarning(guildId, userId);
    }
  }

  applyMute(guildId, userId, duration) {
    // This would need access to the client to actually mute the user
    // For now, we'll track it and log it
    if (!this.mutedUsers.has(guildId)) {
      this.mutedUsers.set(guildId, new Map());
    }

    const guildMutes = this.mutedUsers.get(guildId);
    const expiry = Date.now() + (duration * 1000);
    guildMutes.set(userId, expiry);

    HistoryManager.logAction(guildId, 'spam_mute_applied', {
      userId,
      duration,
      expiry: new Date(expiry).toISOString()
    }, userId);

    logger.info(`Applied spam mute to user ${userId} in guild ${guildId} for ${duration}s`);
  }

  sendWarning(guildId, userId) {
    // This would send a warning message to the user
    // Implementation depends on having access to the client
    HistoryManager.logAction(guildId, 'spam_warning', {
      userId,
      message: 'Please slow down your messaging to avoid spam detection.'
    }, userId);

    logger.info(`Sent spam warning to user ${userId} in guild ${guildId}`);
  }

  isUserMuted(guildId, userId) {
    if (!this.mutedUsers.has(guildId)) return false;

    const guildMutes = this.mutedUsers.get(guildId);
    const expiry = guildMutes.get(userId);

    if (!expiry) return false;

    if (Date.now() > expiry) {
      // Mute expired, remove it
      guildMutes.delete(userId);
      return false;
    }

    return true;
  }

  getRemainingMuteTime(guildId, userId) {
    if (!this.mutedUsers.has(guildId)) return 0;

    const guildMutes = this.mutedUsers.get(guildId);
    const expiry = guildMutes.get(userId);

    if (!expiry) return 0;

    const remaining = expiry - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
  }

  clearUserWarnings(guildId, userId) {
    if (this.userWarnings.has(guildId)) {
      const guildWarnings = this.userWarnings.get(guildId);
      guildWarnings.delete(userId);
    }
  }

  clearUserMute(guildId, userId) {
    if (this.mutedUsers.has(guildId)) {
      const guildMutes = this.mutedUsers.get(guildId);
      guildMutes.delete(userId);
    }
  }

  cleanupOldEntries() {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    // Clean up message history
    for (const [guildId, guildHistory] of this.messageHistory) {
      for (const [userId, messages] of guildHistory) {
        const recentMessages = messages.filter(timestamp => now - timestamp < maxAge);
        if (recentMessages.length === 0) {
          guildHistory.delete(userId);
        } else {
          guildHistory.set(userId, recentMessages);
        }
      }
      if (guildHistory.size === 0) {
        this.messageHistory.delete(guildId);
      }
    }

    // Clean up expired mutes
    for (const [guildId, guildMutes] of this.mutedUsers) {
      for (const [userId, expiry] of guildMutes) {
        if (now > expiry) {
          guildMutes.delete(userId);
        }
      }
      if (guildMutes.size === 0) {
        this.mutedUsers.delete(guildId);
      }
    }
  }

  getStats(guildId) {
    const messageHistory = this.messageHistory.get(guildId) || new Map();
    const warnings = this.userWarnings.get(guildId) || new Map();
    const mutes = this.mutedUsers.get(guildId) || new Map();

    return {
      trackedUsers: messageHistory.size,
      usersWithWarnings: warnings.size,
      currentlyMuted: mutes.size,
      totalWarnings: Array.from(warnings.values()).reduce((sum, count) => sum + count, 0)
    };
  }
}

export default new AntiSpamManager();
