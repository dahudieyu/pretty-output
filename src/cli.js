#!/usr/bin/env node
'use strict';
// Explicit transport for arbitrary programs: command | node src/cli.js
const { OutputStream } = require('./stream');
const { colorize } = require('./colors');
const args = process.argv.slice(2);
const indentIndex = args.indexOf('--indent');
const indentSize = indentIndex < 0 ? 4 : Number(args[indentIndex + 1]);
if (!Number.isInteger(indentSize) || indentSize < 1 || indentSize > 8) {
    process.stderr.write('--indent must be an integer from 1 to 8\n');
    process.exit(1);
}
const colors = process.stdout.isTTY && !args.includes('--no-color') && !('NO_COLOR' in process.env);
const formatter = new OutputStream((text, changed) => {
    const output = changed && colors ? colorize(text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')) : text;
    if (!process.stdout.write(output)) process.stdin.pause();
}, { indentSize });
process.stdout.on('drain', () => process.stdin.resume());
process.stdout.on('error', error => { if (error.code === 'EPIPE') process.exit(0); throw error; });
process.stdin.setEncoding('utf8');
process.stdin.on('data', data => formatter.push(data));
process.stdin.on('end', () => formatter.end());
