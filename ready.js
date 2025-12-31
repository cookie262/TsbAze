import { Events } from 'discord.js';
import logger from '../utils/logger.js';

export default {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    logger.info(`Ready! Logged in as ${client.user.tag}`);
    logger.info(`Bot is in ${client.guilds.cache.size} servers`);

    // Set bot status
    client.user.setPresence({
      activities: [{ name: '/template - Manage server templates', type: 0 }],
      status: 'online',
    });
  },
};
