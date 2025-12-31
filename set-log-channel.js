import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ConfigManager from '../managers/configManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('set-log-channel')
    .setDescription('Configure advanced logging channels for different log types (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option.setName('log_type')
        .setDescription('Type of logs to configure')
        .setRequired(true)
        .addChoices(
          { name: '👋 Member Join', value: 'member_join' },
          { name: '👋 Member Leave', value: 'member_leave' },
          { name: '🛡️ Moderation', value: 'moderation' },
          { name: '🧠 Behavior Anomaly', value: 'behavior_anomaly' },
          { name: '⏳ Risk Escalation', value: 'risk_escalation' },
          { name: '🔐 Permission Drift', value: 'permission_drift' },
          { name: '🧬 Identity Correlation', value: 'identity_correlation' },
          { name: '📊 Moderator Behavior', value: 'moderator_behavior' },
          { name: '🚨 Pre-Raid Signal', value: 'pre_raid_signal' },
          { name: '🧾 System Decisions', value: 'system_decisions' }
        ))
    .addChannelOption(option =>
      option.setName('channel')
        .setDescription('Channel for these logs (leave empty to disable)')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'set-log-channel';
    const cooldownSeconds = 30; // 30 second cooldown for config changes

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const logType = interaction.options.getString('log_type');
    const channel = interaction.options.getChannel('channel');

    // Validate channel type if provided
    if (channel && channel.type !== 0) { // 0 = text channel
      return await interaction.reply({
        content: `❌ <#${channel.id}> must be a text channel.`,
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      const guildId = interaction.guild.id;

      if (channel) {
        ConfigManager.setLogChannel(guildId, logType, channel.id);
      } else {
        ConfigManager.removeLogChannel(guildId, logType);
      }

      // Get current configuration for display
      const allLogChannels = ConfigManager.getAllLogChannels(guildId);
      const logTypeNames = {
        member_join: '👋 Member Join',
        member_leave: '👋 Member Leave',
        moderation: '🛡️ Moderation',
        behavior_anomaly: '🧠 Behavior Anomaly',
        risk_escalation: '⏳ Risk Escalation',
        permission_drift: '🔐 Permission Drift',
        identity_correlation: '🧬 Identity Correlation',
        moderator_behavior: '📊 Moderator Behavior',
        pre_raid_signal: '🚨 Pre-Raid Signal',
        system_decisions: '🧾 System Decisions'
      };

      const embed = new EmbedBuilder()
        .setTitle('📺 Advanced Log Channel Configuration')
        .setDescription(`Successfully ${channel ? 'set' : 'disabled'} ${logTypeNames[logType]} logs`)
        .addFields(
          { name: '⚙️ Action', value: channel ? `Set to <#${channel.id}>` : 'Disabled', inline: true },
          { name: '👮‍♂️ Admin', value: `<@${interaction.user.id}>`, inline: true },
          { name: '🏠 Server', value: interaction.guild.name, inline: true }
        )
        .setColor(channel ? 0x27ae60 : 0xe74c3c)
        .setFooter({ text: 'Server Schematic Bot • Advanced Logging' })
        .setTimestamp();

      // Show current configuration
      const currentConfig = Object.entries(allLogChannels)
        .map(([type, chanId]) => `${logTypeNames[type] || type}: ${chanId ? `<#${chanId}>` : 'Disabled'}`)
        .join('\n') || 'No log channels configured';

      embed.addFields({
        name: '📋 Current Configuration',
        value: currentConfig,
        inline: false
      });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Advanced log channel configured by ${interaction.user.tag}: ${logType} -> ${channel ? channel.name : 'disabled'}`);

    } catch (error) {
      logger.error('Set log channel command error:', error);
      await interaction.editReply({
        content: '❌ Failed to configure log channel.',
        ephemeral: true,
      });
    }
  },
};
