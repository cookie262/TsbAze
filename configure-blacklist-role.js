import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import BlacklistRoleManager from '../managers/blacklistRoleManager.js';
import ConfigManager from '../managers/configManager.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('configure-blacklist-role')
    .setDescription('Configure the Blacklist Role with proper permissions and channel access (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'configure-blacklist-role';
    const cooldownSeconds = 10; // 10 seconds cooldown for safety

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
      // Send initial response immediately
      await interaction.reply({
        content: '🔄 Configuring blacklist role... This may take a moment for servers with many channels.',
        ephemeral: true
      });

      const guildId = interaction.guild.id;
      const moderatorId = interaction.user.id;

      // Get or create the blacklist role
      const blacklistRole = await BlacklistRoleManager.getOrCreateBlacklistRole(interaction.guild, moderatorId);

      // Configure role permissions - remove all permissions
      await blacklistRole.setPermissions([]);

      // Configure channel permissions - deny access to all channels
      const channels = interaction.guild.channels.cache;
      let configuredChannels = 0;
      let failedChannels = 0;

      // Process channels in smaller batches with longer delays
      const batchSize = 5; // Smaller batches
      const channelEntries = Array.from(channels.entries());

      for (let i = 0; i < channelEntries.length; i += batchSize) {
        const batch = channelEntries.slice(i, i + batchSize);
        const promises = batch.map(async ([channelId, channel]) => {
          try {
            await channel.permissionOverwrites.create(blacklistRole, {
              ViewChannel: false,
              SendMessages: false,
              ReadMessageHistory: false,
              Connect: false,
              Speak: false,
              UseVAD: false,
            });
            configuredChannels++;
          } catch (error) {
            failedChannels++;
            logger.warn(`Failed to configure permissions for channel ${channel.name}: ${error.message}`);
          }
        });

        await Promise.all(promises);

        // Longer delay between batches
        if (i + batchSize < channelEntries.length) {
          await new Promise(resolve => setTimeout(resolve, 500)); // 500ms delay
        }
      }

      // Update config to store the role ID
      ConfigManager.setBlacklistRole(guildId, blacklistRole.id);

      // Log the action
      HistoryManager.logAction(guildId, 'blacklist_role_configured', {
        roleId: blacklistRole.id,
        roleName: blacklistRole.name,
        channelsConfigured: configuredChannels,
        channelsFailed: failedChannels
      }, moderatorId);

      logger.info(`Blacklist role configured: ${blacklistRole.name} (${blacklistRole.id}) in guild ${guildId} by ${interaction.user.username}`);

      const embed = new EmbedBuilder()
        .setTitle('✅ Blacklist Role Configured')
        .setDescription('The Blacklist Role has been properly configured with restricted permissions.')
        .addFields(
          { name: 'Role', value: `<@&${blacklistRole.id}>`, inline: true },
          { name: 'Permissions', value: '❌ All permissions removed', inline: true },
          { name: 'Channel Access', value: `❌ Denied in ${configuredChannels} channels (${failedChannels} failed)`, inline: true },
          { name: 'Configured By', value: `<@${moderatorId}>`, inline: true }
        )
        .setColor(0x00ff00)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Configure blacklist role command error:', error);
      await interaction.editReply({
        content: '❌ An error occurred while configuring the blacklist role.',
        ephemeral: true
      });
    }
  }
};
