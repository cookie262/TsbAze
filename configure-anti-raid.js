import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ConfigManager from '../managers/configManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('configure-anti-raid')
    .setDescription('Configure anti-raid detection settings (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addBooleanOption(option =>
      option.setName('enabled')
        .setDescription('Enable or disable anti-raid detection')
        .setRequired(false))
    .addIntegerOption(option =>
      option.setName('join_threshold')
        .setDescription('Number of joins to trigger alert (default: 5)')
        .setRequired(false)
        .setMinValue(3)
        .setMaxValue(20))
    .addIntegerOption(option =>
      option.setName('time_window')
        .setDescription('Time window in seconds (default: 60)')
        .setRequired(false)
        .setMinValue(30)
        .setMaxValue(300))
    .addIntegerOption(option =>
      option.setName('alert_cooldown')
        .setDescription('Cooldown between alerts in seconds (default: 300)')
        .setRequired(false)
        .setMinValue(60)
        .setMaxValue(1800)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'configure-anti-raid';
    const cooldownSeconds = 120; // 2 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds / 60} minutes before using this command again.`,
        ephemeral: true,
      });
    }

    const enabled = interaction.options.getBoolean('enabled');
    const joinThreshold = interaction.options.getInteger('join_threshold');
    const timeWindow = interaction.options.getInteger('time_window');
    const alertCooldown = interaction.options.getInteger('alert_cooldown');

    try {
      await interaction.deferReply();

      const guildId = interaction.guild.id;
      let changes = [];

      if (enabled !== null) {
        ConfigManager.setGuildConfig(guildId, 'antiRaidEnabled', enabled);
        changes.push(`Anti-raid ${enabled ? 'enabled' : 'disabled'}`);
      }

      if (joinThreshold !== null) {
        ConfigManager.setGuildConfig(guildId, 'raidJoinThreshold', joinThreshold);
        changes.push(`Join threshold: ${joinThreshold}`);
      }

      if (timeWindow !== null) {
        ConfigManager.setGuildConfig(guildId, 'raidTimeWindow', timeWindow);
        changes.push(`Time window: ${timeWindow}s`);
      }

      if (alertCooldown !== null) {
        ConfigManager.setGuildConfig(guildId, 'raidAlertCooldown', alertCooldown);
        changes.push(`Alert cooldown: ${alertCooldown}s`);
      }

      if (changes.length === 0) {
        // Show current settings
        const config = ConfigManager.getGuildConfig(guildId);
        const embed = new EmbedBuilder()
          .setTitle('🛡️ Current Anti-Raid Settings')
          .setDescription('No changes were made. Here are the current settings:')
          .addFields(
            { name: '🔧 Status', value: config.antiRaidEnabled ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: '👥 Join Threshold', value: `${config.raidJoinThreshold} joins`, inline: true },
            { name: '⏱️ Time Window', value: `${config.raidTimeWindow} seconds`, inline: true },
            { name: '🔔 Alert Cooldown', value: `${config.raidAlertCooldown} seconds`, inline: true }
          )
          .setColor(0x3498db)
          .setFooter({ text: 'Server Schematic Bot • Anti-Raid Configuration' });

        return await interaction.editReply({ embeds: [embed] });
      }

      const embed = new EmbedBuilder()
        .setTitle('🛡️ Anti-Raid Settings Updated')
        .setDescription('The following anti-raid settings have been configured:')
        .addFields(
          { name: '📝 Changes Made', value: changes.join('\n'), inline: false },
          { name: '👮‍♂️ Admin', value: `<@${interaction.user.id}>`, inline: true },
          { name: '🏠 Server', value: interaction.guild.name, inline: true }
        )
        .setColor(0x27ae60)
        .setFooter({ text: 'Server Schematic Bot • Anti-Raid Configuration' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Anti-raid settings configured by ${interaction.user.tag} in ${interaction.guild.name}: ${changes.join(', ')}`);

    } catch (error) {
      logger.error('Configure anti-raid command error:', error);
      await interaction.editReply({
        content: '❌ Failed to configure anti-raid settings.',
        ephemeral: true,
      });
    }
  },
};
