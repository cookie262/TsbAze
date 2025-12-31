import { Events, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
import HistoryManager from '../managers/historyManager.js';
import UIHandler from '../handlers/uiHandler.js';
import logger from '../utils/logger.js';

export default {
  name: Events.InteractionCreate,
  once: false,
  async execute(interaction) {
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);

      if (!command) {
        logger.error(`No command matching ${interaction.commandName} was found.`);
        return;
      }

      try {
        await command.execute(interaction);
      } catch (error) {
        logger.error(error);
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({
            content: 'There was an error while executing this command!',
            ephemeral: true,
          });
        } else {
          await interaction.reply({
            content: 'There was an error while executing this command!',
            ephemeral: true,
          });
        }
      }
    } else if (interaction.isButton()) {
      // Handle button interactions
      if (interaction.customId === 'clear_history') {
        // Check permissions
        if (!interaction.member.permissions.has('Administrator')) {
          return await interaction.reply({
            content: '❌ You need Administrator permissions to clear history.',
            ephemeral: true
          });
        }

        try {
          HistoryManager.clearHistory(interaction.guild.id);
          await interaction.update({
            content: '✅ History cleared successfully.',
            embeds: [],
            components: []
          });
          logger.info(`History cleared for guild ${interaction.guild.id} by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error clearing history:', error);
          await interaction.reply({
            content: '❌ Failed to clear history.',
            ephemeral: true
          });
        }
      } else if (interaction.customId === 'export_server') {
        await UIHandler.handleExport(interaction);
      } else if (interaction.customId === 'import_template') {
        const templates = UIHandler.getAvailableTemplates();
        if (templates.length === 0) {
          return await interaction.reply({
            content: '❌ No templates found. Export a server first to create templates.',
            ephemeral: true
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('📥 Select Template')
          .setDescription('Choose a template to import into this server.')
          .setColor(0x5865f2);

        const selectMenu = UIHandler.createTemplateSelect(templates);

        await interaction.update({
          embeds: [embed],
          components: [selectMenu]
        });
      } else if (interaction.customId === 'confirm_import') {
        const config = interaction.client.finalConfig;

        if (!config) {
          return await interaction.reply({
            content: '❌ Import configuration lost. Please start over.',
            ephemeral: true
          });
        }

        await UIHandler.handleImport(interaction, config.template, config.options, config.channelHandling === 'remove' ? 'remove' : 'keep');
      } else if (interaction.customId === 'cancel_import') {
        const embed = UIHandler.createMainEmbed();
        const buttons = UIHandler.createMainButtons();

        await interaction.update({
          embeds: [embed],
          components: [buttons]
        });
      } else if (interaction.customId === 'back_to_main') {
        const embed = UIHandler.createMainEmbed();
        const buttons = UIHandler.createMainButtons();

        await interaction.update({
          embeds: [embed],
          components: [buttons]
        });
      } else if (interaction.customId.startsWith('rename_template_')) {
        const templateFile = interaction.customId.replace('rename_template_', '');
        await UIHandler.handleRenameTemplate(interaction, templateFile);
      } else if (interaction.customId.startsWith('delete_template_')) {
        const templateFile = interaction.customId.replace('delete_template_', '');
        await UIHandler.handleDeleteTemplate(interaction, templateFile);
      } else if (interaction.customId === 'manage_templates') {
        const templates = UIHandler.getAvailableTemplates();
        if (templates.length === 0) {
          return await interaction.reply({
            content: '❌ No templates found. Export a server first to create templates.',
            ephemeral: true
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('⚙️ Manage Templates')
          .setDescription('Choose a template to manage (rename or delete).')
          .setColor(0x5865f2);

        const manageMenu = UIHandler.createManageTemplatesMenu(templates);

        await interaction.update({
          embeds: [embed],
          components: [manageMenu]
        });
      } else if (interaction.customId.startsWith('reply_suggestion_')) {
        const ticketId = interaction.customId.replace('reply_suggestion_', '');

        const modal = new ModalBuilder()
          .setCustomId(`reply_modal_${ticketId}`)
          .setTitle(`Reply to Suggestion ${ticketId}`);

        const replyInput = new TextInputBuilder()
          .setCustomId('reply_message')
          .setLabel('Your Reply')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Enter your response to the user...')
          .setRequired(true)
          .setMaxLength(2000);

        const actionRow = new ActionRowBuilder().addComponents(replyInput);
        modal.addComponents(actionRow);

        await interaction.showModal(modal);
      } else if (interaction.customId.startsWith('mark_resolved_')) {
        const ticketId = interaction.customId.replace('mark_resolved_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Suggestion', '✅ Resolved Suggestion'))
            .setColor(0x00ff00)
            .setFooter({ text: `${embed.footer.text} • Resolved by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Suggestion ${ticketId} marked as resolved by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error marking suggestion as resolved:', error);
          await interaction.reply({
            content: '❌ Failed to mark as resolved.',
            ephemeral: true
          });
        }
      } else if (interaction.customId.startsWith('escalate_')) {
        const ticketId = interaction.customId.replace('escalate_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Suggestion', '📈 Escalated Suggestion'))
            .setColor(0xff6b00)
            .setFooter({ text: `${embed.footer.text} • Escalated by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Suggestion ${ticketId} escalated by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error escalating suggestion:', error);
          await interaction.reply({
            content: '❌ Failed to escalate.',
            ephemeral: true
          });
        }
      } else if (interaction.customId.startsWith('reply_question_')) {
        const ticketId = interaction.customId.replace('reply_question_', '');

        const modal = new ModalBuilder()
          .setCustomId(`reply_modal_question_${ticketId}`)
          .setTitle(`Reply to Question ${ticketId}`);

        const replyInput = new TextInputBuilder()
          .setCustomId('reply_message')
          .setLabel('Your Reply')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Enter your response to the user...')
          .setRequired(true)
          .setMaxLength(2000);

        const actionRow = new ActionRowBuilder().addComponents(replyInput);
        modal.addComponents(actionRow);

        await interaction.showModal(modal);
      } else if (interaction.customId.startsWith('mark_resolved_question_')) {
        const ticketId = interaction.customId.replace('mark_resolved_question_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Question', '✅ Resolved Question'))
            .setColor(0x00ff00)
            .setFooter({ text: `${embed.footer.text} • Resolved by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Question ${ticketId} marked as resolved by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error marking question as resolved:', error);
          await interaction.reply({
            content: '❌ Failed to mark as resolved.',
            ephemeral: true
          });
        }
      } else if (interaction.customId.startsWith('escalate_question_')) {
        const ticketId = interaction.customId.replace('escalate_question_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Question', '📈 Escalated Question'))
            .setColor(0xff6b00)
            .setFooter({ text: `${embed.footer.text} • Escalated by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Question ${ticketId} escalated by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error escalating question:', error);
          await interaction.reply({
            content: '❌ Failed to escalate.',
            ephemeral: true
          });
        }
      } else if (interaction.customId.startsWith('reply_report_')) {
        const ticketId = interaction.customId.replace('reply_report_', '');

        const modal = new ModalBuilder()
          .setCustomId(`reply_modal_report_${ticketId}`)
          .setTitle(`Reply to Report ${ticketId}`);

        const replyInput = new TextInputBuilder()
          .setCustomId('reply_message')
          .setLabel('Your Reply')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Enter your response to the user...')
          .setRequired(true)
          .setMaxLength(2000);

        const actionRow = new ActionRowBuilder().addComponents(replyInput);
        modal.addComponents(actionRow);

        await interaction.showModal(modal);
      } else if (interaction.customId.startsWith('mark_resolved_report_')) {
        const ticketId = interaction.customId.replace('mark_resolved_report_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Report', '✅ Resolved Report'))
            .setColor(0x00ff00)
            .setFooter({ text: `${embed.footer.text} • Resolved by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Report ${ticketId} marked as resolved by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error marking report as resolved:', error);
          await interaction.reply({
            content: '❌ Failed to mark as resolved.',
            ephemeral: true
          });
        }
      } else if (interaction.customId.startsWith('escalate_report_')) {
        const ticketId = interaction.customId.replace('escalate_report_', '');

        try {
          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .setTitle(embed.title.replace('Report', '📈 Escalated Report'))
            .setColor(0xff6b00)
            .setFooter({ text: `${embed.footer.text} • Escalated by ${interaction.user.tag}` });

          await interaction.update({
            embeds: [updatedEmbed],
            components: [] // Remove buttons
          });

          logger.info(`Report ${ticketId} escalated by ${interaction.user.tag}`);
        } catch (error) {
          logger.error('Error escalating report:', error);
          await interaction.reply({
            content: '❌ Failed to escalate.',
            ephemeral: true
          });
        }
      }
    } else if (interaction.isStringSelectMenu()) {
      // Handle select menu interactions
      if (interaction.customId === 'select_template') {
        const selectedTemplate = interaction.values[0];

        const embed = new EmbedBuilder()
          .setTitle('⚙️ Import Options')
          .setDescription(`Selected template: **${selectedTemplate}**\nChoose how you want to import this template.`)
          .setColor(0x5865f2);

        const optionsMenu = UIHandler.createImportOptions();

        // Store the selected template in the interaction for later use
        interaction.client.selectedTemplate = selectedTemplate;

        await interaction.update({
          embeds: [embed],
          components: [optionsMenu]
        });
      } else if (interaction.customId === 'import_options') {
        const selectedOption = interaction.values[0];
        const selectedTemplate = interaction.client.selectedTemplate;

        if (!selectedTemplate) {
          return await interaction.reply({
            content: '❌ Template selection lost. Please start over.',
            ephemeral: true
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('📺 Channel Handling')
          .setDescription(`Import option: **${selectedOption}**\nHow should existing channels be handled?`)
          .setColor(0x5865f2);

        const channelOptions = UIHandler.createChannelHandlingOptions();

        // Store the import option
        interaction.client.importOptions = selectedOption;

        await interaction.update({
          embeds: [embed],
          components: [channelOptions]
        });
      } else if (interaction.customId === 'channel_handling') {
        const channelHandling = interaction.values[0];
        const selectedTemplate = interaction.client.selectedTemplate;
        const importOptions = interaction.client.importOptions;

        if (!selectedTemplate || !importOptions) {
          return await interaction.reply({
            content: '❌ Import configuration lost. Please start over.',
            ephemeral: true
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('⚠️ Confirm Import')
          .setDescription(`**Template:** ${selectedTemplate}\n**Import Mode:** ${importOptions}\n**Channel Handling:** ${channelHandling}\n\n⚠️ **Warning:** This action cannot be undone. Make sure you have backed up your server if needed.`)
          .setColor(0xffa500);

        const confirmButtons = UIHandler.createConfirmationButtons();

        // Store final configuration
        interaction.client.finalConfig = { template: selectedTemplate, options: importOptions, channelHandling };

        await interaction.update({
          embeds: [embed],
          components: [confirmButtons]
        });
      }
    } else if (interaction.isModalSubmit()) {
      try {
        if (interaction.customId.startsWith('reply_modal_')) {
          const ticketId = interaction.customId.replace('reply_modal_', '');
          const replyMessage = interaction.fields.getTextInputValue('reply_message');

          // Extract user info from the embed (assuming it's in the message embeds)
          const message = interaction.message;
          let userId = null;
          let userTag = null;

          if (message && message.embeds && message.embeds.length > 0) {
            const embed = message.embeds[0];
            // Try to extract from description or fields
            const description = embed.description || '';
            const userMatch = description.match(/ID: (\d+)/);
            if (userMatch) {
              userId = userMatch[1];
            }
            // Also try to find user tag
            const tagMatch = description.match(/(.+) \(\d+\)/);
            if (tagMatch) {
              userTag = tagMatch[1];
            }
          }

          const embed = new EmbedBuilder()
            .setTitle('💬 Suggestion Reply')
            .setDescription(`Your reply to suggestion ticket **${ticketId}** has been sent.`)
            .addFields(
              { name: 'Your Reply', value: replyMessage, inline: false }
            )
            .setColor(0x5865f2)
            .setTimestamp();

          await interaction.update({
            embeds: [embed],
            components: []
          });

          // Send reply to the original user
          if (userId) {
            try {
              const originalUser = await interaction.client.users.fetch(userId);
              const userReplyEmbed = new EmbedBuilder()
                .setTitle('📬 Response to Your Suggestion')
                .setDescription(`**Ticket:** ${ticketId}`)
                .addFields(
                  { name: 'Response from Bot Owner', value: replyMessage, inline: false },
                  { name: 'Owner', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true }
                )
                .setColor(0x00ff00)
                .setTimestamp()
                .setFooter({ text: 'Server Schematic Bot' });

              await originalUser.send({ embeds: [userReplyEmbed] });
              logger.info(`Reply sent to user ${userTag} (${userId}) for suggestion ${ticketId} by owner ${interaction.user.tag}`);
            } catch (error) {
              logger.error('Error sending reply to user:', error);
            }
          }

          logger.info(`Reply sent for suggestion ${ticketId}: ${replyMessage}`);
        } else if (interaction.customId.startsWith('reply_modal_question_')) {
          const ticketId = interaction.customId.replace('reply_modal_question_', '');
          const replyMessage = interaction.fields.getTextInputValue('reply_message');

          // Extract user info from the embed
          const message = interaction.message;
          let userId = null;
          let userTag = null;

          if (message && message.embeds && message.embeds.length > 0) {
            const embed = message.embeds[0];
            const description = embed.description || '';
            const userMatch = description.match(/ID: (\d+)/);
            if (userMatch) {
              userId = userMatch[1];
            }
            const tagMatch = description.match(/(.+) \(\d+\)/);
            if (tagMatch) {
              userTag = tagMatch[1];
            }
          }

          const embed = new EmbedBuilder()
            .setTitle('💬 Question Reply')
            .setDescription(`Your reply to question ticket **${ticketId}** has been sent.`)
            .addFields(
              { name: 'Your Reply', value: replyMessage, inline: false }
            )
            .setColor(0x5865f2)
            .setTimestamp();

          await interaction.update({
            embeds: [embed],
            components: []
          });

          // Send reply to the original user
          if (userId) {
            try {
              const originalUser = await interaction.client.users.fetch(userId);
              const userReplyEmbed = new EmbedBuilder()
                .setTitle('📬 Response to Your Question')
                .setDescription(`**Ticket:** ${ticketId}`)
                .addFields(
                  { name: 'Response from Bot Owner', value: replyMessage, inline: false },
                  { name: 'Owner', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true }
                )
                .setColor(0x00ff00)
                .setTimestamp()
                .setFooter({ text: 'Server Schematic Bot' });

              await originalUser.send({ embeds: [userReplyEmbed] });
              logger.info(`Reply sent to user ${userTag} (${userId}) for question ${ticketId} by owner ${interaction.user.tag}`);
            } catch (error) {
              logger.error('Error sending reply to user:', error);
            }
          }

          logger.info(`Reply sent for question ${ticketId}: ${replyMessage}`);
        } else if (interaction.customId.startsWith('reply_modal_report_')) {
          const ticketId = interaction.customId.replace('reply_modal_report_', '');
          const replyMessage = interaction.fields.getTextInputValue('reply_message');

          // Extract user info from the embed
          const message = interaction.message;
          let userId = null;
          let userTag = null;

          if (message && message.embeds && message.embeds.length > 0) {
            const embed = message.embeds[0];
            const description = embed.description || '';
            const userMatch = description.match(/ID: (\d+)/);
            if (userMatch) {
              userId = userMatch[1];
            }
            const tagMatch = description.match(/(.+) \(\d+\)/);
            if (tagMatch) {
              userTag = tagMatch[1];
            }
          }

          const embed = new EmbedBuilder()
            .setTitle('💬 Report Reply')
            .setDescription(`Your reply to report ticket **${ticketId}** has been sent.`)
            .addFields(
              { name: 'Your Reply', value: replyMessage, inline: false }
            )
            .setColor(0x5865f2)
            .setTimestamp();

          await interaction.update({
            embeds: [embed],
            components: []
          });

          // Send reply to the original user
          if (userId) {
            try {
              const originalUser = await interaction.client.users.fetch(userId);
              const userReplyEmbed = new EmbedBuilder()
                .setTitle('📬 Response to Your Report')
                .setDescription(`**Ticket:** ${ticketId}`)
                .addFields(
                  { name: 'Response from Bot Owner', value: replyMessage, inline: false },
                  { name: 'Owner', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true }
                )
                .setColor(0x00ff00)
                .setTimestamp()
                .setFooter({ text: 'Server Schematic Bot' });

              await originalUser.send({ embeds: [userReplyEmbed] });
              logger.info(`Reply sent to user ${userTag} (${userId}) for report ${ticketId} by owner ${interaction.user.tag}`);
            } catch (error) {
              logger.error('Error sending reply to user:', error);
            }
          }

          logger.info(`Reply sent for report ${ticketId}: ${replyMessage}`);
        } else if (interaction.customId.startsWith('rename_modal_')) {
          const templateFile = interaction.customId.replace('rename_modal_', '');
          await UIHandler.handleRenameModalSubmit(interaction, templateFile);
        } else if (interaction.customId === 'export_modal') {
          await UIHandler.handleExportModalSubmit(interaction);
        }
      } catch (error) {
        logger.error('Modal submit interaction error:', error);
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({
            content: 'There was an error processing your request!',
            ephemeral: true
          });
        } else {
          await interaction.reply({
            content: 'There was an error processing your request!',
            ephemeral: true
          });
        }
      }
    }
  },
};
