import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import TaskManager from '../managers/taskManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('task')
    .setDescription('Manage your personal tasks and productivity')
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a new task')
        .addStringOption(option =>
          option.setName('task')
            .setDescription('Task description')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('priority')
            .setDescription('Task priority')
            .setRequired(false)
            .addChoices(
              { name: 'High', value: 'high' },
              { name: 'Medium', value: 'medium' },
              { name: 'Low', value: 'low' }
            ))
        .addStringOption(option =>
          option.setName('category')
            .setDescription('Task category')
            .setRequired(false)
            .addChoices(
              { name: 'Work', value: 'work' },
              { name: 'Personal', value: 'personal' },
              { name: 'Health', value: 'health' },
              { name: 'Learning', value: 'learning' },
              { name: 'General', value: 'general' }
            ))
        .addStringOption(option =>
          option.setName('due_date')
            .setDescription('Due date (YYYY-MM-DD HH:mm)')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List your tasks')
        .addStringOption(option =>
          option.setName('filter')
            .setDescription('Filter tasks')
            .setRequired(false)
            .addChoices(
              { name: 'All', value: 'all' },
              { name: 'Pending', value: 'pending' },
              { name: 'Completed', value: 'completed' },
              { name: 'Overdue', value: 'overdue' },
              { name: 'High Priority', value: 'high' },
              { name: 'Work', value: 'work' },
              { name: 'Personal', value: 'personal' }
            )))
    .addSubcommand(subcommand =>
      subcommand
        .setName('complete')
        .setDescription('Mark a task as completed')
        .addStringOption(option =>
          option.setName('task_id')
            .setDescription('Task ID to complete')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('delete')
        .setDescription('Delete a task')
        .addStringOption(option =>
          option.setName('task_id')
            .setDescription('Task ID to delete')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('stats')
        .setDescription('View your task statistics')),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'task';
    const cooldownSeconds = 5; // 5 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using task commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const guild = interaction.guild;

    try {
      await interaction.deferReply();

      switch (subcommand) {
        case 'add': {
          const taskText = interaction.options.getString('task');
          const priority = interaction.options.getString('priority') || 'medium';
          const category = interaction.options.getString('category') || 'general';
          const dueDate = interaction.options.getString('due_date');

          const task = TaskManager.addTask(userId, guild.id, taskText, priority, dueDate, category);

          const embed = new EmbedBuilder()
            .setTitle('✅ Task Added')
            .setDescription(`Successfully added your task!`)
            .addFields(
              { name: '📝 Task', value: task.text, inline: false },
              { name: '🎯 Priority', value: priority.toUpperCase(), inline: true },
              { name: '📂 Category', value: category, inline: true },
              { name: '🆔 Task ID', value: task.id, inline: true }
            )
            .setColor(0x27ae60)
            .setFooter({ text: 'Server Schematic • Personal Assistant' });

          if (dueDate) {
            embed.addFields({ name: '⏰ Due Date', value: dueDate, inline: true });
          }

          await interaction.editReply({ embeds: [embed] });
          logger.info(`Task added for user ${interaction.user.tag}: ${task.text}`);
          break;
        }

        case 'list': {
          const filter = interaction.options.getString('filter') || 'pending';
          let tasks = TaskManager.getUserTasks(userId, guild.id);

          // Apply filters
          switch (filter) {
            case 'pending':
              tasks = tasks.filter(t => !t.completed);
              break;
            case 'completed':
              tasks = tasks.filter(t => t.completed);
              break;
            case 'overdue':
              tasks = TaskManager.getOverdueTasks(userId, guild.id);
              break;
            case 'high':
              tasks = TaskManager.getTasksByPriority(userId, guild.id, 'high');
              break;
            case 'work':
              tasks = TaskManager.getTasksByCategory(userId, guild.id, 'work');
              break;
            case 'personal':
              tasks = TaskManager.getTasksByCategory(userId, guild.id, 'personal');
              break;
            case 'all':
            default:
              // Show all tasks
              break;
          }

          if (tasks.length === 0) {
            const filterName = filter.charAt(0).toUpperCase() + filter.slice(1);
            return await interaction.editReply({
              content: `📭 No ${filterName.toLowerCase()} tasks found. ${filter === 'pending' ? 'Add some with `/task add`!' : ''}`,
            });
          }

          const embed = new EmbedBuilder()
            .setTitle(`📋 Your Tasks - ${filter.charAt(0).toUpperCase() + filter.slice(1)}`)
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Personal Assistant' });

          const priorityEmojis = {
            high: '🔴',
            medium: '🟡',
            low: '🟢'
          };

          tasks.slice(0, 10).forEach(task => {
            const status = task.completed ? '✅' : '⏳';
            const priority = priorityEmojis[task.priority] || '⚪';
            const dueInfo = task.dueDate ? `\n⏰ Due: <t:${Math.floor(new Date(task.dueDate).getTime() / 1000)}:R>` : '';

            embed.addFields({
              name: `${status} ${priority} ${task.text}`,
              value: `**ID:** ${task.id} • **Category:** ${task.category}${dueInfo}`,
              inline: false
            });
          });

          if (tasks.length > 10) {
            embed.addFields({
              name: '📊 More Tasks',
              value: `You have ${tasks.length - 10} more tasks. Use filters to see specific categories.`,
              inline: false
            });
          }

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'complete': {
          const taskId = interaction.options.getString('task_id');

          try {
            const task = TaskManager.completeTask(userId, guild.id, taskId);

            const embed = new EmbedBuilder()
              .setTitle('✅ Task Completed')
              .setDescription(`Great job completing your task!`)
              .addFields(
                { name: '📝 Task', value: task.text, inline: false },
                { name: '🎯 Priority', value: task.priority.toUpperCase(), inline: true },
                { name: '📂 Category', value: task.category, inline: true }
              )
              .setColor(0x27ae60)
              .setFooter({ text: 'Server Schematic • Personal Assistant' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Task completed by user ${interaction.user.tag}: ${task.text}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'delete': {
          const taskId = interaction.options.getString('task_id');

          try {
            const task = TaskManager.deleteTask(userId, guild.id, taskId);

            const embed = new EmbedBuilder()
              .setTitle('🗑️ Task Deleted')
              .setDescription(`Task has been removed from your list.`)
              .addFields(
                { name: '📝 Task', value: task.text, inline: false }
              )
              .setColor(0xe74c3c)
              .setFooter({ text: 'Server Schematic • Personal Assistant' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Task deleted by user ${interaction.user.tag}: ${task.text}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'stats': {
          const stats = TaskManager.getTaskStats(userId, guild.id);

          const embed = new EmbedBuilder()
            .setTitle('📊 Your Task Statistics')
            .setThumbnail(interaction.user.displayAvatarURL())
            .addFields(
              { name: '📋 Total Tasks', value: stats.total.toString(), inline: true },
              { name: '✅ Completed', value: stats.completed.toString(), inline: true },
              { name: '⏳ Pending', value: stats.pending.toString(), inline: true },
              { name: '⚠️ Overdue', value: stats.overdue.toString(), inline: true },
              { name: '📈 Completion Rate', value: `${stats.completionRate.toFixed(1)}%`, inline: true },
              { name: '🎯 Active Tasks', value: stats.pending.toString(), inline: true }
            )
            .setColor(0x9b59b6)
            .setFooter({ text: 'Server Schematic • Personal Assistant' });

          // Add category breakdown
          if (Object.keys(stats.categoryStats).length > 0) {
            const categoryList = Object.entries(stats.categoryStats)
              .map(([category, count]) => `${category}: ${count}`)
              .join('\n');

            embed.addFields({
              name: '📂 Categories',
              value: categoryList,
              inline: false
            });
          }

          await interaction.editReply({ embeds: [embed] });
          break;
        }
      }

    } catch (error) {
      logger.error('Task command error:', error);
      await interaction.editReply({
        content: '❌ Failed to execute task command.',
        ephemeral: true,
      });
    }
  },
};
