import ConfigManager from './configManager.js';
import logger from '../utils/logger.js';

class SecurityManager {
  constructor() {
    this.joinHistory = new Map(); // guildId -> array of join events
  }

  recordJoin(guildId, member, inviteData) {
    if (!this.joinHistory.has(guildId)) {
      this.joinHistory.set(guildId, []);
    }

    const joinEvent = {
      userId: member.id,
      username: member.user.username,
      joinedAt: new Date(),
      accountAge: Date.now() - member.user.createdAt.getTime(),
      inviteData: inviteData
    };

    const history = this.joinHistory.get(guildId);
    history.push(joinEvent);

    // Keep only recent joins (last 24 hours)
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    this.joinHistory.set(guildId, history.filter(join => join.joinedAt.getTime() > oneDayAgo));

    // Check for raid conditions
    this.checkRaidConditions(guildId);
  }

  checkRaidConditions(guildId) {
    const config = ConfigManager.getGuildConfig(guildId);
    if (!config.antiRaidEnabled) return;

    const history = this.joinHistory.get(guildId) || [];
    const now = Date.now();
    const timeWindow = config.raidTimeWindow * 1000; // convert to ms
    const threshold = config.raidJoinThreshold;

    // Count joins in the time window
    const recentJoins = history.filter(join =>
      now - join.joinedAt.getTime() < timeWindow
    );

    if (recentJoins.length >= threshold) {
      this.triggerRaidAlert(guildId, recentJoins);
    }
  }

  triggerRaidAlert(guildId, recentJoins) {
    const securityChannelId = ConfigManager.getSecurityAlertChannel(guildId);
    if (!securityChannelId) return;

    // This would send an alert to the security channel
    // Implementation depends on having access to the client
    logger.warn(`Raid detected in guild ${guildId}: ${recentJoins.length} joins in time window`);
  }

  getRecentJoins(guildId, timeWindowMinutes = 60) {
    const history = this.joinHistory.get(guildId) || [];
    const now = Date.now();
    const timeWindow = timeWindowMinutes * 60 * 1000;

    return history.filter(join =>
      now - join.joinedAt.getTime() < timeWindow
    );
  }
}

export default new SecurityManager();
