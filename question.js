import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown, rateLimiter } from '../utils/rateLimiter.js';
import { getOwners } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('question')
    .setDescription('❓ Submit a professional question to the bot owner or support team')
    .addStringOption(option =>
      option.setName('subject')
        .setDescription('Brief subject line for your question')
        .setRequired(true)
        .setMaxLength(100))
    .addStringOption(option =>
      option.setName('question')
        .setDescription('Your detailed question')
        .setRequired(true)
        .setMaxLength(1500))
    .addStringOption(option =>
      option.setName('category')
        .setDescription('What is your question about?')
        .setRequired(true)
        .addChoices(
          { name: '🤖 Bot Functionality', value: 'bot_functionality' },
          { name: '🎯 Command Help', value: 'command_help' },
          { name: '⚙️ Configuration', value: 'configuration' },
          { name: '🐛 Bug Report', value: 'bug_report' },
          { name: '💡 Feature Request', value: 'feature_request' },
          { name: '🔧 Technical Support', value: 'technical_support' },
          { name: '📋 General Inquiry', value: 'general' }
        ))
    .addStringOption(option =>
      option.setName('urgency')
        .setDescription('How urgent is your question?')
        .setRequired(false)
        .addChoices(
          { name: '🚨 Critical - Immediate Response Needed', value: 'critical' },
          { name: '🟠 High - Response Within Hours', value: 'high' },
          { name: '🟡 Normal - Response Within 24h', value: 'normal' },
          { name: '🟢 Low - No Rush', value: 'low' }
        ))
    .addStringOption(option =>
      option.setName('context')
        .setDescription('Optional: Provide context or steps to reproduce (if applicable)')
        .setRequired(false)
        .setMaxLength(500))
    .addStringOption(option =>
      option.setName('contact')
        .setDescription('Optional: Preferred contact method (Discord DM, email, etc.)')
        .setRequired(false)
        .setMaxLength(200)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'question';
    const cooldownSeconds = 300; // 5 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      const remainingTime = Math.ceil(cooldownSeconds);
      return await interaction.reply({
        content: `⏰ Please wait ${remainingTime} seconds before submitting another question.`,
        ephemeral: true,
      });
    }

    const subject = interaction.options.getString('subject');
    const question = interaction.options.getString('question');
    const category = interaction.options.getString('category');
    const urgency = interaction.options.getString('urgency') || 'normal';
    const context = interaction.options.getString('context');
    const contact = interaction.options.getString('contact');

    const ownerId = process.env.BOT_OWNER_ID;

    if (!ownerId) {
      logger.error('BOT_OWNER_ID not set in environment variables');
      return await interaction.reply({
        content: '❌ Bot configuration error. Please contact the bot owner.',
        ephemeral: true,
      });
    }

    // Create professional question ticket
    const ticketId = `QST-${Date.now().toString(36).toUpperCase()}`;

    const categoryEmojis = {
      bot_functionality: '🤖',
      command_help: '🎯',
      configuration: '⚙️',
      bug_report: '🐛',
      feature_request: '💡',
      technical_support: '🔧',
      general: '📋'
    };

    const urgencyEmojis = {
      critical: '🚨',
      high: '🟠',
      normal: '🟡',
      low: '🟢'
    };

    try {
      // Main question embed
      const questionEmbed = new EmbedBuilder()
        .setTitle(`${categoryEmojis[category]} Question #${ticketId}`)
        .setDescription(`**${subject}**`)
        .addFields(
          { name: '❓ Question', value: question.length > 1024 ? question.substring(0, 1021) + '...' : question, inline: false },
          { name: '🏷️ Category', value: `${categoryEmojis[category]} ${category.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`, inline: true },
          { name: '⚡ Urgency', value: `${urgencyEmojis[urgency]} ${urgency.charAt(0).toUpperCase() + urgency.slice(1)}`, inline: true },
          { name: '👤 Asker', value: `${interaction.user.tag}\nID: ${interaction.user.id}`, inline: true }
        )
        .setColor(urgency === 'critical' ? 0xff0000 : urgency === 'high' ? 0xff6b00 : urgency === 'normal' ? 0xffd700 : 0x00ff00)
        .setTimestamp()
        .setFooter({ text: `Server Schematic Bot • Ticket ${ticketId}` });

      // Server and context information embed
      const infoEmbed = new EmbedBuilder()
        .setTitle('📋 Question Details')
        .addFields(
          { name: '🏠 Server', value: `${interaction.guild.name}\nID: ${interaction.guild.id}`, inline: true },
          { name: '📺 Channel', value: `<#${interaction.channel.id}>`, inline: true },
          { name: '👥 Member Count', value: interaction.guild.memberCount.toString(), inline: true },
          { name: '🕐 Submitted', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
        )
        .setColor(0x3498db);

      if (context) {
        infoEmbed.addFields({ name: '📝 Additional Context', value: context, inline: false });
      }

      if (contact) {
        infoEmbed.addFields({ name: '📞 Contact Preference', value: contact, inline: false });
      }

      // Create reply buttons for bot owners
      const replyButtons = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`reply_question_${ticketId}`)
            .setLabel('💬 Reply to User')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('💬'),
          new ButtonBuilder()
            .setCustomId(`mark_resolved_question_${ticketId}`)
            .setLabel('✅ Mark Resolved')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),
          new ButtonBuilder()
            .setCustomId(`escalate_question_${ticketId}`)
            .setLabel('📈 Escalate')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📈')
        );

      // Send to all owners
      const owners = getOwners();
      for (const ownerId of owners) {
        const owner = await interaction.client.users.fetch(ownerId);
        await owner.send({
          content: `📬 **New Question Received**\n\nA user has submitted a professional question requiring your attention.`,
          embeds: [questionEmbed, infoEmbed],
          components: [replyButtons]
        });
      }

      // Success response to user
      const userEmbed = new EmbedBuilder()
        .setTitle('✅ Question Submitted Successfully!')
        .setDescription(`Your question has been professionally formatted and sent to our support team.`)
        .addFields(
          { name: '🎫 Ticket ID', value: ticketId, inline: true },
          { name: '📊 Status', value: '📤 Sent for Review', inline: true },
          { name: '⏰ Expected Response', value: urgency === 'critical' ? 'Within 1 hour' : urgency === 'high' ? 'Within 4 hours' : urgency === 'normal' ? 'Within 24 hours' : 'Within 48 hours', inline: true }
        )
        .setColor(0x00ff00)
        .setFooter({ text: 'We appreciate your patience while we address your question!' });

      await interaction.reply({
        embeds: [userEmbed],
        ephemeral: true,
      });

      logger.info(`Professional question submitted - Ticket: ${ticketId}, User: ${interaction.user.tag}, Category: ${category}, Urgency: ${urgency}`);
    } catch (error) {
      logger.error('Error sending professional question to owner:', error);
      await interaction.reply({
        content: '❌ Failed to submit your question. Please try again later or contact support.',
        ephemeral: true,
      });
    }
  },
};
