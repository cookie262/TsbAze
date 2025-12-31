import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import ConfigManager from '../managers/configManager.js';
import RaidModeManager from '../managers/raidModeManager.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('raid-mode')
    .setDescription('Activate or deactivate emergency raid mode (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option.setName('action')
        .setDescription('Action to perform')
        .setRequired(true)
        .addChoices(
          { name: 'Activate', value: 'activate' },
          { name: 'Deactivate', value: 'deactivate' },
          { name: 'Status', value: 'status' }
        ))
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for activation (required for activate)')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'raid-mode';
    const cooldownSeconds = 60; // 1 minute cooldown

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

      const action = interaction.options.getString('action');
      const reason = interaction.options.getString('reason') || 'Manual activation';
      const guildId = interaction.guild.id;
      const moderatorId = interaction.user.id;

      if (action === 'activate') {
        if (!reason.trim()) {
          return await interaction.editReply({
            content: '❌ Reason is required when activating raid mode.'
          });
        }

        const result = await RaidModeManager.activateRaidMode(interaction.guild, moderatorId, reason);

        if (!result.success) {
          return await interaction.editReply({
            content: `❌ Failed to activate raid mode: ${result.error || 'Unknown error'}`
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('🚨 RAID MODE ACTIVATED')
          .setDescription('Emergency raid mode has been activated!')
          .addFields(
            { name: 'Activated By', value: `<@${moderatorId}>`, inline: true },
            { name: 'Reason', value: reason, inline: true },
            { name: 'Duration', value: result.duration > 0 ? `${result.duration}s` : 'Until manually deactivated', inline: true },
            { name: 'Join Restrictions', value: result.restrictions.restrictJoins ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: 'Message Restrictions', value: result.restrictions.restrictMessaging ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: 'Enhanced Verification', value: result.restrictions.enhancedVerification ? '✅ Enabled' : '❌ Disabled', inline: true }
          )
          .setColor(0xe74c3c)
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });

      } else if (action === 'deactivate') {
        const result = await RaidModeManager.deactivateRaidMode(guildId, moderatorId, 'Manual deactivation');

        if (!result.success) {
          return await interaction.editReply({
            content: `❌ Failed to deactivate raid mode: ${result.error || 'Unknown error'}`
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('✅ RAID MODE DEACTIVATED')
          .setDescription('Emergency raid mode has been deactivated.')
          .addFields(
            { name: 'Deactivated By', value: `<@${moderatorId}>`, inline: true },
            { name: 'Reason', value: 'Manual deactivation', inline: true }
          )
          .setColor(0x27ae60)
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });

      } else if (action === 'status') {
        const status = RaidModeManager.getRaidModeStatus(guildId);

        if (!status) {
          const embed = new EmbedBuilder()
            .setTitle('🔍 Raid Mode Status')
            .setDescription('Raid mode is currently **INACTIVE**')
            .setColor(0x27ae60)
            .setTimestamp();

          return await interaction.editReply({ embeds: [embed] });
        }

        const embed = new EmbedBuilder()
          .setTitle('🚨 Raid Mode Status')
          .setDescription('Raid mode is currently **ACTIVE**')
          .addFields(
            { name: 'Activated By', value: `<@${status.activatedBy}>`, inline: true },
            { name: 'Activated At', value: `<t:${Math.floor(status.activatedAt.getTime() / 1000)}:F>`, inline: true },
            { name: 'Reason', value: status.reason, inline: false },
            { name: 'Time Remaining', value: status.remainingTime > 0 ? `${status.remainingTime}s` : 'Until manually deactivated', inline: true },
            { name: 'Join Restrictions', value: status.restrictions.restrictJoins ? '✅ Active' : '❌ Inactive', inline: true },
            { name: 'Message Restrictions', value: status.restrictions.restrictMessaging ? '✅ Active' : '❌ Inactive', inline: true },
            { name: 'Enhanced Verification', value: status.restrictions.enhancedVerification ? '✅ Active' : '❌ Inactive', inline: true }
          )
          .setColor(0xe74c3c)
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
      }

    } catch (error) {
      logger.error('Raid-mode command error:', error);
      await interaction.editReply({
        content: '❌ An error occurred while processing the raid mode command.',
        ephemeral: true
      });
    }
  }
};
