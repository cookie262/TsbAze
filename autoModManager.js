import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class AutoModManager {
  constructor() {
    this.violationCounts = new Map(); // guildId -> userId -> violation count
  }

  checkMessage(message) {
    const { guild, author, content, channel } = message;
    if (!guild || author.bot) return;

    const guildId = guild.id;
    const userId = author.id;
    const config = ConfigManager.getAutoModSettings(guildId);

    if (!config.enabled) return;

    const violations = this.detectViolations(content, config);

    if (violations.length > 0) {
      this.handleViolations(guildId, userId, channel.id, message.id, violations, config);
      return true; // Message should be moderated
    }

    return false;
  }

  detectViolations(content, config) {
    const violations = [];
    const lowerContent = content.toLowerCase();

    // Check banned words
    for (const bannedWord of config.bannedWords) {
      if (lowerContent.includes(bannedWord.toLowerCase())) {
        violations.push({
          type: 'banned_word',
          word: bannedWord,
          severity: 'high'
        });
      }
    }

    // Check banned links
    for (const bannedLink of config.bannedLinks) {
      if (lowerContent.includes(bannedLink.toLowerCase())) {
        violations.push({
          type: 'banned_link',
          link: bannedLink,
          severity: 'high'
        });
      }
    }

    // Check Discord invites
    if (!config.allowInvites) {
      const inviteRegex = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite)\/([a-zA-Z0-9]+)/gi;
      const invites = content.match(inviteRegex);
      if (invites) {
        violations.push({
          type: 'discord_invite',
          invites: invites,
          severity: 'medium'
        });
      }
    }

    // Check for excessive caps
    const capsRatio = (content.match(/[A-Z]/g) || []).length / content.length;
    if (capsRatio > 0.7 && content.length > 10) {
      violations.push({
        type: 'excessive_caps',
        ratio: capsRatio,
        severity: 'low'
      });
    }

    // Check for spam-like patterns (repeated characters)
    const repeatedChars = /(.)\1{4,}/g;
    if (repeatedChars.test(content)) {
      violations.push({
        type: 'repeated_characters',
        severity: 'low'
      });
    }

    return violations;
  }

  handleViolations(guildId, userId, channelId, messageId, violations, config) {
    // Initialize violation count
    if (!this.violationCounts.has(guildId)) {
      this.violationCounts.set(guildId, new Map());
    }
    const guildViolations = this.violationCounts.get(guildId);
    const currentCount = guildViolations.get(userId) || 0;
    guildViolations.set(userId, currentCount + violations.length);

    // Log the violation
    HistoryManager.logAction(guildId, 'auto_mod_violation', {
      userId,
      channelId,
      messageId,
      violations: violations.map(v => ({ type: v.type, severity: v.severity })),
      totalViolations: currentCount + violations.length
    }, userId);

    logger.warn(`Auto-mod violation: User ${userId} in guild ${guildId} triggered ${violations.length} rules`);

    // Determine action based on severity and count
    const highSeverity = violations.filter(v => v.severity === 'high').length;
    const shouldDelete = config.deleteMessages || highSeverity > 0;
    const shouldWarn = config.warnUsers;
    const shouldMute = highSeverity > 0 || currentCount + violations.length >= 3;

    return {
      delete: shouldDelete,
      warn: shouldWarn,
      mute: shouldMute,
      duration: shouldMute ? config.muteDuration : 0,
      violations
    };
  }

  getUserViolationCount(guildId, userId) {
    if (!this.violationCounts.has(guildId)) return 0;
    return this.violationCounts.get(guildId).get(userId) || 0;
  }

  clearUserViolations(guildId, userId) {
    if (this.violationCounts.has(guildId)) {
      this.violationCounts.get(guildId).delete(userId);
    }
  }

  getStats(guildId) {
    const violations = this.violationCounts.get(guildId) || new Map();
    return {
      usersWithViolations: violations.size,
      totalViolations: Array.from(violations.values()).reduce((sum, count) => sum + count, 0)
    };
  }

  // Utility method to add banned words
  addBannedWord(guildId, word) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.bannedWords.includes(word)) {
      config.bannedWords.push(word);
      ConfigManager.setGuildConfig(guildId, 'bannedWords', config.bannedWords);
      return true;
    }
    return false;
  }

  // Utility method to remove banned words
  removeBannedWord(guildId, word) {
    const config = ConfigManager.getGuildConfig(guildId);
    const index = config.bannedWords.indexOf(word);
    if (index > -1) {
      config.bannedWords.splice(index, 1);
      ConfigManager.setGuildConfig(guildId, 'bannedWords', config.bannedWords);
      return true;
    }
    return false;
  }

  // Utility method to add banned links
  addBannedLink(guildId, link) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.bannedLinks.includes(link)) {
      config.bannedLinks.push(link);
      ConfigManager.setGuildConfig(guildId, 'bannedLinks', config.bannedLinks);
      return true;
    }
    return false;
  }

  // Utility method to remove banned links
  removeBannedLink(guildId, link) {
    const config = ConfigManager.getGuildConfig(guildId);
    const index = config.bannedLinks.indexOf(link);
    if (index > -1) {
      config.bannedLinks.splice(index, 1);
      ConfigManager.setGuildConfig(guildId, 'bannedLinks', config.bannedLinks);
      return true;
    }
    return false;
  }
}

export default new AutoModManager();
