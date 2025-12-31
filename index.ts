import 'dotenv/config';
import { Client, GatewayIntentBits, Collection } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './src/utils/logger.js';
import { checkCooldown } from './src/utils/rateLimiter.js';

// Define proper types for commands and events
interface Command {
  data: {
    name: string;
    description?: string;
    options?: any[];
  };
  execute: (...args: any[]) => void;
}

interface Event {
  name: string;
  once?: boolean;
  execute: (...args: any[]) => void;
}

// Extend Discord.js Client interface
declare module 'discord.js' {
  interface Client {
    commands: Collection<string, Command>;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
}) as Client & { commands: Collection<string, Command> };

client.commands = new Collection<string, Command>();

async function loadCommands() {
  const commandsPath = path.join(__dirname, 'src/commands');
  const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    try {
      const command = await import(filePath);
      if (command.data?.name && command.execute) {
        client.commands.set(command.data.name, command as Command);
      } else {
        logger.warn(`Skipping command file ${file}: missing data or execute function`);
      }
    } catch (error) {
      if (error instanceof Error) {
        logger.error(`Error loading command ${file}: ${error.message}`);
      } else {
        logger.error(`Error loading command ${file}: Unknown error`);
      }
    }
  }
}

async function loadEvents() {
  const eventsPath = path.join(__dirname, 'src/events');
  const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    try {
      const eventModule = await import(filePath);
      const event = eventModule.default || eventModule;
      if (event.name && event.execute) {
        if (event.once) {
          client.once(event.name, (...args) => event.execute(...args));
        } else {
          client.on(event.name, (...args) => event.execute(...args));
        }
      } else {
        logger.warn(`Skipping event file ${file}: missing name or execute function`);
      }
    } catch (error) {
      if (error instanceof Error) {
        logger.error(`Error loading event ${file}: ${error.message}`);
      } else {
        logger.error(`Error loading event ${file}: Unknown error`);
      }
    }
  }
}

async function startBot() {
  try {
    await loadCommands();
    await loadEvents();
    await client.login(process.env.DISCORD_TOKEN);
    logger.info('Bot started successfully');
  } catch (error) {
    if (error instanceof Error) {
      logger.error(`Failed to start bot: ${error.message}`);
    } else {
      logger.error('Failed to start bot: Unknown error');
    }
    process.exit(1);
  }
}

startBot();
