'use strict';
const { formatRepr } = require('./formatter');
const { inspectFields } = require('./fields');
const { inspectMarkup } = require('./markup');

function bracketStatus(text) {
    const stack = [];
    let quote = null, escape = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (escape) escape = false;
            else if (c === '\\') escape = true;
            else if (text.startsWith(quote, i)) { i += quote.length - 1; quote = null; }
        } else if (c === "'" || c === '"') {
            quote = text.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
            i += quote.length - 1;
        } else if (c === '`' || c === '/' || (c === ':' && /[{,]\s*$/.test(text.slice(0, i)))) {
            return 'reject'; // Unknown JS literals / Ruby symbols: preserve rather than split.
        } else if ('[{('.includes(c)) {
            stack.push({ '[': ']', '{': '}', '(': ')' }[c]);
            if (stack.length > 100) return 'reject';
        } else if (']})'.includes(c)) {
            if (stack.pop() !== c || (!stack.length && text.slice(i + 1).trim())) return 'reject';
        }
    }
    return quote || stack.length ? 'incomplete' : 'complete';
}
class FormatterRegistry {
    constructor() { this.providers = []; }
    register(provider) {
        if (!provider || typeof provider.id !== 'string' || typeof provider.detect !== 'function' || typeof provider.format !== 'function') throw new TypeError('Formatter requires id, detect(text), format(text, options)');
        if (this.providers.some(p => p.id === provider.id)) throw new Error(`Duplicate formatter: ${provider.id}`);
        this.providers.push(provider);
        this.providers.sort((a, b) => (b.priority || 0) - (a.priority || 0));
        return { dispose: () => { this.providers = this.providers.filter(p => p !== provider); } };
    }
    process(text, options = {}) {
        if (text.length > (options.maxBufferSize || 1048576)) return { text, status: 'reject', changed: false };
        for (const provider of this.providers) {
            if (options.disabledFormats?.includes(provider.id)) continue;
            try {
                if (!provider.detect(text)) continue;
                const result = provider.format(text, options);
                if (!result || !['complete', 'incomplete', 'reject'].includes(result.status) || typeof result.text !== 'string') continue;
                return { ...result, format: provider.id, changed: result.status === 'complete' && result.text !== text && result.text !== text.trim() };
            } catch { /* Isolate failing third-party formatters; preserve original output. */ }
        }
        return { text, status: 'reject', changed: false };
    }
}
function createRegistry() {
    const registry = new FormatterRegistry();
    registry.register({ id: 'json', priority: 30,
        detect: text => { try { const value = JSON.parse(text); return value !== null && typeof value === 'object'; } catch { return false; } },
        // Keep original number spellings, key order, escapes, and duplicate keys.
        format: (text, options) => ({ status: 'complete', text: formatRepr(text, options.indentSize) }) });
    registry.register({ id: 'markup', priority: 20, detect: text => /^\s*<(?:[A-Za-z!?])/.test(text),
        format: (text, options) => inspectMarkup(text, options.indentSize || 4) });
    registry.register({ id: 'java-object', priority: 15,
        detect: text => /^\s*[A-Z][\w.$]*\[\s*[\w$]+\s*=/.test(text),
        format: (text, options) => { const status = bracketStatus(text); return { status, text: status === 'complete' ? formatRepr(text, options.indentSize) : text }; } });
    registry.register({ id: 'python-fields', priority: 12,
        detect: text => /^\s*[A-Za-z_]\w*=/.test(text),
        format: (text, options) => inspectFields(text, options.indentSize || 4) });
    registry.register({ id: 'python-repr', priority: 10, detect: text => {
        try { JSON.parse(text); return false; } catch {}
        return /^\s*(?:[\[({]|[\w.]+\s*\()/.test(text) && !/^\s*\[[A-Z][A-Z\d_ -]*\]/.test(text);
    },
        format: (text, options) => { const status = bracketStatus(text); return { status, text: status === 'complete' ? formatRepr(text, options.indentSize) : text }; } });
    return registry;
}
const registry = createRegistry();
module.exports = { FormatterRegistry, createRegistry, registry };
