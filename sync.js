import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ExportManager from '../managers/exportManager.js';
import ImportManager from '../managers/importManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('sync')
    .setDescription('Sync server structure to match a template')
    .addStringOption(option =>
      option.setName('template')
        .setDescription('Template file to sync to')
        .setRequired(true)
        .setAutocomplete(true))
    .addBooleanOption(option =>
      option.setName('keep_old')
        .setDescription('Keep existing channels/roles not in template')
        .setRequired(false))
    .addBooleanOption(option =>
      option.setName('force')
        .setDescription('Force sync even if destructive changes are needed')
        .setRequired(false)),

  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);

    if (focusedOption.name === 'template') {
      const fs = await import('fs');
      const path = await import('path');
      const { fileURLToPath } = await import('url');

      const __filename = fileURLToPath(import.meta.url);
      const __dirname = path.dirname(__filename);
      const exportsDir = path.join(__dirname, '../../exports');

      let choices = [];
      try {
        if (fs.existsSync(exportsDir)) {
          const files = fs.readdirSync(exportsDir)
            .filter(file => file.endsWith('.json'))
            .slice(0, 25);

          choices = files.map(file => ({
            name: file.replace('.json', ''),
            value: file
          }));
        }
      } catch (error) {
        logger.error('Error loading template files for autocomplete:', error);
      }

      await interaction.respond(choices);
    }
  },

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'sync';
    const cooldownSeconds = 300; // 5 minutes cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using sync again.`,
        ephemeral: true,
      });
    }

    const templateFile = interaction.options.getString('template');
    const keepOld = interaction.options.getBoolean('keep_old') ?? false;
    const force = interaction.options.getBoolean('force') ?? false;

    await interaction.deferReply();

    try {
      const fs = await import('fs');
      const path = await import('path');
      const { fileURLToPath } = await import('url');

      const __filename = fileURLToPath(import.meta.url);
      const __dirname = path.dirname(__filename);
      const templatePath = path.join(__dirname, '../../exports', templateFile);

      if (!fs.existsSync(templatePath)) {
        return await interaction.editReply({
          content: '❌ Template file not found. Please check the template name.',
        });
      }

      const templateData = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
      const guild = interaction.guild;

      // Analyze what changes will be made
      const currentChannels = guild.channels.cache.size;
      const currentRoles = guild.roles.cache.size;
      const templateChannels = templateData.channels?.length || 0;
      const templateRoles = templateData.roles?.length || 0;

      const embed = new EmbedBuilder()
        .setTitle('🔄 Server Sync Analysis')
        .setDescription(`Analyzing sync from template: **${templateFile.replace('.json', '')}**`)
        .addFields(
          { name: '📊 Current Server', value: `${currentChannels} channels\n${currentRoles} roles`, inline: true },
          { name: '📄 Template', value: `${templateChannels} channels\n${templateRoles} roles`, inline: true },
          { name: '⚙️ Options', value: `Keep Old: ${keepOld ? 'Yes' : 'No'}\nForce: ${force ? 'Yes' : 'No'}`, inline: true }
        )
        .setColor(0x3498db)
        .setFooter({ text: 'Server Schematic Bot • Sync Analysis' });

      await interaction.editReply({ embeds: [embed] });

      // Perform the sync
      const importOptions = {
        channels: true,
        roles: true,
        permissions: true,
        settings: true
      };

      const progress = await ImportManager.importServer(guild, templateData, importOptions, keepOld ? 'keep' : 'replace');

      const resultEmbed = new EmbedBuilder()
        .setTitle('✅ Server Sync Complete')
        .setDescription(`Successfully synced server to template: **${templateFile.replace('.json', '')}**`)
        .addFields(
          { name: '📺 Channels', value: `${progress.channelsCreated || 0} created\n${progress.channelsUpdated || 0} updated`, inline: true },
          { name: '👥 Roles', value: `${progress.rolesCreated || 0} created\n${progress.rolesUpdated || 0} updated`, inline: true },
          { name: '⚙️ Settings', value: 'Updated', inline: true }
        )
        .setColor(0x00ff00)
        .setFooter({ text: 'Server Schematic Bot • Sync Complete' });

      await interaction.editReply({ embeds: [resultEmbed] });

      logger.info(`Server sync completed for ${guild.name} by ${interaction.user.tag} using template ${templateFile}`);

    } catch (error) {
      logger.error('Sync command error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Sync Failed')
        .setDescription('An error occurred while syncing the server.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  },
};
