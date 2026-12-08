'use strict';
const vscode = require('vscode');
const path = require('node:path');
const { colorize } = require('./colors');
const { OutputStream } = require('./stream');
const { registry } = require('./registry');

function activate(context) {
    let terminal;
    let writer;
    let opened = false;
    let backlog = '';
    const config = () => vscode.workspace.getConfiguration('prettyOutput');
    const syncEnvironment = () => {
        const env = context.environmentVariableCollection;
        env.clear();
        if (!config().get('enabled', true) || !config().get('originalTerminal', true)) return;
        env.description = 'Python print 原终端格式化与彩虹括号（新建终端生效）';
        env.prepend('PYTHONPATH', path.join(context.extensionPath, 'python') + path.delimiter);
        env.replace('PRETTY_AGENT_OUTPUT', '1');
        env.replace('PRETTY_AGENT_INDENT', String(config().get('indentSize', 4)));
        env.replace('PRETTY_AGENT_COLORS', config().get('colors', true) ? '1' : '0');
        env.replace('PRETTY_OUTPUT_DISABLED', config().get('disabledFormats', []).join(','));
        env.replace('PRETTY_AGENT_LIMIT', String(config().get('maxBufferSize', 1048576)));
    };
    syncEnvironment();
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration('prettyOutput')) syncEnvironment();
    }));
    context.subscriptions.push(vscode.commands.registerCommand('prettyOutput.fontSettings', () =>
        vscode.commands.executeCommand('workbench.action.openSettings', 'terminal.integrated.font')));
    const show = () => {
        if (!terminal) {
            writer = new vscode.EventEmitter();
            context.subscriptions.push(writer);
            terminal = vscode.window.createTerminal({ name: 'Pretty Output', pty: {
                onDidWrite: writer.event,
                open: () => { opened = true; writer.fire(backlog); backlog = ''; },
                close: () => { terminal = undefined; opened = false; backlog = ''; }
            } });
            context.subscriptions.push(terminal);
        }
        terminal.show(true);
    };
    const write = (text, highlight = false) => {
        // Never replay terminal control codes from untrusted process output.
        let safe = text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').replace(/\n/g, '\r\n');
        if (highlight && config().get('colors', true)) safe = colorize(safe);
        if (opened) writer.fire(safe);
        else backlog = (backlog + safe).slice(-config().get('maxBufferSize', 1048576));
    };
    context.subscriptions.push(vscode.commands.registerCommand('prettyOutput.show', show));
    context.subscriptions.push(vscode.commands.registerCommand('prettyOutput.toggle', async () => {
        await config().update('enabled', !config().get('enabled'), vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`Pretty Output 自动格式化已${config().get('enabled') ? '开启' : '关闭'}`);
    }));
    const display = (text) => {
        if (!text.trim()) { vscode.window.showInformationMessage('没有可格式化的文本。'); return; }
        show();
        const stream = new OutputStream((value, changed) => write(value, changed), configOptions());
        stream.push(text);
        stream.end();
    };
    const configOptions = () => ({ indentSize: config().get('indentSize', 4), maxBufferSize: config().get('maxBufferSize', 1048576), disabledFormats: config().get('disabledFormats', []) });
    context.subscriptions.push(vscode.commands.registerCommand('prettyOutput.clipboard', async () => display(await vscode.env.clipboard.readText())));
    context.subscriptions.push(vscode.commands.registerCommand('prettyOutput.selection', () => {
        const editor = vscode.window.activeTextEditor;
        if (editor && !editor.selection.isEmpty) display(editor.document.getText(editor.selection));
        else vscode.window.showInformationMessage('请先在编辑器中选中需要格式化的输出。');
    }));
    context.subscriptions.push(vscode.window.onDidStartTerminalShellExecution(event => {
        if (!config().get('enabled', true) || (config().get('originalTerminal', true) && !config().get('observeOtherPrograms', false)) || event.terminal === terminal) return;
        const stream = event.execution.read(); // Subscribe immediately; output cannot be read retroactively.
        const formatter = new OutputStream((value, changed) => {
            if (changed && config().get('autoShow', true)) show();
            write(value, changed);
        }, configOptions());
        (async () => {
            try {
                write(`\n── ${event.terminal.name} ──\n`);
                for await (const chunk of stream) formatter.push(chunk);
            } catch (error) {
                write(`\n[读取输出失败：${error.message}]\n`);
            } finally { formatter.end(); }
        })();
    }));
    return { registerFormatter: provider => registry.register(provider), format: (text, options) => registry.process(text, options) };
}
module.exports = { activate };
