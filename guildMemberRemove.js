import LogManager from '../managers/logManager.js';
import logger from '../utils/logger.js';

export default {
  name: 'guildMemberRemove',
  async execute(member) {
    try {
      // Log member leave
      await LogManager.logMemberLeave(member.guild, member);

      logger.info(`Member left: ${member.user.username} (${member.id})`);
    } catch (error) {
      logger.error('Guild member remove event error:', error);
    }
  },
};
