'use strict';
// Color only known tokens after removing process-supplied terminal controls.
function colorize(text) {
    const palette = [93, 95, 96, 92, 94, 91];
    let depth = 0;
    return text.replace(/'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b|[\[\]{}()]/g, (token, offset) => {
        let color;
        if (/^['"]/.test(token)) color = /^\s*:/.test(text.slice(offset + token.length)) ? 96 : 92;
        else if (']})'.includes(token)) { depth = Math.max(0, depth - 1); color = palette[depth % palette.length]; }
        else if ('[{('.includes(token)) { color = palette[depth % palette.length]; depth++; }
        else if (/^(None|True|False|null|true|false)$/.test(token)) color = 95;
        else if (/^\d/.test(token)) color = 93;
        else color = /^\s*=/.test(text.slice(offset + token.length)) ? 96 : 94;
        return `\x1b[${color}m${token}\x1b[0m`;
    });
}
module.exports = { colorize };
