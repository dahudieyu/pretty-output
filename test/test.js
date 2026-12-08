'use strict';
// Single test entry: formatting, streams, cross-language programs and Python integration.

// colors.test.js
{
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stripVTControlCharacters } = require('node:util');
const { colorize } = require('../src/colors');
test('color tokens while preserving text and matching bracket colors', () => {
    const text = "[AIMessage(content='你好\\n, []', usage={'total': 89})]";
    const result = colorize(text);
    assert.equal(stripVTControlCharacters(result), text);
    assert.ok(result.startsWith('\x1b[93m[\x1b[0m'));
    assert.ok(result.endsWith('\x1b[93m]\x1b[0m'));
    assert.ok(result.includes("\x1b[92m'你好\\n, []'\x1b[0m"));
});

}

// formatter.test.js
{

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatRepr } = require('../src/formatter');
const { OutputStream } = require('../src/stream');

test('LangChain repr preserves string escapes and empty containers', () => {
    assert.equal(formatRepr("[HumanMessage(content='你好', additional_kwargs={}, tool_calls=[])]"), `[
    HumanMessage(
        content='你好',
        additional_kwargs={},
        tool_calls=[]
    )
]`);
    const value = String.raw`AIMessage(content='你好！😊\n\n逗号, 和括号 [ ]', additional_kwargs={'reasoning_content': 'say "hello"', 'refusal': None})`;
    const result = formatRepr(value);
    assert.ok(result.includes(String.raw`content='你好！😊\n\n逗号, 和括号 [ ]'`));
    assert.ok(result.includes("        'refusal': None"));
    assert.equal(formatRepr(result), result);
});

test('JSON, tuples, escaped quotes, and custom indentation', () => {
    assert.equal(formatRepr('{"a": [1, 2], "b": true}', 2), '{\n  "a": [\n    1,\n    2\n  ],\n  "b": true\n}');
    assert.equal(formatRepr('(1,)'), '(\n    1,\n)');
    const value = String.raw`{'a': 'it\'s, [fine]', 'b': "\\"}`;
    assert.equal(formatRepr(formatRepr(value)), formatRepr(value));
});

test('malformed, truncated and overly deep values stay unchanged', () => {
    for (const value of ["[Foo(a='oops)]", '[1, 2}', '{incomplete', '['.repeat(101) + ']'.repeat(101)]) {
        assert.equal(formatRepr(value), value);
    }
});

function collect(chunks, options) {
    let text = '';
    const stream = new OutputStream(value => { text += value; }, options);
    for (const chunk of chunks) stream.push(chunk);
    stream.end();
    return text;
}

test('chunk boundaries including quotes, ANSI and CRLF do not change result', () => {
    const input = "日志\r\n\x1b[32m[AIMessage(content='你好\\n, []', usage={'tokens': 89})]\x1b[0m\r\n";
    const expected = collect([input]);
    for (let split = 0; split < input.length; split++) {
        assert.equal(collect([input.slice(0, split), input.slice(split)]), expected);
    }
    assert.equal(collect([...input]), expected);
    assert.ok(expected.startsWith('日志\n[\n'));
});

test('multiple records, multiline input, ordinary logs, and unfinished tails', () => {
    assert.equal(collect(['hello\n[1, 2]\n{"x":\n[3, 4]}\nbye']), 'hello\n[\n    1,\n    2\n]\n{\n    "x": [\n        3,\n        4\n    ]\n}\nbye\n');
    assert.equal(collect(["[AIMessage(content='oops"]), "[AIMessage(content='oops\n");
    assert.equal(collect(['INFO [some, log]\n']), 'INFO [some, log]\n');
});

test('bounded buffer flushes incomplete data and resumes', () => {
    const input = '[' + 'x'.repeat(200);
    assert.ok(collect([input, '\n[1, 2]\n'], { maxBufferSize: 100 }).endsWith('[\n    1,\n    2\n]\n'));
});

}

// registry.test.js
{
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRegistry } = require('../src/registry');
const { OutputStream } = require('../src/stream');

test('detect JSON without rewriting large numbers, duplicate keys or escapes', () => {
    const result = createRegistry().process('{"id":9007199254740993123,"id":2,"text":"\\u4f60"}');
    assert.equal(result.format, 'json');
    assert.ok(result.text.includes('9007199254740993123'));
    assert.ok(result.text.includes('\\u4f60'));
    assert.equal((result.text.match(/"id"/g) || []).length, 2);
});
test('structural HTML/XML preserves quoted attributes and text leaves', () => {
    const registry = createRegistry();
    assert.equal(registry.process('<div title="a>b"><h1>你好</h1><br><p>ok</p></div>', { indentSize: 2 }).text,
        '<div title="a>b">\n  <h1>你好</h1>\n  <br>\n  <p>ok</p>\n</div>');
    assert.equal(registry.process('<root><item id="1"/><item>ok</item></root>').status, 'complete');
    for (const text of ['<p>Hello <b>world</b>!</p>', '<script>if(a<b){f()}</script>', '<pre>  x\n y</pre>', '<a><b></a>']) {
        assert.equal(registry.process(text).text, text);
    }
});
test('formatter registration, priority, disabling, disposal and failure isolation', () => {
    const registry = createRegistry();
    const handle = registry.register({ id: 'custom', priority: 100, detect: t => t === 'special', format: () => ({ status: 'complete', text: 'formatted' }) });
    assert.equal(registry.process('special').text, 'formatted');
    assert.equal(registry.process('special', { disabledFormats: ['custom'] }).text, 'special');
    handle.dispose();
    assert.equal(registry.process('special').text, 'special');
    registry.register({ id: 'broken', priority: 100, detect: () => true, format: () => { throw Error('failure'); } });
    assert.equal(registry.process('[1,2]').format, 'json');
    assert.equal(registry.process('[1,2]', { disabledFormats: ['json'] }).text, '[1,2]');
    assert.equal(registry.process('[INFO] ordinary log').text, '[INFO] ordinary log');
    assert.equal(registry.process('{"long":42}', { maxBufferSize: 3 }).changed, false);
});
test('markup can span arbitrary chunks and logical lines alongside logs', () => {
    let output = '';
    const stream = new OutputStream(t => output += t);
    for (const chunk of ['log\n<root>\n<it', 'em>1</item>\n</ro', 'ot>\nnext\n']) stream.push(chunk);
    stream.end();
    assert.equal(output, 'log\n<root>\n    <item>1</item>\n</root>\nnext\n');
});
test('CLI accepts arbitrary program output through a pipe', () => {
    const { spawnSync } = require('node:child_process');
    const result = spawnSync(process.execPath, ['src/cli.js', '--indent', '2'], { input: 'ready\n<div><p>ok</p></div>\n{"a":[1,2]}\n', encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'ready\n<div>\n  <p>ok</p>\n</div>\n{\n  "a": [\n    1,\n    2\n  ]\n}\n');
});

}

// cross-language.test.js
{

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { OutputStream } = require('../src/stream');
const { createRegistry } = require('../src/registry');
const root = path.resolve(__dirname, '..');
const json = '{"language":"测试😊","active":true,"items":[{"id":1,"tags":["a","b"]}],"nothing":null,"large":9007199254740993123}';
const html = '<html><head><title>测试</title></head><body><div><p>hello</p><br></div></body></html>';
const xml = '<root><item id="1">hello</item><item id="2"/></root>';
const javaCandidates = [process.env.PRETTY_TEST_JAVA, 'java', ...(process.platform === 'darwin' ? ['/Applications/PyCharm.app/Contents/jbr/Contents/Home/bin/java', '/Applications/DBeaver.app/Contents/Eclipse/jre/Contents/Home/bin/java'] : [])].filter(Boolean);
const javaCommand = javaCandidates.find(command => spawnSync(command, ['-version'], { timeout: 10000 }).status === 0) || 'java';
const records = ['[INFO] application started', json, html, xml, 'finished'];
const literal = text => JSON.stringify(text);
const cases = [
    { name: 'JavaScript', file: 'sample.js', command: process.execPath, args: [], source: `for (const line of ${JSON.stringify(records)}) console.log(line);` },
    { name: 'Python', file: 'sample.py', command: 'python3', args: [], source: records.map(x => `print(${literal(x)})`).join('\n') },
    { name: 'C', file: 'sample.c', command: 'cc', compile: true, source: '#include <stdio.h>\nint main(void){\n' + records.map(x => `puts(${literal(x)});`).join('\n') + '\nreturn 0;}' },
    { name: 'C++', file: 'sample.cpp', command: 'c++', compile: true, source: '#include <iostream>\nint main(){\n' + records.map(x => `std::cout << ${literal(x)} << "\\n";`).join('\n') + '\n}' },
    { name: 'Java', file: 'Sample.java', command: javaCommand, args: [], source: 'class Sample { public static void main(String[] args) {\n' + records.map(x => `System.out.println(${literal(x)});`).join('\n') + '\n}}' },
    { name: 'Ruby', file: 'sample.rb', command: 'ruby', args: [], source: records.map(x => `puts ${literal(x)}`).join('\n') },
    { name: 'Perl', file: 'sample.pl', command: 'perl', args: [], source: 'use utf8; binmode STDOUT, ":encoding(UTF-8)";\n' + records.map(x => `print '${x.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', "\\n";`).join('\n') },
];
function run(command, args, options = {}) {
    return spawnSync(command, args, { encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024, ...options });
}
function format(text, size = 7) {
    let output = '';
    const stream = new OutputStream(text => output += text);
    for (let offset = 0; offset < text.length; offset += size) stream.push(text.slice(offset, offset + size));
    stream.end();
    return output;
}
for (const entry of cases) test(`real ${entry.name} stdout → formatter CLI`, t => {
    const probe = run(entry.command, [entry.name === 'Java' ? '-version' : '--version']);
    if (probe.error?.code === 'ENOENT' || (entry.name === 'Java' && probe.status !== 0)) {
        const reason = `${entry.name} runtime unavailable`;
        if (process.env.PRETTY_REQUIRE_LANGUAGES === '1') assert.fail(reason);
        t.skip(reason); return;
    }
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pretty-language-'));
    try {
        const source = path.join(temp, entry.file);
        fs.writeFileSync(source, entry.source);
        let command = entry.command, args = [...(entry.args || []), source];
        if (entry.compile) {
            const binary = path.join(temp, 'sample');
            let compile = run(command, [...(process.env.PRETTY_TEST_SDK ? ['-isysroot', process.env.PRETTY_TEST_SDK] : []), source, '-o', binary]);
            // Some macOS hosts have a newer default SDK than their installed linker.
            // Retry an installed versioned SDK without changing system configuration.
            if (compile.status !== 0 && process.platform === 'darwin' && /tapi error/.test(compile.stderr || '')) {
                const sdkRoot = '/Library/Developer/CommandLineTools/SDKs';
                for (const sdk of fs.readdirSync(sdkRoot).filter(name => /^MacOSX\d+\.\d+\.sdk$/.test(name)).sort()) {
                    compile = run(command, ['-isysroot', path.join(sdkRoot, sdk), source, '-o', binary]);
                    if (compile.status === 0) break;
                }
            }
            assert.equal(compile.status, 0, compile.stderr || compile.error?.message);
            command = binary; args = [];
        }
        const original = run(command, args);
        assert.equal(original.status, 0, original.stderr || original.error?.message);
        assert.deepEqual(original.stdout.trimEnd().split(/\r?\n/), records);
        const actual = run(process.execPath, [path.join(root, 'src/cli.js')], { input: original.stdout });
        assert.equal(actual.status, 0, actual.stderr);
        assert.equal(actual.stdout, format(records.join('\n') + '\n'));
        assert.ok(actual.stdout.includes('    "language": "测试😊"'));
        assert.ok(actual.stdout.includes('9007199254740993123'));
        assert.ok(actual.stdout.includes('        <title>测试</title>'));
        assert.ok(actual.stdout.startsWith(records[0] + '\n'));
        assert.ok(actual.stdout.endsWith('finished\n'));
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('native Node.js console object output', () => {
    const native = run(process.execPath, ['-e', "console.log(require('node:util').inspect({name:'测试', items:[1,2], meta:{active:true}}, {breakLength:Infinity}))"]);
    assert.equal(native.status, 0, native.stderr);
    const formatted = format(native.stdout);
    assert.ok(formatted.includes("    name: '测试'"));
    assert.ok(formatted.includes('    meta: {\n'));
});

test('500 generated nested JSON records retain values and order through fixed-size chunks', () => {
    const samples = Array.from({ length: 500 }, (_, id) => ({ id, value: `中文😊 [${id}], quote " slash \\ newline\n`, nested: { flags: [true, false, null], metrics: [id / 3, -id, 1e20] } }));
    const text = samples.map(x => JSON.stringify(x)).join('\n') + '\n';
    const output = format(text, 13);
    const decoder = new (require('../src/stream').OutputStream)((value, changed, kind) => {
        assert.equal(kind, 'json');
        assert.deepEqual(JSON.parse(value), JSON.parse(JSON.stringify(samples.shift())));
    });
    decoder.push(output); decoder.end();
    assert.equal(samples.length, 0);
});

test('native unsupported JavaScript values must not have literals rewritten', () => {
    const registry = createRegistry();
    for (const source of ['{ pattern: /a,b:[c]/g }', '{ value: `hello, [world]` }', '{:name => \"Alice\", :age => 25}']) {
        assert.equal(registry.process(source).text, source);
    }
});

 test('Java record and map-shaped output layout', () => {
    const registry = createRegistry();
    const record = registry.process('User[name=Alice, roles=[admin, editor], active=true]');
    assert.equal(record.format, 'java-object');
    assert.ok(record.text.includes('    name=Alice,'));
    assert.ok(record.text.includes('    roles=[\n'));
    const map = registry.process('{name=Alice, roles=[admin, editor], active=true}');
    assert.ok(map.text.includes('    name=Alice,'));
    assert.equal(registry.process('{url=https://example.com/a,b}').changed, false);
});

test('native Java Map and record output from a real JVM', t => {
    if (run(javaCommand, ['-version']).status !== 0) { t.skip('Java runtime unavailable'); return; }
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pretty-java-native-'));
    try {
        const source = path.join(temp, 'Native.java');
        fs.writeFileSync(source, `import java.util.*;
class Native {
    record User(String name, List<String> roles, boolean active) {}
    public static void main(String[] args) {
        var map = new LinkedHashMap<String, Object>();
        map.put("name", "Alice"); map.put("roles", List.of("admin", "editor"));
        System.out.println(map);
        System.out.println(new User("Alice", List.of("admin", "editor"), true));
    }
}`);
        const original = run(javaCommand, [source]);
        assert.equal(original.status, 0, original.stderr);
        assert.ok(original.stdout.includes('User[name=Alice, roles=[admin, editor], active=true]'));
        const result = format(original.stdout);
        assert.ok(result.includes('    name=Alice,'));
        assert.ok(result.includes('User[\n'));
        assert.ok(result.includes('    roles=[\n'));
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

}

// Python integration tests run from this same source file.
{
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const pythonSource = String.raw`import sys
__file__ = sys.argv[1]
sys.argv = [sys.argv[0]]
import builtins
import contextlib
import io
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
from pretty_agent_output import colorize, format_repr, install


class Terminal(io.StringIO):
    def isatty(self):
        return True


class PythonOutputTests(unittest.TestCase):
    def test_repr_and_strings(self):
        text = "[AIMessage(content='你好\\n, []', metadata={'total': 89, 'ok': True})]"
        result = format_repr(text)
        self.assertIn("        content='你好\\n, []',", result)
        self.assertIn("            'total': 89,", result)
        self.assertEqual(format_repr(result), result)
        self.assertEqual(re.sub(r'\x1b\[[0-9;]*m', '', colorize(result)), result)
        for text in ['hello world', '[broken}', "[Foo(content='unfinished)]"]:
            self.assertEqual(format_repr(text), text)

    def test_format_providers(self):
        from pretty_formats import format_output, register_formatter
        markup = '<div><p>你好</p><br></div>'
        self.assertEqual(format_output(markup, format_repr, indent=2), '<div>\n  <p>你好</p>\n  <br>\n</div>')
        self.assertEqual(format_output(markup, format_repr, disabled=('markup',)), markup)
        self.assertEqual(format_output('[1,2]', format_repr, disabled=('json',)), '[1,2]')
        self.assertEqual(format_output('[INFO] log', format_repr), '[INFO] log')
        for source in ['{ pattern: /a,b:[c]/g }', '{ value: ${String.fromCharCode(96)}hello, [world]${String.fromCharCode(96)} }', '{:name => \"Alice\"}']:
            self.assertEqual(format_output(source, format_repr), source)
        unregister = register_formatter('test', lambda text: text == 'custom', lambda text, indent: 'formatted')
        try:
            self.assertEqual(format_output('custom', format_repr), 'formatted')
        finally:
            unregister()
        self.assertEqual(format_output('custom', format_repr), 'custom')

    def test_field_sequence_and_loop(self):
        from pretty_formats import format_output
        text = "content='你好\\n name=fake' additional_kwargs={'reasoning_content': 'say \"hello\"'} response_metadata={} id='abc' tool_calls=[]"
        formatted = format_output(text, format_repr)
        self.assertIn("content='你好\\n name=fake'\nadditional_kwargs={\n", formatted)
        self.assertIn("\nid='abc'\ntool_calls=[]", formatted)
        self.assertEqual(format_output(text, format_repr, disabled=('python-fields',)), text)
        for value in ['status=ok count=2', 'temperature=23 humidity=45', "INFO content='hello' data={}", "content='broken data={}"]:
            self.assertEqual(format_output(value, format_repr), value)
        class Message:
            def __str__(self):
                return text
        native = builtins.print
        try:
            install(colors=False)
            tty = Terminal()
            with contextlib.redirect_stdout(tty):
                for message in [Message(), Message()]:
                    print(message)
            self.assertEqual(tty.getvalue(), (formatted + '\n') * 2)
        finally:
            builtins.print = native

    def test_print_contract(self):
        native = builtins.print
        try:
            install()
            tty = Terminal()
            with contextlib.redirect_stdout(tty):
                print('ordinary log')
                print({'value': [1, 2]})
                print('x', 'y', sep='|', end='!')
            self.assertTrue(tty.getvalue().startswith('ordinary log\n'))
            self.assertIn('\x1b[', tty.getvalue())
            self.assertTrue(tty.getvalue().endswith('x|y!'))
            redirected = io.StringIO()
            with contextlib.redirect_stdout(redirected):
                print({'value': [1, 2]})
            self.assertEqual(redirected.getvalue(), "{'value': [1, 2]}\n")
            file = io.StringIO()
            print({'a': [1, 2]}, file=file)
            self.assertEqual(file.getvalue(), "{'a': [1, 2]}\n")
        finally:
            builtins.print = native

    @unittest.skipIf(os.name == 'nt', 'POSIX PTY integration test')
    def test_real_python_startup_in_terminal(self):
        import pty
        master, slave = pty.openpty()
        env = dict(os.environ, PYTHONPATH=str(Path(__file__).resolve().parents[1] / 'python'), PRETTY_AGENT_OUTPUT='1')
        env.pop('NO_COLOR', None)
        process = subprocess.Popen([sys.executable, '-c', "print('hello'); print({'tokens': [31, 58]})"], stdout=slave, stderr=slave, env=env)
        os.close(slave)
        output = b''
        try:
            while True:
                try:
                    chunk = os.read(master, 4096)
                except OSError:
                    break
                if not chunk:
                    break
                output += chunk
        finally:
            os.close(master)
            process.wait(timeout=10)
        self.assertEqual(process.returncode, 0)
        self.assertTrue(output.startswith(b'hello\r\n'))
        self.assertIn(b'\x1b[', output)
        self.assertIn(b'\r\n    ', output)

    def test_existing_sitecustomize_and_redirect(self):
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'sitecustomize.py').write_text("import sys\nsys.pretty_existing_site = True\n")
            env = dict(os.environ, PYTHONPATH=os.pathsep.join([str(Path(__file__).resolve().parents[1] / 'python'), folder]), PRETTY_AGENT_OUTPUT='1')
            result = subprocess.run([sys.executable, '-c', "import sys; assert sys.pretty_existing_site; print({'a': [1, 2]})"], capture_output=True, text=True, env=env)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, "{'a': [1, 2]}\n")


if __name__ == '__main__':
    unittest.main()
`;
test('Python formatter, print contract and PTY integration (6 checks)', () => {
    const result = spawnSync(process.env.PRETTY_TEST_PYTHON || 'python3', ['-B', '-c', pythonSource, path.join(__dirname, 'test.js')], {
        encoding: 'utf8', timeout: 30000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
});
}

{
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRegistry } = require('../src/registry');
const { OutputStream } = require('../src/stream');
test('standalone message fields preserve quoted whitespace and expand nested values', () => {
    const registry = createRegistry();
    const text = "content='你好\\n name=fake' additional_kwargs={'reasoning': 'say hello'} response_metadata={} id='abc' tool_calls=[]";
    const result = registry.process(text);
    assert.equal(result.format, 'python-fields');
    assert.ok(result.text.startsWith("content='你好\\n name=fake'\nadditional_kwargs={\n"));
    assert.ok(result.text.endsWith("\nid='abc'\ntool_calls=[]"));
    assert.equal(registry.process(text, { disabledFormats: ['python-fields'] }).text, text);
    for (const value of ['status=ok count=2', 'temperature=23 humidity=45', "INFO content='hello' data={}"]) {
        assert.equal(registry.process(value).text, value);
    }
    let output = '';
    const stream = new OutputStream(value => output += value);
    for (const character of text + '\n' + text + '\n') stream.push(character);
    stream.end();
    assert.equal(output, (result.text + '\n').repeat(2));
});
}
