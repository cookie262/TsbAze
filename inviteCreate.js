import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  name: 'inviteCreate',
  async execute(invite) {
    const guild = invite.guild;

    try {
      // Update the invite cache
      InviteManager.updateInviteCache(guild.id, invite);

      logger.info(`Invite created: ${invite.code} in guild ${guild.id} by ${invite.inviter?.tag || 'Unknown'}`);

    } catch (error) {
      logger.error('Error handling invite create:', error);
    }
  }
};
