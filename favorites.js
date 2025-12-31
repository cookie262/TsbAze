import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import FavoritesManager from '../managers/favoritesManager.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
  data: new SlashCommandBuilder()
    .setName('favorites')
    .setDescription('Manage template favorites')
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List your favorite templates'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a template to favorites')
        .addStringOption(option =>
          option.setName('template')
            .setDescription('Template file to add to favorites')
            .setRequired(true)
            .setAutocomplete(true))
        .addStringOption(option =>
          option.setName('name')
            .setDescription('Custom name for this favorite')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a template from favorites')
        .addStringOption(option =>
          option.setName('favorite')
            .setDescription('Favorite to remove')
            .setRequired(true)
            .setAutocomplete(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('import')
        .setDescription('Import a favorite template')
        .addStringOption(option =>
          option.setName('favorite')
            .setDescription('Favorite template to import')
            .setRequired(true)
            .setAutocomplete(true))
        .addBooleanOption(option =>
          option.setName('keep_old')
            .setDescription('Keep existing channels/roles')
            .setRequired(false))),

  async autocomplete(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const focusedOption = interaction.options.getFocused(true);

    if (subcommand === 'add' && focusedOption.name === 'template') {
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
    } else if ((subcommand === 'remove' || subcommand === 'import') && focusedOption.name === 'favorite') {
      const favorites = await FavoritesManager.getFavorites(interaction.user.id);
      const choices = favorites.slice(0, 25).map(fav => ({
        name: fav.name,
        value: fav.id
      }));

      await interaction.respond(choices);
    }
  },

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'favorites';
    const cooldownSeconds = 30; // 30 seconds cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    try {
      switch (subcommand) {
        case 'list':
          await this.handleList(interaction);
          break;
        case 'add':
          await this.handleAdd(interaction);
          break;
        case 'remove':
          await this.handleRemove(interaction);
          break;
        case 'import':
          await this.handleImport(interaction);
          break;
      }
    } catch (error) {
      logger.error('Favorites command error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Favorites Error')
        .setDescription('An error occurred while managing favorites.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [errorEmbed], ephemeral: true });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  async handleList(interaction) {
    await interaction.deferReply();

    const favorites = await FavoritesManager.getFavorites(interaction.user.id);

    if (favorites.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setTitle('⭐ Favorite Templates')
        .setDescription('You haven\'t added any favorite templates yet.')
        .addFields({
          name: '💡 Getting Started',
          value: 'Use `/favorites add` to add templates to your favorites list for quick access.',
          inline: false
        })
        .setColor(0x5865f2)
        .setFooter({ text: 'Server Schematic Bot • Favorites' });

      return await interaction.editReply({ embeds: [emptyEmbed] });
    }

    const favoritesEmbed = new EmbedBuilder()
      .setTitle('⭐ Your Favorite Templates')
      .setDescription(`You have ${favorites.length} favorite template(s)`)
      .setColor(0x5865f2)
      .setFooter({ text: 'Server Schematic Bot • Favorites' });

    // Group favorites by categories or just list them
    const favoritesList = favorites.map((fav, index) => {
      const addedAt = Math.floor(new Date(fav.addedAt).getTime() / 1000);
      return `${index + 1}. **${fav.name}**\n   📄 ${fav.templateName}\n   📅 Added <t:${addedAt}:R>`;
    }).join('\n\n');

    favoritesEmbed.addFields({
      name: '📋 Your Favorites',
      value: favoritesList.length > 1024 ? favoritesList.substring(0, 1021) + '...' : favoritesList,
      inline: false
    });

    // Create action buttons for quick import
    if (favorites.length > 0 && favorites.length <= 5) {
      const importButtons = new ActionRowBuilder();

      favorites.slice(0, 5).forEach((fav, index) => {
        importButtons.addComponents(
          new ButtonBuilder()
            .setCustomId(`quick_import_fav_${fav.id}`)
            .setLabel(`Import ${fav.name}`)
            .setStyle(ButtonStyle.Secondary)
        );
      });

      await interaction.editReply({ embeds: [favoritesEmbed], components: [importButtons] });
    } else {
      await interaction.editReply({ embeds: [favoritesEmbed] });
    }

    logger.info(`User ${interaction.user.tag} viewed favorites list`);
  },

  async handleAdd(interaction) {
    const templateFile = interaction.options.getString('template');
    const customName = interaction.options.getString('name') || templateFile.replace('.json', '');

    // Check if template exists
    const exportsDir = path.join(__dirname, '../../exports');
    const templatePath = path.join(exportsDir, templateFile);

    if (!fs.existsSync(templatePath)) {
      return await interaction.reply({
        content: '❌ Template file not found. Please check the template name.',
        ephemeral: true,
      });
    }

    // Check if already in favorites
    const existingFavorites = await FavoritesManager.getFavorites(interaction.user.id);
    const alreadyExists = existingFavorites.some(fav => fav.templateName === templateFile);

    if (alreadyExists) {
      return await interaction.reply({
        content: '⚠️ This template is already in your favorites.',
        ephemeral: true,
      });
    }

    // Add to favorites
    const favoriteData = {
      id: `${interaction.user.id}_${Date.now()}`,
      userId: interaction.user.id,
      name: customName,
      templateName: templateFile,
      addedAt: new Date().toISOString()
    };

    await FavoritesManager.addFavorite(favoriteData);

    const successEmbed = new EmbedBuilder()
      .setTitle('✅ Favorite Added')
      .setDescription(`**${customName}** has been added to your favorites!`)
      .addFields(
        { name: '📄 Template', value: templateFile, inline: true },
        { name: '⭐ Favorite Name', value: customName, inline: true }
      )
      .setColor(0x00ff00)
      .setFooter({ text: 'Server Schematic Bot • Favorites' });

    await interaction.reply({ embeds: [successEmbed] });

    logger.info(`User ${interaction.user.tag} added favorite: ${customName} (${templateFile})`);
  },

  async handleRemove(interaction) {
    const favoriteId = interaction.options.getString('favorite');

    const removed = await FavoritesManager.removeFavorite(interaction.user.id, favoriteId);

    if (!removed) {
      return await interaction.reply({
        content: '❌ Favorite not found or already removed.',
        ephemeral: true,
      });
    }

    const successEmbed = new EmbedBuilder()
      .setTitle('✅ Favorite Removed')
      .setDescription('The template has been removed from your favorites.')
      .setColor(0x00ff00)
      .setFooter({ text: 'Server Schematic Bot • Favorites' });

    await interaction.reply({ embeds: [successEmbed] });

    logger.info(`User ${interaction.user.tag} removed favorite: ${favoriteId}`);
  },

  async handleImport(interaction) {
    const favoriteId = interaction.options.getString('favorite');
    const keepOld = interaction.options.getBoolean('keep_old') ?? false;

    const favorites = await FavoritesManager.getFavorites(interaction.user.id);
    const favorite = favorites.find(fav => fav.id === favoriteId);

    if (!favorite) {
      return await interaction.reply({
        content: '❌ Favorite not found.',
        ephemeral: true,
      });
    }

    // Check if template still exists
    const exportsDir = path.join(__dirname, '../../exports');
    const templatePath = path.join(exportsDir, favorite.templateName);

    if (!fs.existsSync(templatePath)) {
      return await interaction.reply({
        content: '❌ The template file for this favorite no longer exists.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    try {
      // Import the template
      const ImportManager = (await import('../managers/importManager.js')).default;
      const templateData = JSON.parse(fs.readFileSync(templatePath, 'utf8'));

      const importOptions = {
        channels: true,
        roles: true,
        permissions: true,
        settings: true
      };

      const progress = await ImportManager.importServer(interaction.guild, templateData, importOptions);

      const successEmbed = new EmbedBuilder()
        .setTitle('✅ Favorite Imported')
        .setDescription(`Successfully imported favorite template **${favorite.name}**`)
        .addFields(
          { name: '📄 Template', value: favorite.templateName, inline: true },
          { name: '⭐ Favorite', value: favorite.name, inline: true },
          { name: '📊 Roles Created', value: progress.rolesCreated?.toString() || '0', inline: true },
          { name: '📺 Channels Created', value: progress.channelsCreated?.toString() || '0', inline: true }
        )
        .setColor(0x00ff00)
        .setFooter({ text: 'Server Schematic Bot • Favorites' });

      await interaction.editReply({ embeds: [successEmbed] });

      logger.info(`User ${interaction.user.tag} imported favorite: ${favorite.name}`);

    } catch (error) {
      logger.error('Favorite import error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Import Failed')
        .setDescription('An error occurred while importing the favorite template.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }
};
