'use strict';
const { formatRepr } = require('./formatter');

function inspectFields(input, indentSize = 4) {
    const text = input.trim(), starts = [], stack = [];
    let quote = null, escape = false;
    const reject = () => ({ status: 'reject', text: input });
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (escape) escape = false;
            else if (c === '\\') escape = true;
            else if (text.startsWith(quote, i)) { i += quote.length - 1; quote = null; }
            continue;
        }
        if (c === "'" || c === '"') {
            quote = text.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
            i += quote.length - 1;
        } else if ('[{('.includes(c)) {
            stack.push({ '[': ']', '{': '}', '(': ')' }[c]);
            if (stack.length > 100) return reject();
        } else if (']})'.includes(c)) {
            if (stack.pop() !== c) return reject();
        } else if (c === '/' || c === '`') return reject();
        else if (!stack.length && (i === 0 || /\s/.test(text[i - 1])) && /^[A-Za-z_]\w*=/.test(text.slice(i))) starts.push(i);
    }
    if (quote || stack.length) return { status: 'incomplete', text: input };
    if (starts.length < 2 || starts[0] !== 0) return reject();
    const fields = starts.map((start, index) => text.slice(start, starts[index + 1] ?? text.length).trim());
    let structured = false;
    for (const field of fields) {
        const value = field.slice(field.indexOf('=') + 1);
        if (!/^(?:['"\[({]|(?:None|True|False)$|[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$|[A-Za-z_]\w*\()/.test(value)) return reject();
        if (/^['"\[({]/.test(value) || /^[A-Za-z_]\w*\(/.test(value)) structured = true;
    }
    if (!structured) return reject();
    return { status: 'complete', text: fields.map(field => {
        const split = field.indexOf('=') + 1;
        return field.slice(0, split) + formatRepr(field.slice(split), indentSize);
    }).join('\n') };
}
module.exports = { inspectFields };
