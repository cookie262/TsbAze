import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ImportManager from '../managers/importManager.js';
import HistoryManager from '../managers/historyManager.js';
import UIHandler from '../handlers/uiHandler.js';
import logger from '../utils/logger.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
  data: new SlashCommandBuilder()
    .setName('restore')
    .setDescription('Restore server from a backup with preview and confirmation')
    .setDefaultMemberPermissions(0x8), // Administrator

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'restore';
    const cooldownSeconds = 600; // 10 minutes cooldown for dangerous operation

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before performing another restore.`,
        ephemeral: true,
      });
    }

    try {
      const backupsDir = path.join(__dirname, '../../exports/backups');
      if (!fs.existsSync(backupsDir)) {
        return await interaction.reply({
          content: '❌ No backups found. Create a backup first using `/backup`.',
          ephemeral: true,
        });
      }

      const backupFiles = fs.readdirSync(backupsDir)
        .filter(file => file.endsWith('.json'))
        .map(file => {
          const filePath = path.join(backupsDir, file);
          const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          return {
            id: data.backupId,
            name: data.backupName,
            file: file,
            createdAt: data.exportedAt,
            roles: data.roles.length,
            channels: data.channels.length,
          };
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      if (backupFiles.length === 0) {
        return await interaction.reply({
          content: '❌ No backups found. Create a backup first using `/backup`.',
          ephemeral: true,
        });
      }

      const embed = new EmbedBuilder()
        .setTitle('📤 Select Backup to Restore')
        .setDescription('Choose a backup to restore your server from. This action cannot be undone.')
        .setColor(0xffa500)
        .setFooter({ text: '⚠️ This will modify your server structure' });

      const selectMenu = UIHandler.createBackupSelectMenu(backupFiles, 'select_restore_backup');

      await interaction.reply({
        embeds: [embed],
        components: [selectMenu],
        ephemeral: true,
      });

    } catch (error) {
      logger.error('Restore command error:', error);
      await interaction.reply({
        content: '❌ Failed to load backups. Please try again.',
        ephemeral: true,
      });
    }
  },
};
