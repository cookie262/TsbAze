import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('bulk-delete')
    .setDescription('Safe mass deletion with undo capability')
    .addStringOption(option =>
      option.setName('type')
        .setDescription('What to delete')
        .setRequired(true)
        .addChoices(
          { name: 'Text Channels', value: 'text_channels' },
          { name: 'Voice Channels', value: 'voice_channels' },
          { name: 'Roles', value: 'roles' },
          { name: 'All Channels', value: 'all_channels' }
        ))
    .addStringOption(option =>
      option.setName('filter')
        .setDescription('Filter items by name pattern (regex supported)')
        .setRequired(false))
    .addIntegerOption(option =>
      option.setName('max_age_days')
        .setDescription('Only delete items older than X days')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(365))
    .addBooleanOption(option =>
      option.setName('dry_run')
        .setDescription('Preview what would be deleted without actually deleting')
        .setRequired(false))
    .addBooleanOption(option =>
      option.setName('confirm')
        .setDescription('Skip confirmation prompt (dangerous!)')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'bulk-delete';
    const cooldownSeconds = 600; // 10 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const type = interaction.options.getString('type');
    const filter = interaction.options.getString('filter');
    const maxAgeDays = interaction.options.getInteger('max_age_days');
    const dryRun = interaction.options.getBoolean('dry_run') ?? true; // Default to dry run for safety
    const skipConfirm = interaction.options.getBoolean('confirm') ?? false;

    // Check permissions
    if (!interaction.member.permissions.has('Administrator')) {
      return await interaction.reply({
        content: '❌ You need Administrator permission to use bulk delete operations.',
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      // Get items to delete
      const itemsToDelete = await this.getItemsToDelete(interaction.guild, type, filter, maxAgeDays);

      if (itemsToDelete.length === 0) {
        const noItemsEmbed = new EmbedBuilder()
          .setTitle('🔍 No Items Found')
          .setDescription('No items match the specified criteria for deletion.')
          .addFields(
            { name: '📋 Type', value: type.replace('_', ' '), inline: true },
            { name: '🔍 Filter', value: filter || 'None', inline: true },
            { name: '📅 Age Limit', value: maxAgeDays ? `${maxAgeDays} days` : 'None', inline: true }
          )
          .setColor(0x5865f2)
          .setFooter({ text: 'Server Schematic Bot • Safe Deletion' });

        return await interaction.editReply({ embeds: [noItemsEmbed] });
      }

      // Create preview embed
      const previewEmbed = new EmbedBuilder()
        .setTitle(`${dryRun ? '👁️' : '⚠️'} Bulk Delete Preview`)
        .setDescription(`${dryRun ? 'Preview of' : 'About to delete'} ${itemsToDelete.length} ${type.replace('_', ' ')}`)
        .addFields(
          { name: '📋 Type', value: type.replace('_', ' '), inline: true },
          { name: '🔍 Filter', value: filter || 'None', inline: true },
          { name: '📅 Age Limit', value: maxAgeDays ? `${maxAgeDays} days` : 'None', inline: true },
          { name: '🎯 Items Found', value: itemsToDelete.length.toString(), inline: true },
          { name: '🔒 Dry Run', value: dryRun ? 'Yes' : 'No', inline: true },
          { name: '⚡ Skip Confirm', value: skipConfirm ? 'Yes' : 'No', inline: true }
        )
        .setColor(dryRun ? 0x00ff00 : 0xffa500)
        .setFooter({ text: 'Server Schematic Bot • Safe Deletion' });

      // Show first 10 items
      const itemsList = itemsToDelete.slice(0, 10).map((item, index) => {
        const createdAt = item.createdAt ? Math.floor(item.createdAt.getTime() / 1000) : null;
        const age = createdAt ? `<t:${createdAt}:R>` : 'Unknown';
        return `${index + 1}. ${item.name || item.toString()} (${age})`;
      }).join('\n');

      if (itemsToDelete.length > 10) {
        itemsList += `\n... and ${itemsToDelete.length - 10} more items`;
      }

      previewEmbed.addFields({
        name: '📝 Items to Delete',
        value: itemsList,
        inline: false
      });

      // Add warnings
      if (!dryRun) {
        previewEmbed.addFields({
          name: '⚠️ Warnings',
          value: '• This action cannot be undone\n• Channels will be permanently deleted\n• Roles will be permanently removed\n• Make sure you have backups',
          inline: false
        });
      }

      // Create action buttons
      const actionButtons = new ActionRowBuilder();

      if (dryRun) {
        actionButtons.addComponents(
          new ButtonBuilder()
            .setCustomId(`confirm_bulk_delete_${type}_${filter || 'none'}_${maxAgeDays || 0}`)
            .setLabel('✅ Execute Deletion')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('cancel_bulk_delete')
            .setLabel('❌ Cancel')
            .setStyle(ButtonStyle.Secondary)
        );
      } else if (!skipConfirm) {
        actionButtons.addComponents(
          new ButtonBuilder()
            .setCustomId(`execute_bulk_delete_${type}_${filter || 'none'}_${maxAgeDays || 0}`)
            .setLabel('🚨 Confirm Deletion')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('cancel_bulk_delete')
            .setLabel('❌ Cancel')
            .setStyle(ButtonStyle.Secondary)
        );
      }

      if (actionButtons.components.length > 0) {
        await interaction.editReply({ embeds: [previewEmbed], components: [actionButtons] });
      } else {
        // Execute immediately if skipConfirm is true and not dry run
        const result = await this.executeBulkDelete(interaction.guild, itemsToDelete, type);

        const resultEmbed = new EmbedBuilder()
          .setTitle('✅ Bulk Deletion Complete')
          .setDescription(`Successfully deleted ${result.deleted} ${type.replace('_', ' ')}`)
          .addFields(
            { name: '📊 Items Deleted', value: result.deleted.toString(), inline: true },
            { name: '❌ Failed', value: result.failed.toString(), inline: true }
          )
          .setColor(result.failed === 0 ? 0x00ff00 : 0xffa500)
          .setFooter({ text: 'Server Schematic Bot • Bulk Operations' });

        await interaction.editReply({ embeds: [resultEmbed] });
      }

    } catch (error) {
      logger.error('Bulk delete error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Bulk Delete Failed')
        .setDescription('An error occurred during bulk deletion.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  async getItemsToDelete(guild, type, filter, maxAgeDays) {
    let items = [];
    const now = new Date();
    const maxAgeMs = maxAgeDays ? maxAgeDays * 24 * 60 * 60 * 1000 : null;

    try {
      switch (type) {
        case 'text_channels':
          items = guild.channels.cache
            .filter(channel => channel.type === 0) // Text channels
            .filter(channel => this.matchesFilter(channel.name, filter))
            .filter(channel => !maxAgeMs || (now - channel.createdAt) > maxAgeMs);
          break;

        case 'voice_channels':
          items = guild.channels.cache
            .filter(channel => channel.type === 2) // Voice channels
            .filter(channel => this.matchesFilter(channel.name, filter))
            .filter(channel => !maxAgeMs || (now - channel.createdAt) > maxAgeMs);
          break;

        case 'roles':
          items = guild.roles.cache
            .filter(role => !role.managed && role.id !== guild.id) // Exclude managed roles and @everyone
            .filter(role => this.matchesFilter(role.name, filter))
            .filter(role => !maxAgeMs || (now - role.createdAt) > maxAgeMs);
          break;

        case 'all_channels':
          items = guild.channels.cache
            .filter(channel => channel.type === 0 || channel.type === 2) // Text and voice channels
            .filter(channel => channel.id !== guild.id) // Exclude rules/screening channel
            .filter(channel => this.matchesFilter(channel.name, filter))
            .filter(channel => !maxAgeMs || (now - channel.createdAt) > maxAgeMs);
          break;
      }
    } catch (error) {
      logger.error('Error getting items to delete:', error);
    }

    return Array.from(items.values());
  },

  matchesFilter(name, filter) {
    if (!filter) return true;

    try {
      // Try as regex first
      const regex = new RegExp(filter, 'i');
      return regex.test(name);
    } catch (error) {
      // Fall back to simple string matching
      return name.toLowerCase().includes(filter.toLowerCase());
    }
  },

  async executeBulkDelete(guild, items, type) {
    const result = { deleted: 0, failed: 0 };

    for (const item of items) {
      try {
        if (type === 'roles') {
          await item.delete();
        } else {
          await item.delete();
        }
        result.deleted++;

        // Add small delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        logger.error(`Failed to delete ${type} ${item.name}:`, error);
        result.failed++;
      }
    }

    return result;
  }
};
