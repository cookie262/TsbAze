import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import WarningManager from '../managers/warningManager.js';
import LogManager from '../managers/logManager.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('temp-mute')
    .setDescription('Temporarily mute a user (Moderator only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to mute')
        .setRequired(true))
    .addIntegerOption(option =>
      option.setName('duration')
        .setDescription('Duration in minutes (max 1440 = 24 hours)')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(1440))
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for the mute')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'temp-mute';
    const cooldownSeconds = 10; // 10 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const targetUser = interaction.options.getUser('user');
    const duration = interaction.options.getInteger('duration');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    // Check if user is trying to mute themselves
    if (targetUser.id === interaction.user.id) {
      return await interaction.reply({
        content: '❌ You cannot mute yourself.',
        ephemeral: true,
      });
    }

    // Check if target is a bot
    if (targetUser.bot) {
      return await interaction.reply({
        content: '❌ You cannot mute bots.',
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      const targetMember = await interaction.guild.members.fetch(targetUser.id);

      // Check if target is an admin/owner
      if (targetMember.permissions.has(PermissionFlagsBits.Administrator)) {
        return await interaction.editReply({
          content: '❌ You cannot mute administrators.',
          ephemeral: true,
        });
      }

      // Check if user is already muted
      if (targetMember.isCommunicationDisabled()) {
        return await interaction.editReply({
          content: '❌ This user is already muted.',
          ephemeral: true,
        });
      }

      // Check bot permissions
      const botMember = interaction.guild.members.me;
      if (!botMember.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return await interaction.editReply({
          content: '❌ I do not have permission to mute members.',
          ephemeral: true,
        });
      }

      // Apply the mute
      const muteDuration = duration * 60 * 1000; // Convert minutes to milliseconds
      await targetMember.timeout(muteDuration, reason);

      // Add warning for tracking
      const warningResult = WarningManager.addWarning(
        interaction.guild.id,
        targetUser.id,
        'mute',
        reason,
        interaction.user.id
      );

      // Log moderation action
      await LogManager.logModeration(interaction.guild, 'temp_mute', interaction.user, targetUser, reason, { duration: muteDuration });

      // Check for risk escalation
      await LogManager.checkRiskEscalation(interaction.guild, targetUser.id);

      // Create embed
      const embed = new EmbedBuilder()
        .setTitle('🔇 User Temporarily Muted')
        .setDescription(`Successfully muted ${targetUser.username} for ${duration} minutes`)
        .addFields(
          { name: '👤 User', value: `<@${targetUser.id}>`, inline: true },
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '⏱️ Duration', value: `${duration} minutes`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
          { name: '🔢 Warning Count', value: `${warningResult.totalWarnings}`, inline: true }
        )
        .setColor(0xe74c3c)
        .setFooter({ text: 'Server Schematic Bot • Moderation' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Send DM to user
      try {
        const dmEmbed = new EmbedBuilder()
          .setTitle('🔇 You Have Been Muted')
          .setDescription(`You have been temporarily muted in **${interaction.guild.name}**`)
          .addFields(
            { name: '🛡️ Moderator', value: interaction.user.username, inline: true },
            { name: '⏱️ Duration', value: `${duration} minutes`, inline: true },
            { name: '📋 Reason', value: reason, inline: false }
          )
          .setColor(0xc0392b)
          .setTimestamp();

        await targetUser.send({ embeds: [dmEmbed] });
      } catch (dmError) {
        logger.warn(`Could not send mute DM to ${targetUser.username}`);
      }

      logger.info(`User ${targetUser.username} temp-muted by ${interaction.user.username} in ${interaction.guild.name} for ${duration} minutes: ${reason}`);

    } catch (error) {
      logger.error('Temp-mute command error:', error);
      await interaction.editReply({
        content: '❌ Failed to mute user.',
        ephemeral: true,
      });
    }
  },
};
