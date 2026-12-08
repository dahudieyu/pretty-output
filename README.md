## English

Pretty Output is a VS Code extension that formats structured terminal output with indentation and colors for brackets, fields, strings, and numbers. Ordinary log lines are preserved.

- Version: `0.1.1`
- Publisher: `dahudieyu`
- Extension ID: `dahudieyu.pretty-agent-output`
- Requires VS Code `1.93.0` or later and a trusted workspace.

### Installation and quick start

In the VS Code Extensions view, select **… → Install from VSIX…** and choose `pretty-agent-output-0.1.1.vsix`.

After installing or updating, restart VS Code, close existing terminals, and create a new terminal so the Python integration can load.

Use Python's default `print()` to format nested data in the same terminal:

```python
print({"user": {"name": "Alice", "active": True}, "roles": ["admin", "editor"]})
```

Output (with colors in the terminal):

```python
{
    'user': {
        'name': 'Alice',
        'active': True
    },
    'roles': [
        'admin',
        'editor'
    ]
}
```

JSON and structural HTML/XML strings printed by Python are also detected:

```python
print('{"code":200,"data":{"items":[1,2]},"error":null}')
print('<div class="card"><h1>Hello</h1><p>Example content</p></div>')
```

### Looping over Python messages

Standalone field sequences such as `content='Hello' additional_kwargs={} response_metadata={}` are also formatted. This supports Pydantic-style message output, including LangChain messages:

```python
for message in response["messages"]:
    print(message)
```

Each field appears on its own line, with nested values indented. String contents and escaped newlines are preserved. Disable this provider with `prettyOutput.disabledFormats: ["python-fields"]`.

### Supported output

| Format or source | How it is handled |
| --- | --- |
| Python dictionaries, lists, tuples, and object repr | Automatically through print in newly created terminals |
| JSON | Dedicated provider; preserves large integer spellings, field order, and escapes |
| Structural HTML/XML | Indents nested tags |
| Java Map/Record and ordinary JS object text | Through the CLI or optional terminal observation |
| JSON/HTML/XML stdout from C, C++, Java, JS, Ruby, and Perl | Through a CLI pipe or optional terminal observation |
| Existing text | Clipboard and editor selection commands |

For other programs, pipe stdout through the CLI to display formatted output in the same terminal. Run these examples from the extension directory; Node.js is required:

```sh
./your-c-program | node src/cli.js
java YourProgram.java | node src/cli.js
node your-script.js | node src/cli.js --indent 2
```

Alternatively, enable `prettyOutput.observeOtherPrograms` to read command output through VS Code Shell Integration and display results in a separate **Pretty Output** terminal. Python output may appear twice when this option is enabled.

### Limitations

- Automatic formatting in the original terminal currently applies to Python print. C, Java, JS, and other programs require a pipe or optional terminal observation.
- The extension formats output text. It does not format source code or support every language's native object representation.
- Structured data must start at the beginning of a line, optionally after whitespace. Use `print(data)`; lines such as `print('data:', data)` are preserved.
- HTML mixed text content, script/style/pre/textarea blocks, unknown JS regular expressions, template literals, and Ruby symbol hashes are preserved.
- Browser developer tools, notebooks, the Debug Console, and full interactive terminal applications are outside the supported capture paths.
- Incomplete input or input exceeding the buffer limit is preserved. Escaped `\n` inside strings remains escaped.
- Pipes receive stdout only and make upstream stdout non-TTY, so they are unsuitable for interactive applications. CLI and observation modes remove terminal control sequences.

### Commands and configuration

Open the Command Palette with Ctrl/Cmd+Shift+P and search for **Pretty Output**. Command labels currently use Chinese; the table below explains them in English.

| Command label | Purpose |
| --- | --- |
| 显示格式化终端 | Show the terminal containing clipboard or observed output |
| 格式化剪贴板 | Format clipboard text for display without modifying the clipboard |
| 格式化编辑器选中文本 | Format the selection for display without editing the source file |
| 开关自动格式化 | Toggle automatic formatting |
| 终端字体设置 | Open terminal font, size, weight, and line-height settings |

| Setting | Default | Purpose |
| --- | --- | --- |
| `prettyOutput.enabled` | `true` | Enable automatic formatting |
| `prettyOutput.originalTerminal` | `true` | Enable Python print integration in the original terminal |
| `prettyOutput.colors` | `true` | Enable bracket and syntax colors |
| `prettyOutput.indentSize` | `4` | Indentation width, from 1 to 8 spaces |
| `prettyOutput.maxBufferSize` | `1048576` | Maximum characters in an input record |
| `prettyOutput.autoShow` | `true` | Automatically show the observation terminal |
| `prettyOutput.observeOtherPrograms` | `false` | Also observe output from other programs |
| `prettyOutput.disabledFormats` | `[]` | Disable providers by ID |

Changes to Python integration settings take effect in newly created terminals. The `NO_COLOR` environment variable disables colors for the Python integration.

### How Python integration works

The extension uses terminal environment variables, including `PYTHONPATH` and `PRETTY_AGENT_*`, to load its bundled `sitecustomize.py` and wrap `builtins.print`. It does not modify your Python installation or project files. An existing sitecustomize module is initialized first.

Only print calls with terminal stdout, the default separator, and a newline are formatted. File writes, redirected output, custom separators, and calls without a trailing newline retain native behavior. Output text is never evaluated as code.

Python's `-I`, `-E`, and `-S` options, or environments that remove PYTHONPATH, bypass this integration. Disable `prettyOutput.originalTerminal` and create a new terminal to restore ordinary behavior.

### Development, testing, and packaging

Open this directory in VS Code and press F5 to launch an Extension Development Host. F5 is only needed for development.

```sh
npm test
npm run check
npm run package
```

The single test file, `test/test.js`, covers formatting, chunked streams, colors, real programs in multiple languages, and Python print/PTY integration. Python test code is embedded in the same file and runs in a Python subprocess.

Tests cover JSON, HTML/XML, and ordinary logs emitted by Python, JavaScript, C, C++, Java, Ruby, and Perl, plus Node object output, Java Map/Record output, and 500 chunked nested JSON records. These are command-line integration tests; they do not imply full VS Code UI automation coverage.

Node.js and Python are required for the test suite. Missing language runtimes are reported as skipped. Set `PRETTY_REQUIRE_LANGUAGES=1` to fail when a required language runtime is unavailable. Optional overrides:

| Variable | Purpose |
| --- | --- |
| `PRETTY_TEST_JAVA` | Path to a Java executable; macOS tests also try existing PyCharm/DBeaver JVMs |
| `PRETTY_TEST_SDK` | C/C++ SDK path |
| `PRETTY_TEST_PYTHON` | Python interpreter for integration tests |

Packaging uses the official `@vscode/vsce` tool and requires npm network access on first use. It generates `pretty-agent-output-0.1.1.vsix`, which can be uploaded to Marketplace. Updating the package version changes the generated filename.

### Adding format providers

Processing pipeline: input adapter → bounded stream buffer → format detection → layout → colors → output adapter.

Other VS Code extensions can register synchronous JavaScript providers:

```js
const extension = vscode.extensions.getExtension('dahudieyu.pretty-agent-output');
if (!extension) return;
const api = await extension.activate();
const registration = api.registerFormatter({
    id: 'my-format',
    priority: 100,
    detect: text => text.startsWith('MYFORMAT:'),
    format: text => ({
        status: 'complete',
        text: text.replace('MYFORMAT:', 'MYFORMAT:\n')
    })
});
context.subscriptions.push(registration);
```

Provider statuses are `complete`, `incomplete` (wait for more input), and `reject` (preserve the input). Exceptions are isolated, but providers must still run quickly and avoid side effects. Built-in priorities: json (30), markup (20), java-object (15), python-fields (12), python-repr (10).

Call `api.format(text, options)` to process text directly. Options include indentSize, maxBufferSize, and disabledFormats.

Python's original-terminal integration uses a separate Python provider implementation to avoid spawning an external process for every print call:

```python
from pretty_agent_output import register_formatter

unregister = register_formatter(
    'my-format',
    detect=lambda text: text.startswith('MYFORMAT:'),
    formatter=lambda text, indent: text.replace('MYFORMAT:', 'MYFORMAT:\n'),
    priority=100,
)
```

JavaScript and Python registrations are independent. Implement a provider for the input path you need.

### Project layout

```text
pretty-output/
├── .vscode/             Development launch configuration
├── assets/icon.png      Extension icon
├── python/              Python original-terminal adapter
├── src/                 VS Code extension, providers, and CLI
├── test/test.js         Single test file
├── package.json         Extension manifest and development commands
├── CHANGELOG.md         Release notes
├── LICENSE              Full MIT license text
├── README.md            Usage and development documentation
└── pretty-agent-output-0.1.1.vsix
```

### License

The project uses the MIT license. The `license` field in `package.json` is `MIT`, and the root `LICENSE` file contains the full license text and copyright notice. This file is included in the extension package.

The copyright notice is `Copyright (c) 2026 dahudieyu`. Keep the license text with the project; the full terms are defined in LICENSE.



# Pretty Output

[中文说明](#中文说明) | [English](#english)

## 中文说明

VS Code 终端输出格式化插件。将嵌套数据展开缩进，并为括号、字段、字符串和数字配色；普通日志保留原样。

- 当前版本：`0.1.1`
- 发布者：`dahudieyu`
- 插件 ID：`dahudieyu.pretty-agent-output`
- VS Code：`1.93.0` 或更新版本

## 安装与使用

在 VS Code 扩展面板右上角选择「… → 从 VSIX 安装」，选择本目录的 `pretty-agent-output-0.1.1.vsix`。

安装或更新后，重新打开 VS Code，并关闭旧终端、新建终端。需要信任当前工作区。

Python 使用默认 `print()` 即可在原终端自动格式化：

```python
print({"user": {"name": "小明", "active": True}, "roles": ["admin", "editor"]})
```

显示效果（实际终端有配色）：

```python
{
    'user': {
        'name': '小明',
        'active': True
    },
    'roles': [
        'admin',
        'editor'
    ]
}
```

Python 打印的 JSON 和结构化 HTML/XML 文本也会自动识别：

```python
print('{"code":200,"data":{"items":[1,2]},"error":null}')
print('<div class="card"><h1>你好</h1><p>测试内容</p></div>')
```

## 循环打印单条消息

支持 `content='你好' additional_kwargs={} response_metadata={}` 这种无外层括号的字段序列，包括 LangChain 单条消息：

```python
for message in response["messages"]:
    print(message)
```

字段逐行显示，嵌套值展开缩进；字符串与转义换行保留原样。可通过 `prettyOutput.disabledFormats: ["python-fields"]` 禁用该处理器。

## 支持范围

| 内容或来源 | 使用方式 |
| --- | --- |
| Python 字典、列表、元组、对象 repr | 新终端的 Python print 自动处理 |
| JSON | 独立处理器识别，保留大整数、字段顺序及转义拼写 |
| 结构化 HTML/XML | 按标签层级展开 |
| Java Map、Record，普通 JS 对象文本 | 经 CLI 或旁路监听处理 |
| C、C++、Java、JS、Ruby、Perl 的 JSON/HTML/XML stdout | CLI 管道，或开启旁路监听 |
| 已有输出文本 | 剪贴板或编辑器选区命令 |

其他程序通过管道接入时，结果仍在当前终端显示。在本插件目录执行（需要 Node.js）：

```sh
./your-c-program | node src/cli.js
java YourProgram.java | node src/cli.js
node your-script.js | node src/cli.js --indent 2
```

无管道时，可在设置中启用 `prettyOutput.observeOtherPrograms`，通过 Shell Integration 读取命令输出，并显示到独立的 Pretty Output 终端。开启后，Python 的结果可能重复显示。

### 边界与限制

- 原终端自动处理目前针对 Python print；C、Java、JS 等尚不支持无配置透明接管原终端。
- 处理的是输出文本，不是各语言的源代码；不保证所有原生对象表示都能排版。
- 数据应从行首开始，例如 `print(data)`；`print('data:', data)` 带日志前缀时保留原样。
- HTML 混合正文、script/style/pre/textarea，未知 JS 正则、模板字符串、Ruby symbol hash 等保留原样。
- 不处理浏览器开发者工具、Notebook、Debug Console 或完整的交互式终端应用。
- 超过缓冲限制或缺少闭合括号时保留原文。字符串内的 `\n` 不会展开成真实换行。
- 管道只接收 stdout，上游会失去 TTY 状态，不适用于交互式程序。管道与旁路模式会移除终端控制码。

## 命令与设置

按 Ctrl/Cmd+Shift+P 搜索 `Pretty Output`：

| 命令 | 用途 |
| --- | --- |
| 显示格式化终端 | 显示剪贴板或旁路结果 |
| 格式化剪贴板 | 展示格式化结果，不修改剪贴板 |
| 格式化编辑器选中文本 | 展示结果，不修改源文件 |
| 开关自动格式化 | 启用或关闭格式化 |
| 终端字体设置 | 调整终端字体、字号、字重和行高 |

| 设置 | 默认值 | 用途 |
| --- | --- | --- |
| `prettyOutput.enabled` | `true` | 启用自动格式化 |
| `prettyOutput.originalTerminal` | `true` | Python print 原终端模式 |
| `prettyOutput.colors` | `true` | 彩虹括号与语法配色 |
| `prettyOutput.indentSize` | `4` | 缩进空格数，1–8 |
| `prettyOutput.maxBufferSize` | `1048576` | 单个输入片段字符数上限 |
| `prettyOutput.autoShow` | `true` | 旁路模式自动显示结果终端 |
| `prettyOutput.observeOtherPrograms` | `false` | 同时旁路监听其他程序 |
| `prettyOutput.disabledFormats` | `[]` | 禁用处理器 ID |

Python 原终端相关设置在新终端中生效；`NO_COLOR` 环境变量可关闭其配色。

## Python 原终端模式原理

通过终端环境变量 `PYTHONPATH` 和 `PRETTY_AGENT_*` 加载附带的 `sitecustomize.py`，包装 `builtins.print`。不会修改 Python 安装或项目文件；已有其他 sitecustomize 时会先执行它的初始化。

仅处理 stdout 为终端、默认分隔符和换行的 print。文件写入、重定向、自定义分隔符或不换行的输出保留原行为。不会执行返回文本中的代码。

Python 的 `-I`、`-E`、`-S` 或自行清除 PYTHONPATH 的环境会跳过加载。关闭 `prettyOutput.originalTerminal` 并新建终端可恢复普通模式。

## 开发、测试与打包

用 VS Code 打开本目录，按 F5 可启动插件调试窗口。日常安装使用不需要 F5。

```sh
npm test
npm run check
npm run package
```

仅保留一个测试文件 `test/test.js`，覆盖格式化、分块流、颜色、跨语言程序与 Python print/PTY 集成。Python 测试代码也在这个文件内，运行时由 Python 子进程执行。

实测 Python、JavaScript、C、C++、Java、Ruby、Perl 的 JSON、HTML/XML、普通日志，另覆盖 Node 对象、Java Map/Record 与 500 条分块嵌套 JSON。测试验证命令行链路，不代表逐项完成 VS Code UI 自动化测试。

测试需要 Node.js 和 Python；语言运行环境缺失会显示 skip。设置 `PRETTY_REQUIRE_LANGUAGES=1` 可要求所有语言环境可用。Java 可用 `PRETTY_TEST_JAVA` 指定路径；macOS 也会尝试已有 PyCharm/DBeaver 的 JVM。`PRETTY_TEST_SDK` 可指定 C/C++ SDK；`PRETTY_TEST_PYTHON` 可指定 Python 集成测试解释器。

打包使用官方 `@vscode/vsce` 工具，首次运行需要 npm 网络访问。生成文件为 `pretty-agent-output-0.1.1.vsix`；上传 Marketplace 时选择该文件。修改版本号后会生成对应版本的安装包，发布前清理旧包即可。

## 扩展格式处理器

处理流程：输入适配器 → 有界分块缓冲 → 格式识别 → 排版 → 配色 → 输出适配器。

其他 VS Code 扩展可注册同步 JavaScript 处理器：

```js
const extension = vscode.extensions.getExtension('dahudieyu.pretty-agent-output');
if (!extension) return;
const api = await extension.activate();
const registration = api.registerFormatter({
    id: 'my-format',
    priority: 100,
    detect: text => text.startsWith('MYFORMAT:'),
    format: text => ({
        status: 'complete',
        text: text.replace('MYFORMAT:', 'MYFORMAT:\n')
    })
});
context.subscriptions.push(registration);
```

`status` 支持 `complete`、`incomplete`（继续等待）、`reject`（保留原文）。异常会被隔离；处理器仍需自行保证快速、无副作用。内置优先级：json（30）、markup（20）、java-object（15）、python-fields（12）、python-repr（10）。`api.format(text, options)` 可直接处理文本；options 支持 indentSize、maxBufferSize、disabledFormats。

Python 原终端适配器使用独立的 Python 处理器实现，避免每次 print 启动外部进程：

```python
from pretty_agent_output import register_formatter

unregister = register_formatter(
    'my-format',
    detect=lambda text: text.startswith('MYFORMAT:'),
    formatter=lambda text, indent: text.replace('MYFORMAT:', 'MYFORMAT:\n'),
    priority=100,
)
```

两个运行时的注册接口独立。新增格式可针对对应输入路径实现。

## 目录

```text
pretty-output/
├── .vscode/             开发调试配置
├── assets/icon.png      插件图标
├── python/              Python 原终端适配器
├── src/                 VS Code 扩展、处理器和 CLI
├── test/test.js         唯一测试文件
├── package.json         插件配置和开发命令
├── CHANGELOG.md         更新记录
├── LICENSE              MIT 许可证正文
├── README.md            使用与开发说明
└── pretty-agent-output-0.1.1.vsix
```

## LICENSE

项目采用 MIT 许可证，`package.json` 的 `license` 字段为 `MIT`，根目录 `LICENSE` 保存许可证完整正文与版权声明。发布包会包含此文件。

许可证文件不是运行脚本，也不需要编译。当前版权声明为 `Copyright (c) 2026 dahudieyu`；保留许可证正文即可。具体授权条件以 LICENSE 全文为准。

---