import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import HistoryManager from '../managers/historyManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('audit')
    .setDescription('📊 Audit & Historical Insights Module - Comprehensive server activity analysis')
    .setDefaultMemberPermissions(0x0000000000000008) // Administrator permission
    .addSubcommand(subcommand =>
      subcommand
        .setName('log')
        .setDescription('View detailed activity log with advanced filtering')
        .addIntegerOption(option =>
          option.setName('hours')
            .setDescription('Hours of history to show (default: 24)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(720)) // 30 days
        .addStringOption(option =>
          option.setName('filter')
            .setDescription('Filter by activity category')
            .setRequired(false)
            .addChoices(
              { name: 'All Activity', value: 'all' },
              { name: '🔨 Moderation', value: 'moderation' },
              { name: '🛡️ Security', value: 'security' },
              { name: '👑 Owner Actions', value: 'owner' },
              { name: '⚙️ Administration', value: 'admin' },
              { name: '📋 Reports', value: 'reports' },
              { name: '💾 Backups', value: 'backup' },
              { name: '📄 Templates', value: 'template' }
            ))
        .addUserOption(option =>
          option.setName('user')
            .setDescription('Filter by specific user')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('insights')
        .setDescription('View historical trends and analytics for proactive moderation')
        .addIntegerOption(option =>
          option.setName('days')
            .setDescription('Days to analyze (default: 7)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(90))) // 3 months
    .addSubcommand(subcommand =>
      subcommand
        .setName('user')
        .setDescription('View comprehensive activity history for a specific user')
        .addUserOption(option =>
          option.setName('target')
            .setDescription('User to analyze')
            .setRequired(true))
        .addIntegerOption(option =>
          option.setName('days')
            .setDescription('Days to analyze (default: 30)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(365))), // 1 year

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'audit';
    const cooldownSeconds = 15; // 15 seconds cooldown for audit commands

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using audit commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    try {
      await interaction.deferReply({ ephemeral: true });

      switch (subcommand) {
        case 'log': {
          await this.handleAuditLog(interaction);
          break;
        }
        case 'insights': {
          await this.handleInsights(interaction);
          break;
        }
        case 'user': {
          await this.handleUserAnalysis(interaction);
          break;
        }
      }

      logger.info(`Audit ${subcommand} viewed: ${interaction.guild.name} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Audit error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Audit Failed')
        .setDescription('An error occurred while retrieving audit data.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  },

  async handleAuditLog(interaction) {
    const hours = interaction.options.getInteger('hours') || 24;
    const filter = interaction.options.getString('filter') || 'all';
    const targetUser = interaction.options.getUser('user');

    // Get audit data from HistoryManager
    const auditData = HistoryManager.getAuditLog(interaction.guild.id, hours, filter, targetUser?.id);

    if (!auditData || auditData.length === 0) {
      const noDataEmbed = new EmbedBuilder()
        .setTitle('📋 Audit Log - No Activity')
        .setDescription('No activity found in the specified time period.')
        .addFields(
          { name: '⏰ Time Period', value: `${hours} hours`, inline: true },
          { name: '🔍 Filter', value: filter === 'all' ? 'All Activity' : filter.charAt(0).toUpperCase() + filter.slice(1), inline: true },
          { name: '👤 User Filter', value: targetUser ? `<@${targetUser.id}>` : 'None', inline: true }
        )
        .setColor(0x5865f2)
        .setFooter({ text: 'Server Schematic Bot • Audit & Historical Insights' });

      return await interaction.editReply({ embeds: [noDataEmbed] });
    }

    // Create audit embed
    const auditEmbed = new EmbedBuilder()
      .setTitle('📋 Server Audit Log')
      .setDescription(`Activity in the last ${hours} hours`)
      .addFields(
        { name: '⏰ Time Period', value: `${hours} hours`, inline: true },
        { name: '🔍 Filter', value: filter === 'all' ? 'All Activity' : filter.charAt(0).toUpperCase() + filter.slice(1), inline: true },
        { name: '📊 Total Events', value: auditData.length.toString(), inline: true },
        { name: '👤 User Filter', value: targetUser ? `<@${targetUser.id}>` : 'None', inline: true }
      )
      .setColor(0x5865f2)
      .setFooter({ text: 'Server Schematic Bot • Audit & Historical Insights' });

    // Add recent activities (limit to 12 most recent for better readability)
    const recentActivities = auditData.slice(0, 12);
    const activityList = recentActivities.map((activity, index) => {
      const timestamp = Math.floor(new Date(activity.timestamp).getTime() / 1000);
      const timeString = `<t:${timestamp}:R>`;
      const userString = activity.userId ? `<@${activity.userId}>` : '🤖 System';
      const actionString = this.formatActivity(activity);

      return `${index + 1}. ${timeString} - ${userString}: ${actionString}`;
    }).join('\n');

    auditEmbed.addFields({
      name: '📝 Recent Activity',
      value: activityList.length > 1024 ? activityList.substring(0, 1021) + '...' : activityList,
      inline: false
    });

    // Add activity summary
    const summary = this.generateSummary(auditData);
    if (summary.length > 0) {
      auditEmbed.addFields({
        name: '📊 Activity Summary',
        value: summary.join('\n'),
        inline: false
      });
    }

    await interaction.editReply({ embeds: [auditEmbed] });
  },

  async handleInsights(interaction) {
    const days = interaction.options.getInteger('days') || 7;

    const insights = HistoryManager.getHistoricalInsights(interaction.guild.id, days);

    const insightsEmbed = new EmbedBuilder()
      .setTitle('📊 Historical Insights & Trends')
      .setDescription(`Server activity analysis for the last ${days} days`)
      .addFields(
        { name: '📅 Analysis Period', value: `${days} days`, inline: true },
        { name: '📈 Total Events', value: insights.totalEvents.toString(), inline: true },
        { name: '📊 Events/Day', value: insights.eventsPerDay.toString(), inline: true }
      )
      .setColor(0x3498db)
      .setFooter({ text: 'Server Schematic Bot • Audit & Historical Insights' });

    // Top Actions
    if (Object.keys(insights.topActions).length > 0) {
      const topActionsText = Object.entries(insights.topActions)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 5)
        .map(([action, count]) => `• ${this.formatActivity({ action })}: ${count}x`)
        .join('\n');

      insightsEmbed.addFields({
        name: '🏆 Top Actions',
        value: topActionsText,
        inline: false
      });
    }

    // Activity Trends
    if (Object.keys(insights.trends).length > 0) {
      const trendsText = Object.entries(insights.trends)
        .map(([action, trend]) => {
          const direction = trend.direction === 'increasing' ? '📈' : '📉';
          return `${direction} ${this.formatActivity({ action })}: ${trend.change > 0 ? '+' : ''}${trend.change} (${trend.percentage}%)`;
        })
        .join('\n');

      insightsEmbed.addFields({
        name: '📈 Activity Trends',
        value: trendsText,
        inline: false
      });
    }

    // Peak Activity Hour
    if (insights.peakActivityHour !== null) {
      const hourText = `${insights.peakActivityHour}:00 - ${insights.peakActivityHour + 1}:00`;
      insightsEmbed.addFields({
        name: '⏰ Peak Activity Hour',
        value: hourText,
        inline: true
      });
    }

    // Risk Indicators
    if (insights.riskIndicators.length > 0) {
      insightsEmbed.addFields({
        name: '⚠️ Risk Indicators',
        value: insights.riskIndicators.map(indicator => `• ${indicator}`).join('\n'),
        inline: false
      });
    }

    // Activity Distribution (simplified)
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const busiestDay = insights.dailyDistribution.indexOf(Math.max(...insights.dailyDistribution));
    insightsEmbed.addFields({
      name: '📅 Busiest Day',
      value: dayNames[busiestDay],
      inline: true
    });

    await interaction.editReply({ embeds: [insightsEmbed] });
  },

  async handleUserAnalysis(interaction) {
    const targetUser = interaction.options.getUser('target');
    const days = interaction.options.getInteger('days') || 30;

    const userSummary = HistoryManager.getUserActivitySummary(interaction.guild.id, targetUser.id, days);

    const userEmbed = new EmbedBuilder()
      .setTitle('👤 User Activity Analysis')
      .setDescription(`Activity history for ${targetUser}`)
      .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 128 }))
      .addFields(
        { name: '👤 User', value: `<@${targetUser.id}>`, inline: true },
        { name: '📅 Analysis Period', value: `${days} days`, inline: true },
        { name: '📊 Total Actions', value: userSummary.totalActions.toString(), inline: true }
      )
      .setColor(0x9b59b6)
      .setFooter({ text: 'Server Schematic Bot • Audit & Historical Insights' });

    // Actions by Category
    if (Object.keys(userSummary.actionsByType).length > 0) {
      const categoryText = Object.entries(userSummary.actionsByType)
        .sort(([,a], [,b]) => b - a)
        .map(([category, count]) => `• ${category.charAt(0).toUpperCase() + category.slice(1)}: ${count}x`)
        .join('\n');

      userEmbed.addFields({
        name: '📂 Actions by Category',
        value: categoryText,
        inline: false
      });
    }

    // Recent Activity
    if (userSummary.recentActivity.length > 0) {
      const recentText = userSummary.recentActivity.slice(0, 8).map((activity, index) => {
        const timestamp = Math.floor(new Date(activity.timestamp).getTime() / 1000);
        const timeString = `<t:${timestamp}:R>`;
        const actionString = this.formatActivity(activity);

        return `${index + 1}. ${timeString}: ${actionString}`;
      }).join('\n');

      userEmbed.addFields({
        name: '📝 Recent Activity',
        value: recentText,
        inline: false
      });
    } else {
      userEmbed.addFields({
        name: '📝 Recent Activity',
        value: 'No recent activity found.',
        inline: false
      });
    }

    await interaction.editReply({ embeds: [userEmbed] });
  },

  formatActivity(activity) {
    const actionMap = {
      'template_export': '📤 Exported server template',
      'template_import': '📥 Imported server template',
      'backup_create': '💾 Created server backup',
      'backup_restore': '🔄 Restored from backup',
      'channel_create': '📺 Created channel',
      'channel_delete': '🗑️ Deleted channel',
      'role_create': '👑 Created role',
      'role_delete': '🚫 Deleted role',
      'user_ban': '🔨 Banned user',
      'user_kick': '👢 Kicked user',
      'user_timeout': '⏰ Timed out user',
      'report_submit': '🚨 Submitted report',
      'question_submit': '❓ Submitted question',
      'suggestion_submit': '💡 Submitted suggestion',
      'owner_add': '👑 Added bot owner',
      'owner_remove': '🚫 Removed bot owner',
      'lockdown_start': '🔒 Started server lockdown',
      'lockdown_end': '🔓 Ended server lockdown',
      'announcement_send': '📢 Sent announcement'
    };

    const baseAction = actionMap[activity.action] || activity.action;

    if (activity.details) {
      if (activity.details.templateName) {
        return `${baseAction}: ${activity.details.templateName}`;
      }
      if (activity.details.channelName) {
        return `${baseAction}: #${activity.details.channelName}`;
      }
      if (activity.details.roleName) {
        return `${baseAction}: @${activity.details.roleName}`;
      }
      if (activity.details.targetUser) {
        return `${baseAction}: ${activity.details.targetUser}`;
      }
      if (activity.details.reason) {
        return `${baseAction} (${activity.details.reason})`;
      }
    }

    return baseAction;
  },

  generateSummary(auditData) {
    const summary = [];
    const actionCounts = {};

    // Count actions
    auditData.forEach(activity => {
      actionCounts[activity.action] = (actionCounts[activity.action] || 0) + 1;
    });

    // Get top actions
    const topActions = Object.entries(actionCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5);

    if (topActions.length > 0) {
      summary.push('**Most Common Actions:**');
      topActions.forEach(([action, count]) => {
        const actionName = this.formatActivity({ action });
        summary.push(`• ${actionName}: ${count}x`);
      });
    }

    // Calculate time span
    if (auditData.length > 1) {
      const firstActivity = new Date(auditData[auditData.length - 1].timestamp);
      const lastActivity = new Date(auditData[0].timestamp);
      const hoursDiff = Math.round((lastActivity - firstActivity) / (1000 * 60 * 60));

      summary.push(`**Time Span:** ${hoursDiff} hours`);
    }

    return summary;
  }
};
