import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const historyFilePath = path.join(__dirname, '../../history.json');

class HistoryManager {
  static getHistory(guildId, limit = 25) {
    try {
      if (!fs.existsSync(historyFilePath)) {
        return [];
      }
      const data = fs.readFileSync(historyFilePath, 'utf8');
      const allHistory = JSON.parse(data);
      return allHistory.filter(entry => entry.guildId === guildId).slice(-limit);
    } catch (error) {
      console.error('Error reading history:', error);
      return [];
    }
  }

  static logAction(guildId, action, details, userId) {
    try {
      let history = [];
      if (fs.existsSync(historyFilePath)) {
        const data = fs.readFileSync(historyFilePath, 'utf8');
        history = JSON.parse(data);
      }

      const entry = {
        guildId,
        action,
        details,
        userId,
        timestamp: new Date().toISOString()
      };

      history.push(entry);

      // Keep only last 1000 entries per guild
      const guildHistory = history.filter(entry => entry.guildId === guildId);
      if (guildHistory.length > 1000) {
        history = history.filter(entry => entry.guildId !== guildId);
        history.push(...guildHistory.slice(-1000));
      }

      fs.writeFileSync(historyFilePath, JSON.stringify(history, null, 2));
    } catch (error) {
      console.error('Error logging action:', error);
    }
  }

  static clearHistory(guildId) {
    try {
      if (!fs.existsSync(historyFilePath)) {
        return;
      }
      const data = fs.readFileSync(historyFilePath, 'utf8');
      let history = JSON.parse(data);
      history = history.filter(entry => entry.guildId !== guildId);
      fs.writeFileSync(historyFilePath, JSON.stringify(history, null, 2));
    } catch (error) {
      console.error('Error clearing history:', error);
      throw error;
    }
  }

  // Enhanced audit methods for comprehensive historical insights
  static getAuditLog(guildId, hours = 24, filter = 'all', userId = null) {
    try {
      if (!fs.existsSync(historyFilePath)) {
        return [];
      }
      const data = fs.readFileSync(historyFilePath, 'utf8');
      const allHistory = JSON.parse(data);
      const guildHistory = allHistory.filter(entry => entry.guildId === guildId);

      // Filter by time
      const cutoffTime = new Date(Date.now() - (hours * 60 * 60 * 1000));
      let filteredHistory = guildHistory.filter(entry =>
        new Date(entry.timestamp) >= cutoffTime
      );

      // Filter by user
      if (userId) {
        filteredHistory = filteredHistory.filter(entry => entry.userId === userId);
      }

      // Filter by event type
      if (filter !== 'all') {
        filteredHistory = filteredHistory.filter(entry => this.getEventCategory(entry.action) === filter);
      }

      // Sort by timestamp (newest first)
      return filteredHistory.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (error) {
      console.error('Error getting audit log:', error);
      return [];
    }
  }

  static getEventCategory(action) {
    const categories = {
      // Template operations
      template: ['template_export', 'template_import', 'template_create', 'template_update', 'template_delete'],

      // Backup operations
      backup: ['backup_create', 'backup_restore', 'backup_delete', 'backup_download'],

      // Moderation actions
      moderation: [
        'user_ban', 'user_kick', 'user_timeout', 'user_warn', 'user_mute', 'user_unmute',
        'user_blacklisted', 'user_unblacklisted', 'blacklist_role_created', 'blacklist_role_configured',
        'channel_lock', 'channel_unlock', 'server_lockdown_start', 'server_lockdown_end',
        'message_delete', 'message_bulk_delete', 'role_create', 'role_delete', 'role_update'
      ],

      // Owner actions
      owner: ['owner_add', 'owner_remove', 'bot_config_update', 'security_settings_update'],

      // User reports and submissions
      reports: ['report_submit', 'question_submit', 'suggestion_submit', 'bug_report'],

      // Security events
      security: [
        'raid_detected', 'spam_detected', 'anti_raid_triggered', 'verification_failed',
        'suspicious_activity', 'security_alert', 'unauthorized_access'
      ],

      // Administrative actions
      admin: [
        'channel_create', 'channel_delete', 'channel_update', 'role_create', 'role_delete',
        'role_update', 'permission_update', 'server_settings_update', 'invite_create',
        'invite_delete', 'webhook_create', 'webhook_delete'
      ]
    };

    for (const [category, actions] of Object.entries(categories)) {
      if (actions.includes(action)) {
        return category;
      }
    }
    return 'other';
  }

  static getHistoricalInsights(guildId, days = 7) {
    try {
      if (!fs.existsSync(historyFilePath)) {
        return this.getEmptyInsights();
      }
      const data = fs.readFileSync(historyFilePath, 'utf8');
      const allHistory = JSON.parse(data);
      const guildHistory = allHistory.filter(entry => entry.guildId === guildId);

      const cutoffTime = new Date(Date.now() - (days * 24 * 60 * 60 * 1000));
      const recentHistory = guildHistory.filter(entry =>
        new Date(entry.timestamp) >= cutoffTime
      );

      return this.analyzeHistoricalData(recentHistory, days);
    } catch (error) {
      console.error('Error getting historical insights:', error);
      return this.getEmptyInsights();
    }
  }

  static analyzeHistoricalData(history, days) {
    const insights = {
      totalEvents: history.length,
      eventsPerDay: Math.round(history.length / days),
      topActions: {},
      topUsers: {},
      hourlyDistribution: new Array(24).fill(0),
      dailyDistribution: new Array(7).fill(0),
      trends: {},
      riskIndicators: []
    };

    // Analyze actions and users
    history.forEach(entry => {
      // Count actions
      insights.topActions[entry.action] = (insights.topActions[entry.action] || 0) + 1;

      // Count users
      if (entry.userId) {
        insights.topUsers[entry.userId] = (insights.topUsers[entry.userId] || 0) + 1;
      }

      // Hourly distribution
      const hour = new Date(entry.timestamp).getHours();
      insights.hourlyDistribution[hour]++;

      // Daily distribution (0 = Sunday, 6 = Saturday)
      const day = new Date(entry.timestamp).getDay();
      insights.dailyDistribution[day]++;
    });

    // Calculate trends (compare first half vs second half of period)
    const midpoint = Math.floor(history.length / 2);
    const firstHalf = history.slice(0, midpoint);
    const secondHalf = history.slice(midpoint);

    const firstHalfActions = {};
    const secondHalfActions = {};

    firstHalf.forEach(entry => {
      firstHalfActions[entry.action] = (firstHalfActions[entry.action] || 0) + 1;
    });

    secondHalf.forEach(entry => {
      secondHalfActions[entry.action] = (secondHalfActions[entry.action] || 0) + 1;
    });

    // Identify trends
    Object.keys(insights.topActions).forEach(action => {
      const firstCount = firstHalfActions[action] || 0;
      const secondCount = secondHalfActions[action] || 0;
      const change = secondCount - firstCount;

      if (Math.abs(change) >= 2) { // Significant change threshold
        insights.trends[action] = {
          change,
          direction: change > 0 ? 'increasing' : 'decreasing',
          percentage: firstCount > 0 ? Math.round((change / firstCount) * 100) : (change > 0 ? 100 : -100)
        };
      }
    });

    // Risk indicators
    const moderationActions = history.filter(entry =>
      this.getEventCategory(entry.action) === 'moderation'
    ).length;

    const securityActions = history.filter(entry =>
      this.getEventCategory(entry.action) === 'security'
    ).length;

    if (moderationActions > history.length * 0.3) {
      insights.riskIndicators.push('High moderation activity detected');
    }

    if (securityActions > history.length * 0.2) {
      insights.riskIndicators.push('Elevated security events');
    }

    // Peak activity hours
    const maxHourlyActivity = Math.max(...insights.hourlyDistribution);
    const peakHour = insights.hourlyDistribution.indexOf(maxHourlyActivity);
    insights.peakActivityHour = peakHour;

    return insights;
  }

  static getEmptyInsights() {
    return {
      totalEvents: 0,
      eventsPerDay: 0,
      topActions: {},
      topUsers: {},
      hourlyDistribution: new Array(24).fill(0),
      dailyDistribution: new Array(7).fill(0),
      trends: {},
      riskIndicators: [],
      peakActivityHour: null
    };
  }

  static getUserActivitySummary(guildId, userId, days = 30) {
    try {
      if (!fs.existsSync(historyFilePath)) {
        return { totalActions: 0, actionsByType: {}, recentActivity: [] };
      }
      const data = fs.readFileSync(historyFilePath, 'utf8');
      const allHistory = JSON.parse(data);
      const userHistory = allHistory.filter(entry =>
        entry.guildId === guildId && entry.userId === userId
      );

      const cutoffTime = new Date(Date.now() - (days * 24 * 60 * 60 * 1000));
      const recentUserHistory = userHistory.filter(entry =>
        new Date(entry.timestamp) >= cutoffTime
      );

      const actionsByType = {};
      recentUserHistory.forEach(entry => {
        const category = this.getEventCategory(entry.action);
        actionsByType[category] = (actionsByType[category] || 0) + 1;
      });

      return {
        totalActions: recentUserHistory.length,
        actionsByType,
        recentActivity: recentUserHistory.slice(-10).reverse() // Most recent first
      };
    } catch (error) {
      console.error('Error getting user activity summary:', error);
      return { totalActions: 0, actionsByType: {}, recentActivity: [] };
    }
  }
}

export default HistoryManager;
