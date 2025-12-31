import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Send an announcement to the current channel')
    .setDefaultMemberPermissions(0x8) // Administrator
    .addStringOption(option =>
      option.setName('message')
        .setDescription('The announcement message')
        .setRequired(true)
        .setMaxLength(2000))
    .addStringOption(option =>
      option.setName('title')
        .setDescription('Title for the announcement embed')
        .setRequired(false)
        .setMaxLength(256))
    .addChannelOption(option =>
      option.setName('channel')
        .setDescription('Channel to send the announcement to (defaults to current channel)')
        .setRequired(false))
    .addStringOption(option =>
      option.setName('color')
        .setDescription('Embed color (hex code)')
        .setRequired(false)
        .setMaxLength(7)),

  async execute(interaction) {
    const message = interaction.options.getString('message');
    const title = interaction.options.getString('title') || '📢 Server Announcement';
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const color = interaction.options.getString('color') || '#5865f2';

    try {
      await interaction.deferReply({ ephemeral: true });

      const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(message)
        .setColor(color.startsWith('#') ? parseInt(color.slice(1), 16) : 0x5865f2)
        .setTimestamp()
        .setFooter({ text: `Announced by ${interaction.user.tag}` });

      await channel.send({ embeds: [embed] });

      const resultEmbed = new EmbedBuilder()
        .setTitle('📢 Announcement Sent!')
        .setDescription(`Successfully sent announcement to ${channel}`)
        .addFields(
          { name: '📺 Channel', value: channel.toString(), inline: true }
        )
        .setColor(0x00ff00)
        .setFooter({ text: 'Server Schematic Bot • Announcement complete' });

      await interaction.editReply({
        embeds: [resultEmbed],
      });

      logger.info(`Announcement sent by ${interaction.user.tag} to ${channel.name}`);

    } catch (error) {
      logger.error('Announce command error:', error);
      await interaction.editReply({
        content: '❌ Failed to send announcement. Please try again.',
      });
    }
  },
};
