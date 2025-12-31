import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('lockdown')
    .setDescription('Lock the current channel indefinitely')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'lockdown';
    const cooldownSeconds = 60; // 1 minute cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using lockdown again.`,
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      const channel = interaction.channel;
      const guild = interaction.guild;

      // Check if channel can be locked (text or voice)
      if (channel.type !== 0 && channel.type !== 2) {
        return await interaction.editReply({
          content: '❌ This command can only be used in text or voice channels.',
        });
      }

      // Check if channel is already locked
      const currentPerms = channel.permissionsFor(guild.roles.everyone);
      if (!currentPerms.has('SendMessages')) {
        return await interaction.editReply({
          content: '❌ This channel is already locked.',
        });
      }

      // Lock the current channel
      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: false,
        SendMessagesInThreads: false,
      });

      await HistoryManager.logAction(guild.id, 'channel_lockdown_started', `Channel ${channel.name} locked indefinitely`, userId);

      const embed = new EmbedBuilder()
        .setTitle('🔒 Channel Lockdown Activated')
        .setDescription('This channel has been locked indefinitely.')
        .addFields(
          { name: '📺 Channel', value: `<#${channel.id}>`, inline: true },
          { name: '🔓 Unlock Method', value: 'Use `/unlock` command', inline: true }
        )
        .setColor(0xe74c3c)
        .setFooter({ text: 'Server Schematic Bot • Channel lockdown' });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Channel lockdown activated for ${channel.name} (indefinite) in guild ${guild.id} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Channel lockdown command error:', error);
      await interaction.editReply({
        content: '❌ Failed to activate channel lockdown.',
        ephemeral: true,
      });
    }
  },
};
