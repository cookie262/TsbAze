import LogManager from '../managers/logManager.js';
import AntiSpamManager from '../managers/antiSpamManager.js';
import AutoModManager from '../managers/autoModManager.js';
import logger from '../utils/logger.js';

export default {
  name: 'messageCreate',
  async execute(message) {
    // Ignore bot messages
    if (message.author.bot) return;

    try {
      // Behavior anomaly detection (simplified)
      const now = Date.now();
      const member = message.member;

      if (member) {
        // Track message rate (simplified - in production use a proper rate limiter)
        const recentMessages = member.user.lastMessageTime || 0;
        const timeDiff = now - recentMessages;

        if (timeDiff < 1000 && message.content.length > 100) { // Rapid long messages
          await LogManager.detectBehaviorAnomaly(message.guild, member, 'rapid_messaging', 'Medium', {
            reason: 'User sending messages too quickly',
            messageCount: 'High',
            timeWindow: '1 second'
          });
        }

        member.user.lastMessageTime = now;
      }

      // Record message for anti-spam monitoring
      AntiSpamManager.recordMessage(message.guild.id, message.author.id, message.channel.id, message.id);

      // Auto-moderation check
      const autoModResult = await AutoModManager.checkContent(message);
      if (autoModResult.violations.length > 0) {
        await AutoModManager.handleViolation(message, autoModResult);
        return; // Don't process further if it violates rules
      }

      // Continue with normal message processing...

    } catch (error) {
      logger.error('Message create event error:', error);
    }
  },
};
