import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
  data: new SlashCommandBuilder()
    .setName('backup')
    .setDescription('Create a backup of the server schematic')
    .setDefaultMemberPermissions(0x8) // Administrator
    .addStringOption(option =>
      option.setName('name')
        .setDescription('Name for the backup')
        .setRequired(false))
    .addStringOption(option =>
      option.setName('schedule')
        .setDescription('Schedule for automatic backups (daily, weekly, monthly)')
        .setRequired(false)
        .addChoices(
          { name: 'Daily', value: 'daily' },
          { name: 'Weekly', value: 'weekly' },
          { name: 'Monthly', value: 'monthly' }
        )),

  async execute(interaction) {
    // Check permissions
    if (!interaction.member.permissions.has('Administrator')) {
      return await interaction.reply({
        content: '❌ You need Administrator permissions to use this command.',
        ephemeral: true
      });
    }

    await interaction.deferReply();

    try {
      const backupName = interaction.options.getString('name') || `backup_${Date.now()}`;
      const schedule = interaction.options.getString('schedule');

      // Create backup directory if it doesn't exist
      const backupDir = path.join(__dirname, '../../backups');
      await fs.mkdir(backupDir, { recursive: true });

      // Get server data
      const guild = interaction.guild;
      const serverData = {
        name: guild.name,
        id: guild.id,
        channels: [],
        roles: [],
        backupDate: new Date().toISOString(),
        backupName: backupName
      };

      // Collect channel data
      guild.channels.cache.forEach(channel => {
        serverData.channels.push({
          id: channel.id,
          name: channel.name,
          type: channel.type,
          position: channel.position,
          parentId: channel.parentId,
          permissions: channel.permissionOverwrites.cache.map(perm => ({
            id: perm.id,
            type: perm.type,
            allow: perm.allow.toArray(),
            deny: perm.deny.toArray()
          }))
        });
      });

      // Collect role data
      guild.roles.cache.forEach(role => {
        serverData.roles.push({
          id: role.id,
          name: role.name,
          color: role.color,
          hoist: role.hoist,
          position: role.position,
          permissions: role.permissions.toArray(),
          mentionable: role.mentionable
        });
      });

      // Save backup
      const backupPath = path.join(backupDir, `${backupName}.json`);
      await fs.writeFile(backupPath, JSON.stringify(serverData, null, 2));

      // Create embed
      const embed = new EmbedBuilder()
        .setTitle('✅ Server Backup Created')
        .setColor(0x00ff00)
        .addFields(
          { name: '📁 Backup Name', value: backupName, inline: true },
          { name: '📊 Channels Backed Up', value: serverData.channels.length.toString(), inline: true },
          { name: '👥 Roles Backed Up', value: serverData.roles.length.toString(), inline: true }
        )
        .setTimestamp();

      if (schedule) {
        embed.addFields({ name: '⏰ Schedule', value: schedule.charAt(0).toUpperCase() + schedule.slice(1), inline: true });
      }

      // Create buttons
      const row = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('view_backup')
            .setLabel('View Backup')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId('download_backup')
            .setLabel('Download')
            .setStyle(ButtonStyle.Secondary)
        );

      await interaction.editReply({ embeds: [embed], components: [row] });

    } catch (error) {
      console.error('Backup error:', error);
      await interaction.editReply({
        content: '❌ Failed to create backup. Please try again.',
        ephemeral: true
      });
    }
  },
};
