import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import { getOwners } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('suggestion')
    .setDescription('📝 Submit a professional suggestion to improve the bot or server')
    .addStringOption(option =>
      option.setName('title')
        .setDescription('Brief title for your suggestion')
        .setRequired(true)
        .setMaxLength(100))
    .addStringOption(option =>
      option.setName('description')
        .setDescription('Detailed description of your suggestion')
        .setRequired(true)
        .setMaxLength(1500))
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Category of your suggestion')
        .setRequired(true)
        .addChoices(
          { name: '🤖 Bot Features', value: 'bot_features' },
          { name: '🎯 Commands', value: 'commands' },
          { name: '🎨 User Interface', value: 'ui_design' },
          { name: '⚡ Performance', value: 'performance' },
          { name: '🛡️ Security', value: 'security' },
          { name: '📊 Analytics', value: 'analytics' },
          { name: '🔧 Other', value: 'other' }
        ))
    .addStringOption(option =>
      option.setName('priority')
        .setDescription('How important is this suggestion?')
        .setRequired(false)
        .addChoices(
          { name: '🔴 Critical', value: 'critical' },
          { name: '🟠 High', value: 'high' },
          { name: '🟡 Medium', value: 'medium' },
          { name: '🟢 Low', value: 'low' }
        ))
    .addStringOption(option =>
      option.setName('contact')
        .setDescription('Optional: How can we follow up? (Discord username, email, etc.)')
        .setRequired(false)
        .setMaxLength(200)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'suggestion';
    const cooldownSeconds = 300; // 5 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before submitting another suggestion.`,
        ephemeral: true,
      });
    }

    const title = interaction.options.getString('title');
    const description = interaction.options.getString('description');
    const category = interaction.options.getString('category');
    const priority = interaction.options.getString('priority') || 'medium';
    const contact = interaction.options.getString('contact');

    const owners = getOwners();

    if (owners.length === 0) {
      logger.error('No owners configured');
      return await interaction.reply({
        content: '❌ Bot configuration error. Please contact the bot owner.',
        ephemeral: true,
      });
    }

    // Create professional suggestion ticket
    const ticketId = `SUG-${Date.now().toString(36).toUpperCase()}`;

    const categoryEmojis = {
      bot_features: '🤖',
      commands: '🎯',
      ui_design: '🎨',
      performance: '⚡',
      security: '🛡️',
      analytics: '📊',
      other: '🔧'
    };

    const priorityEmojis = {
      critical: '🔴',
      high: '🟠',
      medium: '🟡',
      low: '🟢'
    };

    try {
      const ownerId = owners[0];
      const owner = await interaction.client.users.fetch(ownerId);

      // Main suggestion embed
      const suggestionEmbed = new EmbedBuilder()
        .setTitle(`${categoryEmojis[category]} Suggestion #${ticketId}`)
        .setDescription(`**${title}**`)
        .addFields(
          { name: '📋 Description', value: description.length > 1024 ? description.substring(0, 1021) + '...' : description, inline: false },
          { name: '🏷️ Category', value: `${categoryEmojis[category]} ${category.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`, inline: true },
          { name: '⚡ Priority', value: `${priorityEmojis[priority]} ${priority.charAt(0).toUpperCase() + priority.slice(1)}`, inline: true },
          { name: '👤 Submitter', value: `${interaction.user.tag}\nID: ${interaction.user.id}`, inline: true }
        )
        .setColor(priority === 'critical' ? 0xff0000 : priority === 'high' ? 0xff6b00 : priority === 'medium' ? 0xffd700 : 0x00ff00)
        .setTimestamp()
        .setFooter({ text: `Server Schematic Bot • Ticket ${ticketId}` });

      // Server information embed
      const serverEmbed = new EmbedBuilder()
        .setTitle('🏠 Server Information')
        .addFields(
          { name: 'Server Name', value: interaction.guild.name, inline: true },
          { name: 'Server ID', value: interaction.guild.id, inline: true },
          { name: 'Member Count', value: interaction.guild.memberCount.toString(), inline: true },
          { name: 'Channel', value: `<#${interaction.channel.id}>`, inline: true },
          { name: 'Submitted At', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
        )
        .setColor(0x5865f2);

      if (contact) {
        serverEmbed.addFields({ name: '📞 Contact Info', value: contact, inline: false });
      }

      // Create reply buttons for bot owner
      const replyButtons = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`reply_suggestion_${ticketId}`)
            .setLabel('💬 Reply to User')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('💬'),
          new ButtonBuilder()
            .setCustomId(`mark_resolved_${ticketId}`)
            .setLabel('✅ Mark Resolved')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),
          new ButtonBuilder()
            .setCustomId(`escalate_${ticketId}`)
            .setLabel('Escalate')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📈')
        );

      await owner.send({
        content: `📬 **New Suggestion Received**\n\nA user has submitted a professional suggestion for review.`,
        embeds: [suggestionEmbed, serverEmbed],
        components: [replyButtons]
      });

      // Success response to user
      const userEmbed = new EmbedBuilder()
        .setTitle('✅ Suggestion Submitted Successfully!')
        .setDescription(`Your suggestion has been professionally formatted and sent to the bot owner for review.`)
        .addFields(
          { name: '🎫 Ticket ID', value: ticketId, inline: true },
          { name: '📊 Status', value: '📤 Sent for Review', inline: true },
          { name: '⏰ Response Time', value: 'Typically within 24-48 hours', inline: true }
        )
        .setColor(0x00ff00)
        .setFooter({ text: 'Thank you for helping improve our bot!' });

      await interaction.reply({
        embeds: [userEmbed],
        ephemeral: true,
      });

      logger.info(`Professional suggestion submitted - Ticket: ${ticketId}, User: ${interaction.user.tag}, Category: ${category}, Priority: ${priority}`);
    } catch (error) {
      logger.error('Error sending professional suggestion to owner:', error);
      await interaction.reply({
        content: '❌ Failed to submit your suggestion. Please try again later or contact support.',
        ephemeral: true,
      });
    }
  },
};
