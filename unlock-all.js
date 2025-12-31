import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unlock-all')
    .setDescription('Unlock ALL locked channels in the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'unlock-all';
    const cooldownSeconds = 60; // 1 minute cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using unlock-all again.`,
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      const guild = interaction.guild;
      const channels = guild.channels.cache.filter(ch =>
        (ch.type === 0 || ch.type === 2) // Text or voice channels
      );

      let unlockedCount = 0;
      let alreadyUnlockedCount = 0;

      for (const channel of channels.values()) {
        try {
          const currentPerms = channel.permissionsFor(guild.roles.everyone);

          // Check if channel is locked (no SendMessages permission)
          if (!currentPerms.has('SendMessages')) {
            // Unlock the channel by removing the permission overwrite
            await channel.permissionOverwrites.edit(guild.roles.everyone, {
              SendMessages: null,
              SendMessagesInThreads: null,
            });
            unlockedCount++;
            logger.info(`Unlocked channel: ${channel.name} in ${guild.name}`);
          } else {
            alreadyUnlockedCount++;
          }
        } catch (error) {
          logger.warn(`Failed to unlock channel ${channel.name}:`, error);
        }
      }

      await HistoryManager.logAction(guild.id, 'channels_unlocked', `Unlocked ${unlockedCount} channels`, userId);

      const embed = new EmbedBuilder()
        .setTitle('🔓 Channels Unlocked')
        .setDescription('All locked channels have been unlocked.')
        .addFields(
          { name: '🔓 Channels Unlocked', value: unlockedCount.toString(), inline: true },
          { name: '✅ Already Unlocked', value: alreadyUnlockedCount.toString(), inline: true },
          { name: '📊 Total Channels', value: channels.size.toString(), inline: true }
        )
        .setColor(0x27ae60)
        .setFooter({ text: 'Server Schematic Bot • Channel unlock' });

      // Add warning if no channels were unlocked
      if (unlockedCount === 0) {
        embed.addFields({
          name: 'ℹ️ Status',
          value: 'No locked channels were found. All channels appear to be unlocked already.',
          inline: false
        });
        embed.setColor(0x3498db);
      }

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Unlocked ${unlockedCount} channels in guild ${guild.id} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Unlock-all command error:', error);
      await interaction.editReply({
        content: '❌ Failed to unlock channels.',
        ephemeral: true,
      });
    }
  },
};
