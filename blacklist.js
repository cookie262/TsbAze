import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import BlacklistManager from '../managers/blacklistManager.js';
import BlacklistRoleManager from '../managers/blacklistRoleManager.js';
import ConfigManager from '../managers/configManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Manage blacklisted words and bypass roles (Admin/Moderator only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a word to the blacklist')
        .addStringOption(option =>
          option.setName('word')
            .setDescription('The word to blacklist')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a word from the blacklist')
        .addStringOption(option =>
          option.setName('word')
            .setDescription('The word to remove')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List all blacklisted words'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('bypass')
        .setDescription('Manage bypass roles')
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Action to perform')
            .setRequired(true)
            .addChoices(
              { name: 'Add Role', value: 'add' },
              { name: 'Remove Role', value: 'remove' },
              { name: 'List Roles', value: 'list' }))
        .addRoleOption(option =>
          option.setName('role')
            .setDescription('Role to add/remove from bypass list')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('settings')
        .setDescription('Configure blacklist settings')
        .addBooleanOption(option =>
          option.setName('enabled')
            .setDescription('Enable/disable blacklist auto-moderation')
            .setRequired(false))
        .addBooleanOption(option =>
          option.setName('auto_delete')
            .setDescription('Automatically delete messages containing blacklisted words')
            .setRequired(false))
        .addStringOption(option =>
          option.setName('severity')
            .setDescription('Warning severity level')
            .setRequired(false)
            .addChoices(
              { name: 'Low', value: 'low' },
              { name: 'Medium', value: 'medium' },
              { name: 'High', value: 'high' })))
    .addSubcommand(subcommand =>
      subcommand
        .setName('user-add')
        .setDescription('Add a user to the blacklist')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('The user to blacklist')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('user-remove')
        .setDescription('Remove a user from the blacklist')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('The user to unblacklist')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('user-list')
        .setDescription('List all blacklisted users')),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'blacklist';
    const cooldownSeconds = 3; // 3 seconds cooldown

    // Check cooldown
    if (!interaction.client.cooldowns) interaction.client.cooldowns = new Map();
    const cooldownKey = `${userId}-${command}`;
    const now = Date.now();
    const cooldownEnd = interaction.client.cooldowns.get(cooldownKey);

    if (cooldownEnd && now < cooldownEnd) {
      const remaining = Math.ceil((cooldownEnd - now) / 1000);
      return await interaction.reply({
        content: `Please wait ${remaining} seconds before using this command again.`,
        ephemeral: true
      });
    }

    interaction.client.cooldowns.set(cooldownKey, now + (cooldownSeconds * 1000));

    try {
      await interaction.deferReply({ ephemeral: true });

      const subcommand = interaction.options.getSubcommand();
      const guildId = interaction.guild.id;
      const moderatorId = interaction.user.id;

      switch (subcommand) {
        case 'add': {
          const word = interaction.options.getString('word');

          try {
            const addedWord = BlacklistManager.addWord(guildId, word, moderatorId);

            const embed = new EmbedBuilder()
              .setTitle('✅ Word Added to Blacklist')
              .setDescription(`Successfully added "${addedWord}" to the blacklist.`)
              .addFields(
                { name: 'Word', value: `\`${addedWord}\``, inline: true },
                { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
              )
              .setColor(0x00ff00)
              .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
          } catch (error) {
            await interaction.editReply({
              content: `❌ ${error.message}`,
              ephemeral: true
            });
          }
          break;
        }

        case 'remove': {
          const word = interaction.options.getString('word');

          try {
            const removedWord = BlacklistManager.removeWord(guildId, word, moderatorId);

            const embed = new EmbedBuilder()
              .setTitle('✅ Word Removed from Blacklist')
              .setDescription(`Successfully removed "${removedWord}" from the blacklist.`)
              .addFields(
                { name: 'Word', value: `\`${removedWord}\``, inline: true },
                { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
              )
              .setColor(0x00ff00)
              .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
          } catch (error) {
            await interaction.editReply({
              content: `❌ ${error.message}`,
              ephemeral: true
            });
          }
          break;
        }

        case 'list': {
          const words = BlacklistManager.getBlacklist(guildId);
          const bypassRoles = BlacklistManager.getBypassRoles(guildId);
          const settings = ConfigManager.getBlacklistSettings(guildId);

          const embed = new EmbedBuilder()
            .setTitle('📋 Blacklist Configuration')
            .setColor(0x3498db)
            .setTimestamp();

          if (words.length > 0) {
            const wordList = words.map(word => `\`${word}\``).join(', ');
            embed.addFields({ name: 'Blacklisted Words', value: wordList.length > 1024 ? wordList.substring(0, 1021) + '...' : wordList });
          } else {
            embed.addFields({ name: 'Blacklisted Words', value: 'None' });
          }

          if (bypassRoles.length > 0) {
            const roleList = bypassRoles.map(roleId => `<@&${roleId}>`).join(', ');
            embed.addFields({ name: 'Bypass Roles', value: roleList });
          } else {
            embed.addFields({ name: 'Bypass Roles', value: 'None' });
          }

          embed.addFields(
            { name: 'Status', value: settings.enabled ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: 'Auto Delete', value: settings.autoDelete ? '✅ Yes' : '❌ No', inline: true },
            { name: 'Warn Severity', value: settings.warnSeverity.charAt(0).toUpperCase() + settings.warnSeverity.slice(1), inline: true }
          );

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'bypass': {
          const action = interaction.options.getString('action');

          if (action === 'list') {
            const bypassRoles = BlacklistManager.getBypassRoles(guildId);

            const embed = new EmbedBuilder()
              .setTitle('🛡️ Blacklist Bypass Roles')
              .setColor(0x3498db)
              .setTimestamp();

            if (bypassRoles.length > 0) {
              const roleList = bypassRoles.map(roleId => `<@&${roleId}>`).join('\n');
              embed.setDescription(roleList);
            } else {
              embed.setDescription('No bypass roles configured.');
            }

            await interaction.editReply({ embeds: [embed] });
          } else {
            const role = interaction.options.getRole('role');
            if (!role) {
              return await interaction.editReply({
                content: '❌ Please specify a role.',
                ephemeral: true
              });
            }

            try {
              let result;
              if (action === 'add') {
                result = BlacklistManager.addBypassRole(guildId, role.id, moderatorId);
                const embed = new EmbedBuilder()
                  .setTitle('✅ Bypass Role Added')
                  .setDescription(`Successfully added ${role} to the bypass list.`)
                  .addFields(
                    { name: 'Role', value: `<@&${result}>`, inline: true },
                    { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
                  )
                  .setColor(0x00ff00)
                  .setTimestamp();
                await interaction.editReply({ embeds: [embed] });
              } else if (action === 'remove') {
                result = BlacklistManager.removeBypassRole(guildId, role.id, moderatorId);
                const embed = new EmbedBuilder()
                  .setTitle('✅ Bypass Role Removed')
                  .setDescription(`Successfully removed ${role} from the bypass list.`)
                  .addFields(
                    { name: 'Role', value: `<@&${result}>`, inline: true },
                    { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
                  )
                  .setColor(0x00ff00)
                  .setTimestamp();
                await interaction.editReply({ embeds: [embed] });
              }
            } catch (error) {
              await interaction.editReply({
                content: `❌ ${error.message}`,
                ephemeral: true
              });
            }
          }
          break;
        }

        case 'settings': {
          const enabled = interaction.options.getBoolean('enabled');
          const autoDelete = interaction.options.getBoolean('auto_delete');
          const severity = interaction.options.getString('severity');

          const settings = {};
          if (enabled !== null) settings.enabled = enabled;
          if (autoDelete !== null) settings.autoDelete = autoDelete;
          if (severity) settings.warnSeverity = severity;

          if (Object.keys(settings).length === 0) {
            return await interaction.editReply({
              content: '❌ Please specify at least one setting to update.',
              ephemeral: true
            });
          }

          try {
            const updatedSettings = BlacklistManager.updateSettings(guildId, settings, moderatorId);

            const embed = new EmbedBuilder()
              .setTitle('✅ Blacklist Settings Updated')
              .setDescription('Successfully updated blacklist configuration.')
              .setColor(0x00ff00)
              .setTimestamp();

            const fields = [];
            if (updatedSettings.blacklistEnabled !== undefined) {
              fields.push({ name: 'Enabled', value: updatedSettings.blacklistEnabled ? '✅ Yes' : '❌ No', inline: true });
            }
            if (updatedSettings.blacklistAutoDelete !== undefined) {
              fields.push({ name: 'Auto Delete', value: updatedSettings.blacklistAutoDelete ? '✅ Yes' : '❌ No', inline: true });
            }
            if (updatedSettings.blacklistWarnSeverity) {
              fields.push({ name: 'Warn Severity', value: updatedSettings.blacklistWarnSeverity.charAt(0).toUpperCase() + updatedSettings.blacklistWarnSeverity.slice(1), inline: true });
            }

            if (fields.length > 0) {
              embed.addFields(fields);
            }

            await interaction.editReply({ embeds: [embed] });
          } catch (error) {
            await interaction.editReply({
              content: `❌ Failed to update settings: ${error.message}`,
              ephemeral: true
            });
          }
          break;
        }

        case 'user-add': {
          // Send immediate response
          await interaction.editReply({
            content: '🔄 Adding user to blacklist...',
            ephemeral: true
          });

          const user = interaction.options.getUser('user');

          try {
            const role = await BlacklistRoleManager.assignBlacklistRole(interaction.guild, user.id, moderatorId);

            const embed = new EmbedBuilder()
              .setTitle('✅ User Added to Blacklist')
              .setDescription(`Successfully blacklisted ${user}.`)
              .addFields(
                { name: 'User', value: `<@${user.id}>`, inline: true },
                { name: 'Role Assigned', value: `<@&${role.id}>`, inline: true },
                { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
              )
              .setColor(0x00ff00)
              .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
          } catch (error) {
            await interaction.editReply({
              content: `❌ ${error.message}`,
              ephemeral: true
            });
          }
          break;
        }

        case 'user-remove': {
          const user = interaction.options.getUser('user');

          try {
            const role = await BlacklistRoleManager.removeBlacklistRole(interaction.guild, user.id, moderatorId);

            const embed = new EmbedBuilder()
              .setTitle('✅ User Removed from Blacklist')
              .setDescription(`Successfully unblacklisted ${user}.`)
              .addFields(
                { name: 'User', value: `<@${user.id}>`, inline: true },
                { name: 'Role Removed', value: `<@&${role.id}>`, inline: true },
                { name: 'Moderator', value: `<@${moderatorId}>`, inline: true }
              )
              .setColor(0x00ff00)
              .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
          } catch (error) {
            await interaction.editReply({
              content: `❌ ${error.message}`,
              ephemeral: true
            });
          }
          break;
        }

        case 'user-list': {
          const blacklistedUsers = ConfigManager.getBlacklistedUsers(guildId);

          const embed = new EmbedBuilder()
            .setTitle('🚫 Blacklisted Users')
            .setColor(0x3498db)
            .setTimestamp();

          if (blacklistedUsers.length > 0) {
            const userList = blacklistedUsers.map(userId => `<@${userId}>`).join('\n');
            embed.setDescription(userList);
            embed.addFields({ name: 'Total Blacklisted', value: `${blacklistedUsers.length}`, inline: true });
          } else {
            embed.setDescription('No users are currently blacklisted.');
          }

          await interaction.editReply({ embeds: [embed] });
          break;
        }
      }

    } catch (error) {
      logger.error('Blacklist command error:', error);
      await interaction.editReply({
        content: '❌ An error occurred while processing the blacklist command.',
        ephemeral: true
      });
    }
  }
};
