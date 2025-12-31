import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import UIHandler from '../handlers/uiHandler.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('template')
    .setDescription('Manage server templates')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    // Check if command is used in a guild
    if (!interaction.guild) {
      return await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true,
      });
    }

    const userId = interaction.user.id;
    const command = 'template';
    const cooldownSeconds = parseInt(process.env.COMMAND_COOLDOWN) || 60;

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    // Check if user is server owner or admin
    if (interaction.user.id !== interaction.guild.ownerId && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return await interaction.reply({
        content: '❌ You must be the server owner or have administrator permissions to use this command.',
        ephemeral: true,
      });
    }

    // Check bot permissions
    const botMember = interaction.guild.members.me;
    const requiredPermissions = [
      PermissionFlagsBits.ManageRoles,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.ViewChannel,
    ];

    const missingPermissions = requiredPermissions.filter(perm => !botMember.permissions.has(perm));

    if (missingPermissions.length > 0) {
      const permNames = missingPermissions.map(perm => PermissionFlagsBits[perm]).join(', ');
      return await interaction.reply({
        content: `❌ The bot is missing the following permissions: ${permNames}`,
        ephemeral: true,
      });
    }

    const embed = UIHandler.createMainEmbed();
    const buttons = UIHandler.createMainButtons();

    await interaction.reply({ embeds: [embed], components: [buttons] });
  },
};
