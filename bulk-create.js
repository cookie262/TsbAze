import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('bulk-create')
    .setDescription('Mass create channels and roles')
    .setDefaultMemberPermissions(0x8) // Administrator
    .addSubcommand(subcommand =>
      subcommand
        .setName('channels')
        .setDescription('Create multiple channels at once')
        .addStringOption(option =>
          option.setName('names')
            .setDescription('Channel names separated by commas')
            .setRequired(true)
            .setMaxLength(1000))
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Channel type')
            .setRequired(true)
            .addChoices(
              { name: 'Text Channels', value: 'text' },
              { name: 'Voice Channels', value: 'voice' },
              { name: 'Categories', value: 'category' }
            ))
        .addStringOption(option =>
          option.setName('category')
            .setDescription('Parent category (optional)')
            .setRequired(false)
            .setAutocomplete(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('roles')
        .setDescription('Create multiple roles at once')
        .addStringOption(option =>
          option.setName('names')
            .setDescription('Role names separated by commas')
            .setRequired(true)
            .setMaxLength(1000))
        .addStringOption(option =>
          option.setName('color')
            .setDescription('Role color (hex code)')
            .setRequired(false)
            .setMaxLength(7))
        .addBooleanOption(option =>
          option.setName('mentionable')
            .setDescription('Make roles mentionable')
            .setRequired(false))),

  async autocomplete(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const focusedOption = interaction.options.getFocused(true);

    if (subcommand === 'channels' && focusedOption.name === 'category') {
      const categories = interaction.guild.channels.cache
        .filter(ch => ch.type === 4) // Category channels
        .map(ch => ({
          name: ch.name,
          value: ch.id
        }))
        .slice(0, 25);

      await interaction.respond(categories);
    }
  },

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'bulk-create';
    const cooldownSeconds = 60; // 1 minute cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using bulk-create again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'channels') {
      await this.handleBulkChannels(interaction);
    } else if (subcommand === 'roles') {
      await this.handleBulkRoles(interaction);
    }
  },

  async handleBulkChannels(interaction) {
    const names = interaction.options.getString('names');
    const type = interaction.options.getString('type');
    const categoryId = interaction.options.getString('category');

    const channelNames = names.split(',').map(name => name.trim()).filter(name => name.length > 0);

    if (channelNames.length === 0) {
      return await interaction.reply({
        content: '❌ No valid channel names provided.',
        ephemeral: true,
      });
    }

    if (channelNames.length > 50) {
      return await interaction.reply({
        content: '❌ Cannot create more than 50 channels at once.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const guild = interaction.guild;
    let created = 0;
    let failed = 0;
    const errors = [];

    for (const channelName of channelNames) {
      try {
        let channelType;
        switch (type) {
          case 'text': channelType = 0; break;
          case 'voice': channelType = 2; break;
          case 'category': channelType = 4; break;
        }

        const channelData = {
          name: channelName,
          type: channelType
        };

        if (categoryId && type !== 'category') {
          channelData.parent = categoryId;
        }

        await guild.channels.create(channelData);
        created++;
        logger.info(`Bulk created channel: ${channelName} in ${guild.name}`);
      } catch (error) {
        failed++;
        errors.push(`${channelName}: ${error.message}`);
        logger.warn(`Failed to create channel ${channelName}:`, error);
      }
    }

    const embed = new EmbedBuilder()
      .setTitle('📺 Bulk Channel Creation')
      .setDescription(`Created ${created} channels (${type})`)
      .addFields(
        { name: '✅ Created', value: created.toString(), inline: true },
        { name: '❌ Failed', value: failed.toString(), inline: true },
        { name: '📊 Total', value: channelNames.length.toString(), inline: true }
      )
      .setColor(created > 0 ? 0x00ff00 : 0xff0000)
      .setFooter({ text: 'Server Schematic Bot • Bulk Create' });

    if (errors.length > 0 && errors.length <= 3) {
      embed.addFields({
        name: '⚠️ Errors',
        value: errors.slice(0, 3).join('\n'),
        inline: false
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async handleBulkRoles(interaction) {
    const names = interaction.options.getString('names');
    const color = interaction.options.getString('color');
    const mentionable = interaction.options.getBoolean('mentionable') ?? false;

    const roleNames = names.split(',').map(name => name.trim()).filter(name => name.length > 0);

    if (roleNames.length === 0) {
      return await interaction.reply({
        content: '❌ No valid role names provided.',
        ephemeral: true,
      });
    }

    if (roleNames.length > 50) {
      return await interaction.reply({
        content: '❌ Cannot create more than 50 roles at once.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const guild = interaction.guild;
    let created = 0;
    let failed = 0;
    const errors = [];

    for (const roleName of roleNames) {
      try {
        const roleData = {
          name: roleName,
          mentionable: mentionable
        };

        if (color && /^#[0-9A-F]{6}$/i.test(color)) {
          roleData.color = parseInt(color.slice(1), 16);
        }

        await guild.roles.create(roleData);
        created++;
        logger.info(`Bulk created role: ${roleName} in ${guild.name}`);
      } catch (error) {
        failed++;
        errors.push(`${roleName}: ${error.message}`);
        logger.warn(`Failed to create role ${roleName}:`, error);
      }
    }

    const embed = new EmbedBuilder()
      .setTitle('👥 Bulk Role Creation')
      .setDescription(`Created ${created} roles`)
      .addFields(
        { name: '✅ Created', value: created.toString(), inline: true },
        { name: '❌ Failed', value: failed.toString(), inline: true },
        { name: '📊 Total', value: roleNames.length.toString(), inline: true }
      )
      .setColor(created > 0 ? 0x00ff00 : 0xff0000)
      .setFooter({ text: 'Server Schematic Bot • Bulk Create' });

    if (errors.length > 0 && errors.length <= 3) {
      embed.addFields({
        name: '⚠️ Errors',
        value: errors.slice(0, 3).join('\n'),
        inline: false
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
};
