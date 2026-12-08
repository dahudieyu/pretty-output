'use strict';

// Layout only: never evaluate repr text or change the bytes inside strings.
function formatRepr(input, indentSize = 4) {
    const text = input.trim();
    if (!text || text.length > 10 * 1024 * 1024) return input;
    const unit = ' '.repeat(Math.max(1, Math.min(8, indentSize)));
    const stack = [];
    let quote = null;
    let escaped = false;
    let output = '';
    let changed = false;
    const newline = () => { output = output.trimEnd() + '\n' + unit.repeat(stack.length); };
    const pairs = { '[': ']', '{': '}', '(': ')' };
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            output += c;
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (text.startsWith(quote, i)) {
                output += quote.slice(1);
                i += quote.length - 1;
                quote = null;
            }
            continue;
        }
        if (c === "'" || c === '"') {
            quote = text.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
            output += quote;
            i += quote.length - 1;
        } else if (pairs[c]) {
            if (stack.length >= 100) return input;
            const end = text.slice(i + 1).search(/\S/);
            if (end >= 0 && text[i + 1 + end] === pairs[c]) {
                output += c + pairs[c];
                i += end + 1;
            } else {
                stack.push(pairs[c]);
                output += c;
                newline();
                changed = true;
                while (/\s/.test(text[i + 1] || '') && i + 1 < text.length) i++;
            }
        } else if (']})'.includes(c)) {
            if (stack.pop() !== c) return input;
            newline();
            output += c;
        } else if (c === ',' && stack.length) {
            output = output.trimEnd() + ',';
            newline();
            while (/\s/.test(text[i + 1] || '') && i + 1 < text.length) i++;
        } else if (c === ':' && stack.length) {
            output = output.trimEnd() + ': ';
            while (/\s/.test(text[i + 1] || '') && i + 1 < text.length) i++;
        } else if (c === '\n' || c === '\r') {
            if (!stack.length) return input;
        } else {
            output += c;
        }
    }
    if (quote || stack.length || !changed) return input;
    return output;
}

module.exports = { formatRepr };
