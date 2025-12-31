import { Events } from 'discord.js';
import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  name: Events.InviteDelete,
  once: false,
  async execute(invite) {
    try {
      await InviteManager.handleInviteDelete(invite);
      logger.info(`Invite deleted: ${invite.code} in guild ${invite.guild.id}`);
    } catch (error) {
      logger.error('Error handling invite delete:', error);
    }
  },
};
