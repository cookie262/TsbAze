import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('history')
    .setDescription('View history of applied templates and changes')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption(option =>
      option.setName('limit')
        .setDescription('Number of entries to show (max 50)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(50)),

  async execute(interaction) {
    const limit = interaction.options.getInteger('limit') || 25;

    try {
      const guild = interaction.guild;
      const history = HistoryManager.getHistory(guild.id, limit);

      if (history.length === 0) {
        return await interaction.reply({
          content: '📝 No history found for this server.',
          ephemeral: true,
        });
      }

      const embed = new EmbedBuilder()
        .setTitle(`📚 Server History - ${guild.name}`)
        .setDescription(`Showing last ${history.length} actions`)
        .setColor(0x3498db)
        .setFooter({ text: 'Server Schematic Bot • Action history' });

      const historyText = history.map(entry => {
        const timestamp = new Date(entry.timestamp).toLocaleString();
        const action = entry.action.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
        return `**${action}**\n${entry.details}\n<t:${Math.floor(new Date(entry.timestamp).getTime() / 1000)}:R>`;
      }).join('\n\n');

      embed.addFields({ name: 'Recent Actions', value: historyText.substring(0, 1024), inline: false });

      const buttons = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('clear_history')
            .setLabel('Clear History')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🗑️')
        );

      await interaction.reply({
        embeds: [embed],
        components: [buttons],
        ephemeral: true,
      });

    } catch (error) {
      logger.error('History command error:', error);
      await interaction.reply({
        content: '❌ Failed to load history.',
        ephemeral: true,
      });
    }
  },
};
