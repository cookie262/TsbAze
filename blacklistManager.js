import ConfigManager from './configManager.js';
import HistoryManager from './historyManager.js';
import logger from '../utils/logger.js';

class BlacklistManager {
  constructor() {
    this.processedMessages = new Set(); // Track processed message IDs to prevent duplicate processing
  }

  // Check if a message contains blacklisted words
  checkMessage(message) {
    const { guild, author, content, id } = message;
    if (!guild || author.bot) return null;

    // Prevent duplicate processing
    if (this.processedMessages.has(id)) return null;
    this.processedMessages.add(id);

    // Clean up old processed messages (keep last 1000)
    if (this.processedMessages.size > 1000) {
      const toDelete = Array.from(this.processedMessages).slice(0, 100);
      toDelete.forEach(msgId => this.processedMessages.delete(msgId));
    }

    const guildId = guild.id;
    const config = ConfigManager.getBlacklistSettings(guildId);

    if (!config.enabled || config.words.length === 0) return null;

    // Check bypass roles
    const member = message.member;
    if (member && this.hasBypassRole(member, config.bypassRoles)) {
      return null;
    }

    const lowerContent = content.toLowerCase();
    const matchedWords = [];

    for (const word of config.words) {
      const lowerWord = word.toLowerCase();
      if (lowerContent.includes(lowerWord)) {
        matchedWords.push(word);
      }
    }

    if (matchedWords.length > 0) {
      return {
        matchedWords,
        shouldDelete: config.autoDelete,
        severity: config.warnSeverity || 'medium'
      };
    }

    return null;
  }

  // Check if user has bypass role
  hasBypassRole(member, bypassRoleIds) {
    if (!bypassRoleIds || bypassRoleIds.length === 0) return false;

    return member.roles.cache.some(role => bypassRoleIds.includes(role.id));
  }

  // Add word to blacklist
  addWord(guildId, word, moderatorId) {
    if (!word || typeof word !== 'string') {
      throw new Error('Invalid word provided');
    }

    const trimmedWord = word.trim().toLowerCase();
    if (!trimmedWord) {
      throw new Error('Word cannot be empty');
    }

    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.blacklistedWords) {
      config.blacklistedWords = [];
    }

    if (config.blacklistedWords.includes(trimmedWord)) {
      throw new Error('Word is already blacklisted');
    }

    config.blacklistedWords.push(trimmedWord);
    ConfigManager.setGuildConfig(guildId, 'blacklistedWords', config.blacklistedWords);

    // Log the action
    HistoryManager.logAction(guildId, 'blacklist_word_added', {
      word: trimmedWord,
      moderatorId
    }, moderatorId);

    logger.info(`Blacklisted word added: "${trimmedWord}" in guild ${guildId} by ${moderatorId}`);

    return trimmedWord;
  }

  // Remove word from blacklist
  removeWord(guildId, word, moderatorId) {
    if (!word || typeof word !== 'string') {
      throw new Error('Invalid word provided');
    }

    const trimmedWord = word.trim().toLowerCase();
    const config = ConfigManager.getGuildConfig(guildId);

    if (!config.blacklistedWords || !config.blacklistedWords.includes(trimmedWord)) {
      throw new Error('Word is not in the blacklist');
    }

    config.blacklistedWords = config.blacklistedWords.filter(w => w !== trimmedWord);
    ConfigManager.setGuildConfig(guildId, 'blacklistedWords', config.blacklistedWords);

    // Log the action
    HistoryManager.logAction(guildId, 'blacklist_word_removed', {
      word: trimmedWord,
      moderatorId
    }, moderatorId);

    logger.info(`Blacklisted word removed: "${trimmedWord}" in guild ${guildId} by ${moderatorId}`);

    return trimmedWord;
  }

  // Get blacklist for guild
  getBlacklist(guildId) {
    const config = ConfigManager.getGuildConfig(guildId);
    return config.blacklistedWords || [];
  }

  // Add bypass role
  addBypassRole(guildId, roleId, moderatorId) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.blacklistBypassRoles) {
      config.blacklistBypassRoles = [];
    }

    if (config.blacklistBypassRoles.includes(roleId)) {
      throw new Error('Role is already in bypass list');
    }

    config.blacklistBypassRoles.push(roleId);
    ConfigManager.setGuildConfig(guildId, 'blacklistBypassRoles', config.blacklistBypassRoles);

    // Log the action
    HistoryManager.logAction(guildId, 'blacklist_bypass_role_added', {
      roleId,
      moderatorId
    }, moderatorId);

    logger.info(`Blacklist bypass role added: ${roleId} in guild ${guildId} by ${moderatorId}`);

    return roleId;
  }

  // Remove bypass role
  removeBypassRole(guildId, roleId, moderatorId) {
    const config = ConfigManager.getGuildConfig(guildId);

    if (!config.blacklistBypassRoles || !config.blacklistBypassRoles.includes(roleId)) {
      throw new Error('Role is not in bypass list');
    }

    config.blacklistBypassRoles = config.blacklistBypassRoles.filter(r => r !== roleId);
    ConfigManager.setGuildConfig(guildId, 'blacklistBypassRoles', config.blacklistBypassRoles);

    // Log the action
    HistoryManager.logAction(guildId, 'blacklist_bypass_role_removed', {
      roleId,
      moderatorId
    }, moderatorId);

    logger.info(`Blacklist bypass role removed: ${roleId} in guild ${guildId} by ${moderatorId}`);

    return roleId;
  }

  // Get bypass roles for guild
  getBypassRoles(guildId) {
    const config = ConfigManager.getGuildConfig(guildId);
    return config.blacklistBypassRoles || [];
  }

  // Update blacklist settings
  updateSettings(guildId, settings, moderatorId) {
    const validSettings = {};

    if (typeof settings.enabled === 'boolean') {
      validSettings.blacklistEnabled = settings.enabled;
    }

    if (typeof settings.autoDelete === 'boolean') {
      validSettings.blacklistAutoDelete = settings.autoDelete;
    }

    if (settings.warnSeverity && ['low', 'medium', 'high'].includes(settings.warnSeverity)) {
      validSettings.blacklistWarnSeverity = settings.warnSeverity;
    }

    if (Object.keys(validSettings).length > 0) {
      for (const [key, value] of Object.entries(validSettings)) {
        ConfigManager.setGuildConfig(guildId, key, value);
      }

      // Log the action
      HistoryManager.logAction(guildId, 'blacklist_settings_updated', {
        settings: validSettings,
        moderatorId
      }, moderatorId);

      logger.info(`Blacklist settings updated in guild ${guildId} by ${moderatorId}:`, validSettings);
    }

    return validSettings;
  }

  // Get statistics
  getStats(guildId) {
    const config = ConfigManager.getBlacklistSettings(guildId);
    return {
      enabled: config.enabled,
      wordCount: config.words.length,
      bypassRoleCount: config.bypassRoles.length,
      autoDelete: config.autoDelete,
      warnSeverity: config.warnSeverity,
      processedMessages: this.processedMessages.size
    };
  }
}

export default new BlacklistManager();
