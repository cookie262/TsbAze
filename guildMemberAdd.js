import LogManager from '../managers/logManager.js';
import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  name: 'guildMemberAdd',
  async execute(member) {
    try {
      // Get invite data
      const inviteData = await InviteManager.resolveInviteUsage(member.guild, member);

      // Log member join
      await LogManager.logMemberJoin(member.guild, member, inviteData);

      // Check for identity correlations (simplified)
      // In production, this would analyze join patterns, usernames, etc.
      const recentJoins = member.guild.members.cache
        .filter(m => m.joinedAt && (Date.now() - m.joinedAt.getTime()) < 3600000) // Last hour
        .size;

      if (recentJoins > 10) { // Threshold for correlation analysis
        await LogManager.analyzeIdentityCorrelation(member.guild, member, []);
      }

      logger.info(`Member joined: ${member.user.username} (${member.id})`);
    } catch (error) {
      logger.error('Guild member add event error:', error);
    }
  },
};
