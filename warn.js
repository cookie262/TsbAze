import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import ConfigManager from '../managers/configManager.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Issue a warning to a user (Admin/Moderator only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to warn')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for the warning')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('severity')
        .setDescription('Severity level')
        .setRequired(false)
        .addChoices(
          { name: 'Low', value: 'low' },
          { name: 'Medium', value: 'medium' },
          { name: 'High', value: 'high' }
        ))
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Send warning notification silently')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'warn';
    const cooldownSeconds = 5; // 5 seconds cooldown

    // Check cooldown
    if (!interaction.client.cooldowns) interaction.client.cooldowns = new Map();
    const cooldownKey = `${userId}-${command}`;
    const now = Date.now();
    const cooldownEnd = interaction.client.cooldowns.get(cooldownKey);

    if (cooldownEnd && now < cooldownEnd) {
      const remaining = Math.ceil((cooldownEnd - now) / 1000);
      return await interaction.reply({
        content: `Please wait ${remaining} seconds before using this command again.`,
        ephemeral: true
      });
    }

    interaction.client.cooldowns.set(cooldownKey, now + (cooldownSeconds * 1000));

    try {
      await interaction.deferReply({ ephemeral: true });

      const targetUser = interaction.options.getUser('user');
      const reason = interaction.options.getString('reason');
      const severity = interaction.options.getString('severity') || 'medium';
      const silent = interaction.options.getBoolean('silent') || false;
      const guildId = interaction.guild.id;
      const moderatorId = interaction.user.id;

      // Check if punishment system is enabled
      const config = ConfigManager.getPunishmentSettings(guildId);
      if (!config.enabled) {
        return await interaction.editReply({
          content: '❌ Punishment system is not enabled for this server.'
        });
      }

      // Cannot warn yourself
      if (targetUser.id === moderatorId) {
        return await interaction.editReply({
          content: '❌ You cannot warn yourself.'
        });
      }

      // Cannot warn bots
      if (targetUser.bot) {
        return await interaction.editReply({
          content: '❌ You cannot warn bots.'
        });
      }

      // Check if user is in the guild
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) {
        return await interaction.editReply({
          content: '❌ User is not in this server.'
        });
      }

      // Issue the warning (store in history for now - could be extended to a warning system)
      const warningData = {
        targetUserId: targetUser.id,
        moderatorId,
        reason,
        severity,
        timestamp: new Date().toISOString(),
        silent
      };

      HistoryManager.logAction(guildId, 'user_warned', warningData, moderatorId);

      logger.info(`User warned: ${targetUser.username} (${targetUser.id}) in guild ${guildId} by ${interaction.user.username} (${moderatorId}). Reason: ${reason}`);

      // Send DM to user (unless silent)
      if (!silent) {
        try {
          const dmEmbed = new EmbedBuilder()
            .setTitle('⚠️ Warning Issued')
            .setDescription(`You have been warned in **${interaction.guild.name}**`)
            .addFields(
              { name: 'Reason', value: reason, inline: false },
              { name: 'Severity', value: severity.charAt(0).toUpperCase() + severity.slice(1), inline: true },
              { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
            )
            .setColor(severity === 'high' ? 0xe74c3c : severity === 'medium' ? 0xf39c12 : 0xe67e22)
            .setTimestamp();

          await targetUser.send({ embeds: [dmEmbed] });
        } catch (error) {
          logger.warn(`Could not send warning DM to ${targetUser.username}: ${error.message}`);
        }
      }

      // Create success embed
      const embed = new EmbedBuilder()
        .setTitle('⚠️ User Warned')
        .setDescription(`Successfully warned ${targetUser.username}`)
        .addFields(
          { name: 'User', value: `<@${targetUser.id}>`, inline: true },
          { name: 'Moderator', value: `<@${moderatorId}>`, inline: true },
          { name: 'Severity', value: severity.charAt(0).toUpperCase() + severity.slice(1), inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setColor(severity === 'high' ? 0xe74c3c : severity === 'medium' ? 0xf39c12 : 0xe67e22)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Log to security channel if configured
      const securityChannelId = ConfigManager.getSecurityAlertChannel(guildId);
      if (securityChannelId) {
        const securityChannel = interaction.guild.channels.cache.get(securityChannelId);
        if (securityChannel) {
          const logEmbed = new EmbedBuilder()
            .setTitle('⚠️ User Warned')
            .addFields(
              { name: 'User', value: `${targetUser.username} (${targetUser.id})`, inline: true },
              { name: 'Moderator', value: `${interaction.user.username} (${moderatorId})`, inline: true },
              { name: 'Severity', value: severity.charAt(0).toUpperCase() + severity.slice(1), inline: true },
              { name: 'Reason', value: reason, inline: false }
            )
            .setColor(severity === 'high' ? 0xe74c3c : severity === 'medium' ? 0xf39c12 : 0xe67e22)
            .setTimestamp();

          await securityChannel.send({ embeds: [logEmbed] }).catch(() => {});
        }
      }

    } catch (error) {
      logger.error('Warn command error:', error);
      await interaction.editReply({
        content: '❌ An error occurred while processing the warning.',
        ephemeral: true
      });
    }
  }
};
