import 'dotenv/config';
import { Client, GatewayIntentBits, Collection, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './utils/logger.js';
import { checkCooldown } from './utils/rateLimiter.js';
import UIHandler from './handlers/uiHandler.js';
import { getOwners, isOwner } from './utils/ownerManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ownersFilePath = path.join(__dirname, '../../owners.json');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();

// Inline commands
const templateCommand = {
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
client.commands.set(templateCommand.data.name, templateCommand);

const addownerCommand = {
  data: new SlashCommandBuilder()
    .setName('addowner')
    .setDescription('Add a bot owner (owners only)')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('The user to add as an owner')
        .setRequired(true)),

  async execute(interaction) {
    // Check if the user is an existing owner
    let ownersData;
    try {
      ownersData = JSON.parse(fs.readFileSync(ownersFilePath, 'utf8'));
    } catch (error) {
      logger.error('Error reading owners.json:', error);
      return await interaction.reply({
        content: '❌ Error reading owners file.',
        ephemeral: true,
      });
    }

    // Allow only if user is the bot owner
    let botOwnerId;
    try {
      const application = await interaction.client.application.fetch();
      botOwnerId = application.owner?.id;
    } catch (error) {
      logger.error('Error fetching application owner:', error);
      return await interaction.reply({
        content: '❌ Error checking permissions.',
        ephemeral: true,
      });
    }
    const isBotOwner = interaction.user.id === botOwnerId;

    if (!isBotOwner) {
      return await interaction.reply({
        content: '❌ You do not have permission to use this command.',
        ephemeral: true,
      });
    }

    const userToAdd = interaction.options.getUser('user');

    if (ownersData.owners.includes(userToAdd.id)) {
      return await interaction.reply({
        content: '❌ This user is already an owner.',
        ephemeral: true,
      });
    }

    // Add the owner
    ownersData.owners.push(userToAdd.id);

    try {
      fs.writeFileSync(ownersFilePath, JSON.stringify(ownersData, null, 2));
    } catch (error) {
      logger.error('Error writing to owners.json:', error);
      return await interaction.reply({
        content: '❌ Error saving owners file.',
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setTitle('✅ Owner Added')
      .setDescription(`Successfully added ${userToAdd.tag} as a bot owner.`)
      .setColor(0x00ff00)
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      ephemeral: true,
    });

    logger.info(`Owner added: ${userToAdd.tag} (${userToAdd.id}) by ${interaction.user.tag} (${interaction.user.id})`);
  },
};
client.commands.set(addownerCommand.data.name, addownerCommand);

// All other commands can be inlined in the same way by copying their code here without the export default, and defining as const commandName = { ... }; client.commands.set(...);

// Load events
const eventsPath = path.join(__dirname, 'events');
const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

for (const file of eventFiles) {
  const filePath = path.join(eventsPath, file);
  const event = await import(`file://${filePath}`);
  if (event.default.once) {
    client.once(event.default.name, (...args) => event.default.execute(...args));
  } else {
    client.on(event.default.name, (...args) => event.default.execute(...args));
  }
}

client.login(process.env.DISCORD_TOKEN);
