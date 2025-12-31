import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('permissions')
    .setDescription('Interactive permission editor for roles and channels')
    .setDefaultMemberPermissions(0x8) // Administrator
    .addSubcommand(subcommand =>
      subcommand
        .setName('role')
        .setDescription('Edit role permissions')
        .addRoleOption(option =>
          option.setName('role')
            .setDescription('Role to edit permissions for')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('permission')
            .setDescription('Permission to modify')
            .setRequired(true)
            .addChoices(
              { name: 'Administrator', value: 'Administrator' },
              { name: 'Manage Server', value: 'ManageGuild' },
              { name: 'Manage Roles', value: 'ManageRoles' },
              { name: 'Manage Channels', value: 'ManageChannels' },
              { name: 'Manage Messages', value: 'ManageMessages' },
              { name: 'Kick Members', value: 'KickMembers' },
              { name: 'Ban Members', value: 'BanMembers' },
              { name: 'Send Messages', value: 'SendMessages' },
              { name: 'Read Messages', value: 'ViewChannel' },
              { name: 'Add Reactions', value: 'AddReactions' },
              { name: 'Use Voice Activity', value: 'UseVAD' },
              { name: 'Speak', value: 'Speak' },
              { name: 'Mute Members', value: 'MuteMembers' },
              { name: 'Deafen Members', value: 'DeafenMembers' },
              { name: 'Move Members', value: 'MoveMembers' }
            ))
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Allow or deny the permission')
            .setRequired(true)
            .addChoices(
              { name: '✅ Allow', value: 'allow' },
              { name: '❌ Deny', value: 'deny' },
              { name: '🔄 Reset to Default', value: 'reset' }
            )))
    .addSubcommand(subcommand =>
      subcommand
        .setName('channel')
        .setDescription('Edit channel permissions for a role')
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel to edit permissions for')
            .setRequired(true))
        .addRoleOption(option =>
          option.setName('role')
            .setDescription('Role to modify permissions for')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('permission')
            .setDescription('Permission to modify')
            .setRequired(true)
            .addChoices(
              { name: 'Send Messages', value: 'SendMessages' },
              { name: 'Read Messages', value: 'ViewChannel' },
              { name: 'Add Reactions', value: 'AddReactions' },
              { name: 'Use Slash Commands', value: 'UseApplicationCommands' },
              { name: 'Send Messages in Threads', value: 'SendMessagesInThreads' },
              { name: 'Create Public Threads', value: 'CreatePublicThreads' },
              { name: 'Create Private Threads', value: 'CreatePrivateThreads' },
              { name: 'Speak', value: 'Speak' },
              { name: 'Use Voice Activity', value: 'UseVAD' },
              { name: 'Connect', value: 'Connect' }
            ))
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Allow or deny the permission')
            .setRequired(true)
            .addChoices(
              { name: '✅ Allow', value: 'allow' },
              { name: '❌ Deny', value: 'deny' },
              { name: '🔄 Reset to Default', value: 'reset' }
            ))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'permissions';
    const cooldownSeconds = 30; // 30 seconds cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using permissions again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'role') {
      await this.handleRolePermissions(interaction);
    } else if (subcommand === 'channel') {
      await this.handleChannelPermissions(interaction);
    }
  },

  async handleRolePermissions(interaction) {
    const role = interaction.options.getRole('role');
    const permission = interaction.options.getString('permission');
    const action = interaction.options.getString('action');

    // Check if role is manageable
    if (!role.editable) {
      return await interaction.reply({
        content: '❌ I cannot modify this role. It might be higher than my highest role.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    try {
      let newPermissions = role.permissions;

      if (action === 'allow') {
        newPermissions = newPermissions.add(permission);
      } else if (action === 'deny') {
        newPermissions = newPermissions.remove(permission);
      } else if (action === 'reset') {
        // Reset to default - this is complex, for now just acknowledge
        await interaction.editReply({
          content: `🔄 Permission reset functionality for roles is not yet implemented. Use Discord's role settings instead.`,
        });
        return;
      }

      await role.setPermissions(newPermissions);

      const embed = new EmbedBuilder()
        .setTitle('🔐 Role Permission Updated')
        .setDescription(`Successfully ${action === 'allow' ? 'granted' : 'revoked'} permission for ${role}`)
        .addFields(
          { name: '👥 Role', value: role.toString(), inline: true },
          { name: '🔑 Permission', value: permission, inline: true },
          { name: '⚡ Action', value: action === 'allow' ? '✅ Allowed' : '❌ Denied', inline: true }
        )
        .setColor(action === 'allow' ? 0x00ff00 : 0xff0000)
        .setFooter({ text: 'Server Schematic Bot • Permissions' });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Role permission ${action} for ${role.name} (${permission}) in ${interaction.guild.name} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Role permission update error:', error);
      await interaction.editReply({
        content: `❌ Failed to update role permissions: ${error.message}`,
      });
    }
  },

  async handleChannelPermissions(interaction) {
    const channel = interaction.options.getChannel('channel');
    const role = interaction.options.getRole('role');
    const permission = interaction.options.getString('permission');
    const action = interaction.options.getString('action');

    await interaction.deferReply();

    try {
      let permissionValue;
      if (action === 'allow') {
        permissionValue = true;
      } else if (action === 'deny') {
        permissionValue = false;
      } else if (action === 'reset') {
        permissionValue = null; // Reset to default
      }

      await channel.permissionOverwrites.edit(role, {
        [permission]: permissionValue
      });

      const embed = new EmbedBuilder()
        .setTitle('🔐 Channel Permission Updated')
        .setDescription(`Successfully ${action === 'reset' ? 'reset' : (action === 'allow' ? 'granted' : 'revoked')} permission in ${channel}`)
        .addFields(
          { name: '📺 Channel', value: channel.toString(), inline: true },
          { name: '👥 Role', value: role.toString(), inline: true },
          { name: '🔑 Permission', value: permission, inline: true },
          { name: '⚡ Action', value: action === 'allow' ? '✅ Allowed' : action === 'deny' ? '❌ Denied' : '🔄 Reset', inline: true }
        )
        .setColor(action === 'allow' ? 0x00ff00 : action === 'deny' ? 0xff0000 : 0xffa500)
        .setFooter({ text: 'Server Schematic Bot • Permissions' });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Channel permission ${action} for ${role.name} in ${channel.name} (${permission}) in ${interaction.guild.name} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Channel permission update error:', error);
      await interaction.editReply({
        content: `❌ Failed to update channel permissions: ${error.message}`,
      });
    }
  },
};
