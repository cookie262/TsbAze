import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('health')
    .setDescription('Run a server health check and report issues')
    .setDefaultMemberPermissions(0x8), // Administrator

  async execute(interaction) {
    try {
      const guild = interaction.guild;
      const issues = [];

      // Check for common issues
      const botMember = guild.members.me;

      // Check bot permissions
      const requiredPerms = ['ManageRoles', 'ManageChannels', 'ViewChannel', 'SendMessages'];
      const missingPerms = requiredPerms.filter(perm => !botMember.permissions.has(perm));
      if (missingPerms.length > 0) {
        issues.push(`Missing permissions: ${missingPerms.join(', ')}`);
      }

      // Check for orphaned roles (roles with no members)
      const orphanedRoles = guild.roles.cache.filter(role =>
        !role.managed &&
        role.id !== guild.id &&
        role.members.size === 0 &&
        !role.name.includes('everyone')
      );
      if (orphanedRoles.size > 5) {
        issues.push(`${orphanedRoles.size} orphaned roles found`);
      }

      // Check for empty channels
      const emptyChannels = guild.channels.cache.filter(channel =>
        (channel.type === 0 || channel.type === 2) &&
        (!channel.lastMessageId || channel.members?.size === 0)
      );
      if (emptyChannels.size > 10) {
        issues.push(`${emptyChannels.size} potentially inactive channels`);
      }

      // Check role hierarchy
      const roles = guild.roles.cache.sort((a, b) => b.position - a.position);
      const highestBotRole = botMember.roles.highest;
      const rolesAboveBot = roles.filter(role => role.position > highestBotRole.position);
      if (rolesAboveBot.size > 0) {
        issues.push(`${rolesAboveBot.size} roles above bot that may cause permission issues`);
      }

      // Check for duplicate channel names
      const channelNames = guild.channels.cache.map(ch => ch.name.toLowerCase());
      const duplicates = channelNames.filter((name, index) => channelNames.indexOf(name) !== index);
      if (duplicates.length > 0) {
        issues.push(`Duplicate channel names found: ${[...new Set(duplicates)].join(', ')}`);
      }

      // Create health check response
      const healthScore = Math.max(0, 100 - (issues.length * 20));
      const healthEmoji = healthScore >= 80 ? '🟢' : healthScore >= 60 ? '🟡' : '🔴';

      let response = `${healthEmoji} **Server Health Check**\n\n`;
      response += `**📊 Server Stats:** ${guild.memberCount} members, ${guild.channels.cache.size} channels, ${guild.roles.cache.size} roles\n`;
      response += `**🤖 Bot Status:** ${missingPerms.length === 0 ? '✅ All permissions good' : '❌ Missing permissions'}\n`;
      response += `**⚡ Health Score:** ${healthScore}%\n\n`;

      if (issues.length > 0) {
        response += `**⚠️ Issues Found:**\n`;
        issues.forEach((issue, index) => {
          response += `${index + 1}. ${issue}\n`;
        });
      } else {
        response += `**✅ All Clear:** No health issues detected! Your server is running optimally.`;
      }

      await interaction.reply({ content: response, ephemeral: true });

    } catch (error) {
      logger.error('Health check error:', error);
      await interaction.reply({
        content: '❌ Failed to run health check.',
        ephemeral: true,
      });
    }
  },
};
