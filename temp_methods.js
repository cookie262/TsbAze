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
}
