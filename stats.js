import { SlashCommandBuilder } from 'discord.js';
import UIHandler from '../handlers/uiHandler.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Display comprehensive server statistics')
    .setDefaultMemberPermissions(0x8), // Administrator

  async execute(interaction) {
    try {
      const guild = interaction.guild;

      // Get additional stats
      const channels = guild.channels.cache;
      const textChannels = channels.filter(ch => ch.type === 0);
      const voiceChannels = channels.filter(ch => ch.type === 2);
      const categories = channels.filter(ch => ch.type === 4);

      const roles = guild.roles.cache;
      const managedRoles = roles.filter(role => role.managed);
      const customRoles = roles.filter(role => !role.managed && role.id !== guild.id);

      const emojis = guild.emojis.cache;
      const animatedEmojis = emojis.filter(emoji => emoji.animated);

      const members = await guild.members.fetch();
      const onlineMembers = members.filter(member => member.presence?.status === 'online');
      const bots = members.filter(member => member.user.bot);

      const embed = UIHandler.createStatsEmbed(guild);

      // Add more detailed stats
      embed.addFields(
        { name: '📝 Text Channels', value: textChannels.size.toString(), inline: true },
        { name: '🔊 Voice Channels', value: voiceChannels.size.toString(), inline: true },
        { name: '📁 Categories', value: categories.size.toString(), inline: true },
        { name: '🎭 Custom Roles', value: customRoles.size.toString(), inline: true },
        { name: '🤖 Bots', value: bots.size.toString(), inline: true },
        { name: '😀 Total Emojis', value: emojis.size.toString(), inline: true },
        { name: '📺 Animated Emojis', value: animatedEmojis.size.toString(), inline: true },
        { name: '🟢 Online Members', value: onlineMembers.size.toString(), inline: true }
      );

      // Add activity info if available
      const createdDaysAgo = Math.floor((Date.now() - guild.createdTimestamp) / (1000 * 60 * 60 * 24));
      embed.addFields({ name: '📅 Server Age', value: `${createdDaysAgo} days`, inline: true });

      await interaction.reply({ embeds: [embed] });

    } catch (error) {
      logger.error('Stats command error:', error);
      await interaction.reply({
        content: '❌ Failed to load server statistics.',
        ephemeral: true,
      });
    }
  },
};
