'use strict';
const { stripVTControlCharacters } = require('node:util');
const { registry } = require('./registry');

// Buffer complete logical lines, then join bracket-balanced multi-line reprs.
// A bounded buffer prevents an endless stream or broken repr consuming memory.
class OutputStream {
    constructor(emit, { indentSize = 4, maxBufferSize = 1048576, disabledFormats = [], formatterRegistry = registry } = {}) {
        this.emit = emit;
        this.registry = formatterRegistry;
        this.disabledFormats = disabledFormats;
        this.indentSize = indentSize;
        this.limit = maxBufferSize;
        this.pending = '';
        this.record = '';
        this.ansi = '';
    }
    push(chunk) {
        // Escape sequences can span chunks. Hold incomplete CSI / OSC sequences.
        let raw = this.ansi + chunk;
        this.ansi = '';
        const match = raw.match(/\x1b(?:\[[0-?]*[ -/]*|\][^\x07\x1b]*(?:\x1b)?)?$/);
        if (match) {
            this.ansi = match[0];
            raw = raw.slice(0, match.index);
            if (this.ansi.length > this.limit) this.ansi = '';
        }
        this.pending += stripVTControlCharacters(raw).replace(/\r\n/g, '\n').replace(/\r/g, '');
        let index;
        while ((index = this.pending.indexOf('\n')) >= 0) {
            const line = this.pending.slice(0, index);
            this.pending = this.pending.slice(index + 1);
            this.line(line);
        }
        if (this.pending.length + this.record.length > this.limit) this.flush();
    }
    line(line) {
        const text = this.record + line + '\n';
        const result = this.registry.process(text, { indentSize: this.indentSize, maxBufferSize: this.limit, disabledFormats: this.disabledFormats });
        if (result.status === 'incomplete' && text.length <= this.limit) {
            this.record = text;
            return;
        }
        this.record = '';
        const output = result.status === 'complete' ? result.text : text;
        this.emit(output.endsWith('\n') ? output : output + '\n', result.changed, result.format);
    }
    flushRecord() {
        const original = this.record;
        this.emit(original.endsWith('\n') ? original : original + '\n', false);
        this.record = '';
    }
    flush() {
        if (this.pending) { const tail = this.pending; this.pending = ''; this.line(tail); }
        if (this.record) this.flushRecord();
    }
    end() { this.flush(); this.ansi = ''; }
}
module.exports = { OutputStream };
