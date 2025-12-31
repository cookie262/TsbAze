import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ReminderManager from '../managers/reminderManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('reminder')
    .setDescription('Set and manage reminders')
    .addSubcommand(subcommand =>
      subcommand
        .setName('set')
        .setDescription('Set a new reminder')
        .addStringOption(option =>
          option.setName('message')
            .setDescription('Reminder message')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('time')
            .setDescription('When to remind (YYYY-MM-DD HH:mm or HH:mm for today)')
            .setRequired(true))
        .addBooleanOption(option =>
          option.setName('recurring')
            .setDescription('Make this reminder recurring')
            .setRequired(false))
        .addIntegerOption(option =>
          option.setName('interval')
            .setDescription('Recurring interval in minutes (if recurring)')
            .setRequired(false)
            .setMinValue(1)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List your upcoming reminders'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('cancel')
        .setDescription('Cancel a reminder')
        .addStringOption(option =>
          option.setName('reminder_id')
            .setDescription('Reminder ID to cancel')
            .setRequired(true))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'reminder';
    const cooldownSeconds = 5; // 5 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using reminder commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const guild = interaction.guild;

    try {
      await interaction.deferReply();

      switch (subcommand) {
        case 'set': {
          const message = interaction.options.getString('message');
          const timeInput = interaction.options.getString('time');
          const recurring = interaction.options.getBoolean('recurring') || false;
          const interval = interaction.options.getInteger('interval');

          // Parse time input
          let remindAt;
          if (timeInput.includes(' ')) {
            // Full date and time
            remindAt = new Date(timeInput);
          } else {
            // Just time for today
            const [hours, minutes] = timeInput.split(':');
            const now = new Date();
            remindAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parseInt(hours), parseInt(minutes));
          }

          if (isNaN(remindAt.getTime())) {
            return await interaction.editReply({
              content: '❌ Invalid time format. Use YYYY-MM-DD HH:mm or HH:mm for today.',
            });
          }

          if (remindAt <= new Date()) {
            return await interaction.editReply({
              content: '❌ Reminder time must be in the future.',
            });
          }

          const reminder = ReminderManager.addReminder(
            userId,
            guild.id,
            message,
            remindAt.toISOString(),
            interaction.channel.id,
            recurring,
            interval
          );

          const embed = new EmbedBuilder()
            .setTitle('⏰ Reminder Set')
            .setDescription(`Successfully set your reminder!`)
            .addFields(
              { name: '📝 Message', value: message, inline: false },
              { name: '⏰ Time', value: `<t:${Math.floor(remindAt.getTime() / 1000)}:F>`, inline: true },
              { name: '🔄 Recurring', value: recurring ? `Every ${interval} minutes` : 'No', inline: true },
              { name: '🆔 Reminder ID', value: reminder.id, inline: true }
            )
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Personal Assistant' });

          await interaction.editReply({ embeds: [embed] });
          logger.info(`Reminder set for user ${interaction.user.tag}: ${message}`);
          break;
        }

        case 'list': {
          const reminders = ReminderManager.getUpcomingReminders(userId, guild.id);

          if (reminders.length === 0) {
            return await interaction.editReply({
              content: '📭 You have no upcoming reminders. Set one with `/reminder set`!',
            });
          }

          const embed = new EmbedBuilder()
            .setTitle('⏰ Your Upcoming Reminders')
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Personal Assistant' });

          reminders.forEach(reminder => {
            const remindTime = new Date(reminder.remindAt);
            const recurring = reminder.recurring ? ` (Every ${reminder.interval}min)` : '';

            embed.addFields({
              name: `🔔 ${reminder.message}`,
              value: `**Time:** <t:${Math.floor(remindTime.getTime() / 1000)}:F>${recurring}\n**ID:** ${reminder.id}`,
              inline: false
            });
          });

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'cancel': {
          const reminderId = interaction.options.getString('reminder_id');

          try {
            const reminder = ReminderManager.cancelReminder(userId, guild.id, reminderId);

            const embed = new EmbedBuilder()
              .setTitle('❌ Reminder Cancelled')
              .setDescription(`Successfully cancelled your reminder.`)
              .addFields(
                { name: '📝 Message', value: reminder.message, inline: false }
              )
              .setColor(0xe74c3c)
              .setFooter({ text: 'Server Schematic • Personal Assistant' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Reminder cancelled by user ${interaction.user.tag}: ${reminder.message}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }
      }

    } catch (error) {
      logger.error('Reminder command error:', error);
      await interaction.editReply({
        content: '❌ Failed to execute reminder command.',
        ephemeral: true,
      });
    }
  },
};
