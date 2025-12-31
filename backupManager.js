import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class BackupManager {
  constructor() {
    this.backupsDir = path.join(__dirname, '../../backups');
    this.ensureBackupsDirectory();
  }

  ensureBackupsDirectory() {
    if (!fs.existsSync(this.backupsDir)) {
      fs.mkdirSync(this.backupsDir, { recursive: true });
      logger.info('Created backups directory');
    }
  }

  async createBackup(guild, options = {}) {
    try {
      const backupId = `backup_${Date.now()}_${guild.id}`;
      const backupData = {
        id: backupId,
        serverId: guild.id,
        serverName: guild.name,
        createdAt: new Date().toISOString(),
        createdBy: options.userId || 'system',
        version: '1.0',
        data: {}
      };

      // Backup roles
      backupData.data.roles = guild.roles.cache
        .filter(role => !role.managed && role.id !== guild.id)
        .map(role => ({
          id: role.id,
          name: role.name,
          color: role.color,
          hoist: role.hoist,
          position: role.position,
          permissions: role.permissions.toArray(),
          mentionable: role.mentionable
        }));

      // Backup channels
      backupData.data.channels = guild.channels.cache
        .filter(channel => channel.id !== guild.id)
        .map(channel => ({
          id: channel.id,
          name: channel.name,
          type: channel.type,
          position: channel.position,
          parentId: channel.parentId,
          topic: channel.topic,
          nsfw: channel.nsfw,
          bitrate: channel.bitrate,
          userLimit: channel.userLimit,
          rateLimitPerUser: channel.rateLimitPerUser,
          permissionOverwrites: channel.permissionOverwrites.cache.map(overwrite => ({
            id: overwrite.id,
            type: overwrite.type,
            allow: overwrite.allow.toArray(),
            deny: overwrite.deny.toArray()
          }))
        }));

      // Backup emojis
      backupData.data.emojis = guild.emojis.cache.map(emoji => ({
        id: emoji.id,
        name: emoji.name,
        animated: emoji.animated,
        url: emoji.url
      }));

      // Save backup file
      const backupPath = path.join(this.backupsDir, `${backupId}.json`);
      fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2));

      logger.info(`Backup created: ${backupId} for server ${guild.name}`);
      return backupData;
    } catch (error) {
      logger.error('Error creating backup:', error);
      throw error;
    }
  }

  async getBackups(guildId) {
    try {
      const files = fs.readdirSync(this.backupsDir)
        .filter(file => file.endsWith('.json') && file.includes(`_${guildId}`))
        .map(file => {
          const filePath = path.join(this.backupsDir, file);
          const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          return {
            ...data,
            fileName: file,
            fileSize: fs.statSync(filePath).size
          };
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      return files;
    } catch (error) {
      logger.error('Error getting backups:', error);
      return [];
    }
  }

  async getBackup(backupId) {
    try {
      const backupPath = path.join(this.backupsDir, `${backupId}.json`);
      if (!fs.existsSync(backupPath)) {
        throw new Error('Backup not found');
      }

      const backupData = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      return backupData;
    } catch (error) {
      logger.error('Error getting backup:', error);
      throw error;
    }
  }

  async deleteBackup(backupId) {
    try {
      const backupPath = path.join(this.backupsDir, `${backupId}.json`);
      if (fs.existsSync(backupPath)) {
        fs.unlinkSync(backupPath);
        logger.info(`Backup deleted: ${backupId}`);
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Error deleting backup:', error);
      throw error;
    }
  }

  async scheduleBackup(guild, intervalHours, options = {}) {
    // This would integrate with a job scheduler like node-cron
    // For now, just create an immediate backup
    return await this.createBackup(guild, options);
  }

  async validateBackup(backupId) {
    try {
      const backup = await this.getBackup(backupId);
      const issues = [];

      // Validate structure
      if (!backup.data) issues.push('Missing data section');
      if (!backup.data.roles) issues.push('Missing roles data');
      if (!backup.data.channels) issues.push('Missing channels data');

      // Validate data integrity
      if (backup.data.roles && !Array.isArray(backup.data.roles)) {
        issues.push('Roles data is not an array');
      }
      if (backup.data.channels && !Array.isArray(backup.data.channels)) {
        issues.push('Channels data is not an array');
      }

      return {
        valid: issues.length === 0,
        issues: issues
      };
    } catch (error) {
      return {
        valid: false,
        issues: [`Error validating backup: ${error.message}`]
      };
    }
  }
}

export default new BackupManager();
