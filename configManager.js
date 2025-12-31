import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class ConfigManager {
  constructor() {
    this.config = new Map(); // guildId -> config
    this.dataFile = path.join(process.cwd(), 'guild-config.json');
    this.loadConfig();
  }

  loadConfig() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const parsed = JSON.parse(data);
        this.config = new Map(Object.entries(parsed));
        logger.info(`Loaded configuration for ${this.config.size} guilds`);
      }
    } catch (error) {
      logger.error('Error loading config:', error);
    }
  }

  saveConfig() {
    try {
      const data = Object.fromEntries(this.config);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving config:', error);
    }
  }

  getGuildConfig(guildId) {
    return this.config.get(guildId) || this.getDefaultConfig();
  }

  setGuildConfig(guildId, key, value) {
    if (!this.config.has(guildId)) {
      this.config.set(guildId, this.getDefaultConfig());
    }

    const guildConfig = this.config.get(guildId);
    guildConfig[key] = value;
    this.config.set(guildId, guildConfig);
    this.saveConfig();
  }

  getDefaultConfig() {
    return {
      // Logging channels
      joinLogChannel: null,
      leaveLogChannel: null,
      securityAlertChannel: null,

      // Advanced logging channels
      logChannels: {},

      // Anti-raid settings
      antiRaidEnabled: false,
      raidJoinThreshold: 5, // X joins
      raidTimeWindow: 60, // Y seconds
      raidAlertCooldown: 300, // 5 minutes between alerts

      // Auto-actions on raid detection
      autoLockServer: false,
      autoSlowMode: false,
      autoRestrictRole: null,

      // Slow mode settings
      slowModeDuration: 30, // seconds

      // Account age monitoring
      minAccountAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
      newAccountThreshold: 0.7, // 70% new accounts triggers alert

      // Anti-spam settings
      antiSpamEnabled: false,
      spamMessageThreshold: 5, // messages per time window
      spamTimeWindow: 10, // seconds
      spamWarnThreshold: 3, // warnings before mute
      spamMuteDuration: 300, // 5 minutes in seconds
      spamAutoDelete: true,
      spamIgnoredChannels: [], // channel IDs to ignore
      spamIgnoredRoles: [], // role IDs to ignore

      // Auto-moderation settings
      autoModEnabled: false,
      bannedWords: [], // array of banned words/phrases
      bannedLinks: [], // array of banned link patterns
      allowInvites: false, // whether to allow Discord invites
      autoModDelete: true,
      autoModWarn: true,
      autoModMuteDuration: 600, // 10 minutes

      // Role guard settings
      roleGuardEnabled: false,
      protectedRoles: [], // role IDs that cannot be modified
      allowRoleCreation: true,
      allowRoleDeletion: false,
      allowPermissionChanges: false,
      roleGuardAutoRollback: false,

      // Channel guard settings
      channelGuardEnabled: false,
      protectedChannels: [], // channel IDs that cannot be deleted
      allowChannelDeletion: false,
      allowChannelCreation: true,
      channelGuardAutoRestore: false,

      // Verification settings
      verificationEnabled: false,
      verificationType: 'reaction', // 'reaction' or 'captcha'
      verificationChannel: null, // channel for verification
      verificationRole: null, // role to assign after verification
      restrictedRole: null, // temporary role during verification
      verificationTimeout: 3600, // 1 hour in seconds
      verificationAttempts: 3, // max failed attempts

      // Punishment settings
      punishmentEnabled: true,
      maxWarns: 3, // warnings before auto-mute
      defaultMuteDuration: 1800, // 30 minutes
      defaultBanDuration: 86400, // 24 hours (temp ban)
      punishmentEscalation: true,

      // Emergency settings
      raidModeEnabled: false,
      raidModeRestrictJoins: true,
      raidModeRestrictMessaging: false,
      raidModeEnhancedVerification: true,
      raidModeDuration: 3600, // 1 hour default
      raidModeAlertRole: null, // role to ping during raid mode

      // Blacklist settings
      blacklistRoleId: null,
      blacklistedUsers: []
    };
  }

  // Convenience methods
  getJoinLogChannel(guildId) {
    return this.getGuildConfig(guildId).joinLogChannel;
  }

  setJoinLogChannel(guildId, channelId) {
    this.setGuildConfig(guildId, 'joinLogChannel', channelId);
  }

  getLeaveLogChannel(guildId) {
    return this.getGuildConfig(guildId).leaveLogChannel;
  }

  setLeaveLogChannel(guildId, channelId) {
    this.setGuildConfig(guildId, 'leaveLogChannel', channelId);
  }

  getSecurityAlertChannel(guildId) {
    return this.getGuildConfig(guildId).securityAlertChannel;
  }

  setSecurityAlertChannel(guildId, channelId) {
    this.setGuildConfig(guildId, 'securityAlertChannel', channelId);
  }

  isAntiRaidEnabled(guildId) {
    return this.getGuildConfig(guildId).antiRaidEnabled;
  }

  getRaidThreshold(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      joins: config.raidJoinThreshold,
      timeWindow: config.raidTimeWindow
    };
  }

  getRaidAlertCooldown(guildId) {
    return this.getGuildConfig(guildId).raidAlertCooldown;
  }

  getAutoActions(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      lockServer: config.autoLockServer,
      slowMode: config.autoSlowMode,
      restrictRole: config.autoRestrictRole,
      slowModeDuration: config.slowModeDuration
    };
  }

  getAccountAgeSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      minAge: config.minAccountAge,
      newAccountThreshold: config.newAccountThreshold
    };
  }

  // Anti-spam settings
  getSpamSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.antiSpamEnabled,
      threshold: config.spamMessageThreshold,
      timeWindow: config.spamTimeWindow,
      warnThreshold: config.spamWarnThreshold,
      muteDuration: config.spamMuteDuration,
      autoDelete: config.spamAutoDelete,
      ignoredChannels: config.spamIgnoredChannels || [],
      ignoredRoles: config.spamIgnoredRoles || []
    };
  }

  // Auto-moderation settings
  getAutoModSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.autoModEnabled,
      bannedWords: config.bannedWords || [],
      bannedLinks: config.bannedLinks || [],
      allowInvites: config.allowInvites,
      deleteMessages: config.autoModDelete,
      warn: config.autoModWarn,
      muteDuration: config.autoModMuteDuration
    };
  }

  // Role guard settings
  getRoleGuardSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.roleGuardEnabled,
      protectedRoles: config.protectedRoles || [],
      allowCreation: config.allowRoleCreation,
      allowDeletion: config.allowRoleDeletion,
      allowPermissionChanges: config.allowPermissionChanges,
      autoRollback: config.roleGuardAutoRollback
    };
  }

  // Channel guard settings
  getChannelGuardSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.channelGuardEnabled,
      protectedChannels: config.protectedChannels || [],
      allowDeletion: config.allowChannelDeletion,
      allowCreation: config.allowChannelCreation,
      autoRestore: config.channelGuardAutoRestore
    };
  }

  // Verification settings
  getVerificationSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.verificationEnabled,
      type: config.verificationType,
      channel: config.verificationChannel,
      role: config.verificationRole,
      restrictedRole: config.restrictedRole,
      timeout: config.verificationTimeout,
      attempts: config.verificationAttempts
    };
  }

  // Punishment settings
  getPunishmentSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.punishmentEnabled,
      maxWarns: config.maxWarns,
      defaultMuteDuration: config.defaultMuteDuration,
      defaultBanDuration: config.defaultBanDuration,
      escalation: config.punishmentEscalation
    };
  }

  // Raid mode settings
  getRaidModeSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.raidModeEnabled,
      restrictJoins: config.raidModeRestrictJoins,
      restrictMessaging: config.raidModeRestrictMessaging,
      enhancedVerification: config.raidModeEnhancedVerification,
      duration: config.raidModeDuration,
      alertRole: config.raidModeAlertRole
    };
  }

  // Blacklist settings
  getBlacklistSettings(guildId) {
    const config = this.getGuildConfig(guildId);
    return {
      enabled: config.blacklistEnabled || false,
      words: config.blacklistedWords || [],
      bypassRoles: config.blacklistBypassRoles || [],
      autoDelete: config.blacklistAutoDelete || false,
      warnSeverity: config.blacklistWarnSeverity || 'medium',
      roleId: config.blacklistRoleId,
      users: config.blacklistedUsers || []
    };
  }

  getBlacklistRole(guildId) {
    return this.getGuildConfig(guildId).blacklistRoleId;
  }

  setBlacklistRole(guildId, roleId) {
    this.setGuildConfig(guildId, 'blacklistRoleId', roleId);
  }

  getBlacklistedUsers(guildId) {
    return this.getGuildConfig(guildId).blacklistedUsers || [];
  }

  addBlacklistedUser(guildId, userId) {
    const config = this.getGuildConfig(guildId);
    if (!config.blacklistedUsers) config.blacklistedUsers = [];
    if (!config.blacklistedUsers.includes(userId)) {
      config.blacklistedUsers.push(userId);
      this.setGuildConfig(guildId, 'blacklistedUsers', config.blacklistedUsers);
    }
  }

  removeBlacklistedUser(guildId, userId) {
    const config = this.getGuildConfig(guildId);
    if (config.blacklistedUsers) {
      config.blacklistedUsers = config.blacklistedUsers.filter(id => id !== userId);
      this.setGuildConfig(guildId, 'blacklistedUsers', config.blacklistedUsers);
    }
  }

  // Advanced logging channels
  getLogChannels(guildId) {
    return this.getGuildConfig(guildId).logChannels || {};
  }

  setLogChannel(guildId, type, channelId) {
    const config = this.getGuildConfig(guildId);
    config.logChannels = config.logChannels || {};
    config.logChannels[type] = channelId;
    this.setGuildConfig(guildId, 'logChannels', config.logChannels);
  }

  removeLogChannel(guildId, type) {
    const config = this.getGuildConfig(guildId);
    if (config.logChannels) {
      delete config.logChannels[type];
      this.setGuildConfig(guildId, 'logChannels', config.logChannels);
    }
  }
}

export default new ConfigManager();
