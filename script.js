import fs from 'fs';
import path from 'path';

const commandsPath = 'src/commands';
const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));
let content = '';

for (const file of files) {
  content += `// ${file}\n`;
  content += fs.readFileSync(path.join(commandsPath, file), 'utf8');
  content += '\n\n';
}

fs.writeFileSync('all_commands.txt', content);
