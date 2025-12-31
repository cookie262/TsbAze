import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ExportManager from '../managers/exportManager.js';
import ImportManager from '../managers/importManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('clone')
    .setDescription('Clone server structure to a new server')
    .addStringOption(option =>
      option.setName('target_server_id')
        .setDescription('The ID of the server to clone to')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('clone_type')
        .setDescription('What to clone')
        .setRequired(false)
        .addChoices(
          { name: 'Everything', value: 'full' },
          { name: 'Channels Only', value: 'channels' },
          { name: 'Roles Only', value: 'roles' },
          { name: 'Settings Only', value: 'settings' }
        ))
    .addBooleanOption(option =>
      option.setName('include_permissions')
        .setDescription('Include permission overwrites')
        .setRequired(false))
    .addBooleanOption(option =>
      option.setName('dry_run')
        .setDescription('Preview changes without applying them')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'clone';
    const cooldownSeconds = 300; // 5 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const targetServerId = interaction.options.getString('target_server_id');
    const cloneType = interaction.options.getString('clone_type') || 'full';
    const includePermissions = interaction.options.getBoolean('include_permissions') ?? true;
    const dryRun = interaction.options.getBoolean('dry_run') ?? false;

    // Check if user is owner of both servers
    try {
      const sourceGuild = interaction.guild;
      const targetGuild = await interaction.client.guilds.fetch(targetServerId);

      if (!targetGuild) {
        return await interaction.reply({
          content: '❌ Target server not found. Please check the server ID.',
          ephemeral: true,
        });
      }

      // Check ownership permissions
      const sourceOwner = sourceGuild.ownerId === interaction.user.id;
      const targetOwner = targetGuild.ownerId === interaction.user.id;

      if (!sourceOwner) {
        return await interaction.reply({
          content: '❌ You must be the owner of the source server to clone it.',
          ephemeral: true,
        });
      }

      if (!targetOwner) {
        return await interaction.reply({
          content: '❌ You must be the owner of the target server to clone to it.',
          ephemeral: true,
        });
      }

      await interaction.deferReply();

      // Export source server
      const exportData = await ExportManager.exportServer(sourceGuild);

      // Prepare import options based on clone type
      const importOptions = {
        channels: cloneType === 'full' || cloneType === 'channels',
        roles: cloneType === 'full' || cloneType === 'roles',
        permissions: includePermissions,
        settings: cloneType === 'full' || cloneType === 'settings'
      };

      if (dryRun) {
        // Preview mode
        const previewEmbed = new EmbedBuilder()
          .setTitle('🔍 Clone Preview')
          .setDescription(`Preview of cloning **${sourceGuild.name}** to **${targetGuild.name}**`)
          .addFields(
            { name: '📋 Clone Type', value: cloneType, inline: true },
            { name: '🔒 Include Permissions', value: includePermissions ? 'Yes' : 'No', inline: true },
            { name: '👀 Preview Mode', value: 'Enabled', inline: true },
            { name: '📊 Roles to Clone', value: exportData.roles?.length?.toString() || '0', inline: true },
            { name: '📺 Channels to Clone', value: exportData.channels?.length?.toString() || '0', inline: true },
            { name: '😀 Emojis to Clone', value: exportData.emojis?.length?.toString() || '0', inline: true }
          )
          .setColor(0x5865f2)
          .setFooter({ text: 'This is a preview - no changes will be made' });

        const confirmButtons = new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId(`confirm_clone_${targetServerId}_${cloneType}_${includePermissions}`)
              .setLabel('✅ Proceed with Clone')
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId('cancel_clone')
              .setLabel('❌ Cancel')
              .setStyle(ButtonStyle.Secondary)
          );

        await interaction.editReply({
          embeds: [previewEmbed],
          components: [confirmButtons]
        });
      } else {
        // Direct clone
        const progress = await ImportManager.importServer(targetGuild, exportData, importOptions);

        const successEmbed = new EmbedBuilder()
          .setTitle('✅ Clone Complete')
          .setDescription(`Successfully cloned **${sourceGuild.name}** to **${targetGuild.name}**`)
          .addFields(
            { name: '📋 Clone Type', value: cloneType, inline: true },
            { name: '🔒 Permissions Included', value: includePermissions ? 'Yes' : 'No', inline: true },
            { name: '📊 Roles Created', value: progress.rolesCreated?.toString() || '0', inline: true },
            { name: '📺 Channels Created', value: progress.channelsCreated?.toString() || '0', inline: true }
          )
          .setColor(0x00ff00)
          .setFooter({ text: 'Server Schematic Bot • Clone Operation' });

        await interaction.editReply({ embeds: [successEmbed] });

        logger.info(`Server cloned: ${sourceGuild.name} -> ${targetGuild.name} by ${interaction.user.tag}`);
      }

    } catch (error) {
      logger.error('Clone error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Clone Failed')
        .setDescription('An error occurred while cloning the server.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },
};
