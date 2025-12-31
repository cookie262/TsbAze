const fs = require('fs');

const content = fs.readFileSync('all_commands.txt', 'utf8');

const blocks = content.split('\n\n');

let inline = '';

for (const block of blocks) {

  if (block.trim() === '') continue;

  const lines = block.split('\n');

  const fileName = lines[0].replace('// ', '').replace('.js', '');

  const code = lines.slice(1).join('\n');

  // remove import statements

  const codeWithoutImports = code.replace(/import.*from.*;\n/g, '');

  // replace export default with const fileNameCommand =

  const codeWithConst = codeWithoutImports.replace('export default', `const ${fileName}Command =`);

  inline += codeWithConst + '\n';

  inline += `client.commands.set(${fileName}Command.data.name, ${fileName}Command);\n\n`;

}

fs.writeFileSync('inline_commands.js', inline);
