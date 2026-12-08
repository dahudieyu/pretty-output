'use strict';
// Conservative structural formatter: never parse entities, execute scripts or fetch URLs.
const voids = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
function inspectMarkup(input, indentSize = 4) {
    const text = input.trim();
    const tokens = text.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/?[A-Za-z][\w:.-]*(?:"[^"]*"|'[^']*'|[^'"<>])*>|<!DOCTYPE[^<>]*>|[^<]+/gi);
    if (!tokens || tokens.join('') !== text) return { status: 'incomplete', text: input };
    if (/<(?:script|style|pre|textarea)\b/i.test(text) || /<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text)) return { status: 'reject', text: input };
    const root = { children: [] }, stack = [root];
    for (const token of tokens) {
        if (/^<\//.test(token)) {
            const name = token.match(/^<\/([\w:.-]+)\s*>$/)?.[1];
            if (stack.length === 1 || stack.at(-1).name !== name) return { status: 'reject', text: input };
            stack.pop().close = token;
        } else if (/^<[A-Za-z]/.test(token)) {
            const name = token.match(/^<([\w:.-]+)/)[1];
            const node = { name, open: token, children: [] };
            stack.at(-1).children.push(node);
            if (!/\/\s*>$/.test(token) && !voids.has(name.toLowerCase())) stack.push(node);
            if (stack.length > 100) return { status: 'reject', text: input };
        } else stack.at(-1).children.push(token);
    }
    if (stack.length !== 1) return { status: 'incomplete', text: input };
    let mixed = false;
    const render = (node, depth) => {
        if (typeof node === 'string') return node;
        const hasElements = node.children.some(c => typeof c !== 'string');
        if (hasElements && node.children.some(c => typeof c === 'string' && c.trim() && !c.startsWith('<'))) mixed = true;
        if (!hasElements) return (node.open || '') + node.children.join('') + (node.close || '');
        const children = node.children.filter(c => typeof c !== 'string' || c.trim());
        const pad = ' '.repeat(indentSize * depth);
        return (node.open ? node.open + '\n' : '') + children.map(c => pad + render(c, depth + 1)).join('\n') + (node.close ? '\n' + ' '.repeat(indentSize * (depth - 1)) + node.close : '');
    };
    const output = render(root, 0);
    return { status: mixed ? 'reject' : 'complete', text: mixed ? input : output };
}
module.exports = { inspectMarkup };
