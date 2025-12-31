import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import { getOwners } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('report')
    .setDescription('Report an issue that will be sent to the bot owner')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Type of issue')
        .setRequired(true)
        .addChoices(
          { name: 'Bug Report', value: 'bug' },
          { name: 'Abuse Report', value: 'abuse' },
          { name: 'Other', value: 'other' }
        ))
    .addStringOption(option =>
      option.setName('description')
        .setDescription('Detailed description of the issue')
        .setRequired(true)
        .setMaxLength(1000)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'report';
    const cooldownSeconds = 600; // 10 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before submitting another report.`,
        ephemeral: true,
      });
    }

    const category = interaction.options.getString('category');
    const description = interaction.options.getString('description');
    const owners = getOwners();

    if (owners.length === 0) {
      logger.error('No owners configured');
      return await interaction.reply({
        content: '❌ Bot configuration error. Please contact the bot owner.',
        ephemeral: true,
      });
    }

    const categoryNames = {
      bug: '🐛 Bug Report',
      abuse: '🚨 Abuse Report',
      other: '📝 Other Report'
    };

    // Create report ticket
    const ticketId = `RPT-${Date.now().toString(36).toUpperCase()}`;

    try {
      const ownerId = owners[0];
      const owner = await interaction.client.users.fetch(ownerId);

      // Main report embed
      const reportEmbed = new EmbedBuilder()
        .setTitle(`${categoryNames[category]} #${ticketId}`)
        .setDescription(`**From:** ${interaction.user.tag} (${interaction.user.id})\n**Server:** ${interaction.guild.name} (${interaction.guild.id})`)
        .addFields(
          { name: '📝 Description', value: description.length > 1024 ? description.substring(0, 1021) + '...' : description, inline: false },
          { name: '🏷️ Category', value: categoryNames[category], inline: true },
          { name: '📺 Channel', value: `<#${interaction.channel.id}>`, inline: true },
          { name: '🕐 Submitted', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
        )
        .setColor(category === 'bug' ? 0xff6b6b : category === 'abuse' ? 0xff4757 : 0x3742fa)
        .setTimestamp()
        .setFooter({ text: `Server Schematic Bot • Report ${ticketId}` });

      // Action buttons for bot owner
      const actionButtons = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`reply_report_${ticketId}`)
            .setLabel('Reply to User')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('💬'),
          new ButtonBuilder()
            .setCustomId(`mark_resolved_report_${ticketId}`)
            .setLabel('Mark Resolved')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),
          new ButtonBuilder()
            .setCustomId(`escalate_report_${ticketId}`)
            .setLabel('Escalate')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📈')
        );

      await owner.send({
        content: `🚨 **New Report Received**\n\nA user has submitted a report requiring your attention.`,
        embeds: [reportEmbed],
        components: [actionButtons]
      });

      await interaction.reply({
        content: '✅ Your report has been sent to the bot owner! They will review it as soon as possible.',
        ephemeral: true,
      });

      logger.info(`Report sent by ${interaction.user.tag} (${interaction.user.id}) - Category: ${category} - Description: ${description}`);
    } catch (error) {
      logger.error('Error sending report to owner:', error);
      await interaction.reply({
        content: '❌ Failed to send your report. Please try again later.',
        ephemeral: true,
      });
    }
  },
};
