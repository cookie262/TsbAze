import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('migrate')
    .setDescription('Bulk user/role migration tools')
    .setDefaultMemberPermissions(0x8) // Administrator
    .addSubcommand(subcommand =>
      subcommand
        .setName('roles')
        .setDescription('Migrate users from one role to another')
        .addRoleOption(option =>
          option.setName('from_role')
            .setDescription('Role to migrate users from')
            .setRequired(true))
        .addRoleOption(option =>
          option.setName('to_role')
            .setDescription('Role to migrate users to')
            .setRequired(true))
        .addBooleanOption(option =>
          option.setName('remove_old')
            .setDescription('Remove the old role after migration')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('nickname')
        .setDescription('Bulk change nicknames with pattern')
        .addStringOption(option =>
          option.setName('pattern')
            .setDescription('Nickname pattern (use {username} for original name)')
            .setRequired(true)
            .setMaxLength(32))
        .addRoleOption(option =>
          option.setName('role')
            .setDescription('Apply to users with this role (optional)')
            .setRequired(false))
        .addBooleanOption(option =>
          option.setName('bots_only')
            .setDescription('Apply only to bots')
            .setRequired(false))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'migrate';
    const cooldownSeconds = 120; // 2 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using migrate again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'roles') {
      await this.handleRoleMigration(interaction);
    } else if (subcommand === 'nickname') {
      await this.handleNicknameMigration(interaction);
    }
  },

  async handleRoleMigration(interaction) {
    const fromRole = interaction.options.getRole('from_role');
    const toRole = interaction.options.getRole('to_role');
    const removeOld = interaction.options.getBoolean('remove_old') ?? false;

    if (fromRole.id === toRole.id) {
      return await interaction.reply({
        content: '❌ Cannot migrate to the same role.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const guild = interaction.guild;
    const members = guild.members.cache.filter(member => member.roles.cache.has(fromRole.id));

    if (members.size === 0) {
      return await interaction.editReply({
        content: `❌ No users found with the role ${fromRole.name}.`,
      });
    }

    if (members.size > 100) {
      return await interaction.editReply({
        content: '❌ Cannot migrate more than 100 users at once for safety reasons.',
      });
    }

    let migrated = 0;
    let failed = 0;
    const errors = [];

    // Show confirmation embed
    const confirmEmbed = new EmbedBuilder()
      .setTitle('🔄 Role Migration Confirmation')
      .setDescription(`Ready to migrate ${members.size} users from ${fromRole.name} to ${toRole.name}`)
      .addFields(
        { name: '📊 Users to Migrate', value: members.size.toString(), inline: true },
        { name: '👥 From Role', value: fromRole.name, inline: true },
        { name: '🎯 To Role', value: toRole.name, inline: true },
        { name: '🗑️ Remove Old Role', value: removeOld ? 'Yes' : 'No', inline: true }
      )
      .setColor(0xffa500)
      .setFooter({ text: 'Server Schematic Bot • Migration' });

    const confirmButtons = new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`migrate_confirm_${fromRole.id}_${toRole.id}_${removeOld}`)
          .setLabel('✅ Confirm Migration')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('migrate_cancel')
          .setLabel('❌ Cancel')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [confirmEmbed],
      components: [confirmButtons]
    });
  },

  async handleNicknameMigration(interaction) {
    const pattern = interaction.options.getString('pattern');
    const role = interaction.options.getRole('role');
    const botsOnly = interaction.options.getBoolean('bots_only') ?? false;

    await interaction.deferReply();

    const guild = interaction.guild;
    let members;

    if (botsOnly) {
      members = guild.members.cache.filter(member => member.user.bot);
    } else if (role) {
      members = guild.members.cache.filter(member => member.roles.cache.has(role.id));
    } else {
      members = guild.members.cache;
    }

    if (members.size === 0) {
      return await interaction.editReply({
        content: '❌ No users found matching the criteria.',
      });
    }

    if (members.size > 50) {
      return await interaction.editReply({
        content: '❌ Cannot change nicknames for more than 50 users at once.',
      });
    }

    let changed = 0;
    let failed = 0;
    const errors = [];

    for (const member of members.values()) {
      try {
        const newNickname = pattern.replace('{username}', member.user.username);
        await member.setNickname(newNickname);
        changed++;
        logger.info(`Changed nickname for ${member.user.tag} to ${newNickname}`);
      } catch (error) {
        failed++;
        errors.push(`${member.user.tag}: ${error.message}`);
        logger.warn(`Failed to change nickname for ${member.user.tag}:`, error);
      }
    }

    const embed = new EmbedBuilder()
      .setTitle('🏷️ Nickname Migration Complete')
      .setDescription(`Applied nickname pattern: **${pattern}**`)
      .addFields(
        { name: '✅ Changed', value: changed.toString(), inline: true },
        { name: '❌ Failed', value: failed.toString(), inline: true },
        { name: '📊 Total', value: members.size.toString(), inline: true }
      )
      .setColor(changed > 0 ? 0x00ff00 : 0xff0000)
      .setFooter({ text: 'Server Schematic Bot • Migration' });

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
