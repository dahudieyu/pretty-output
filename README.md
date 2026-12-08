# Pretty Output

VS Code 终端输出格式化插件。将嵌套数据展开缩进，并为括号、字段、字符串和数字配色；普通日志保留原样。

- 当前版本：`0.1.0`
- 发布者：`dahudieyu`
- 插件 ID：`dahudieyu.pretty-agent-output`
- VS Code：`1.93.0` 或更新版本

## 安装与使用

在 VS Code 扩展面板右上角选择「… → 从 VSIX 安装」，选择本目录的 `pretty-agent-output-0.1.0.vsix`。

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

打包使用官方 `@vscode/vsce` 工具，首次运行需要 npm 网络访问。生成文件为 `pretty-agent-output-0.1.0.vsix`；上传 Marketplace 时选择该文件。修改版本号后会生成对应版本的安装包，发布前清理旧包即可。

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

`status` 支持 `complete`、`incomplete`（继续等待）、`reject`（保留原文）。异常会被隔离；处理器仍需自行保证快速、无副作用。内置优先级：json（30）、markup（20）、java-object（15）、python-repr（10）。`api.format(text, options)` 可直接处理文本；options 支持 indentSize、maxBufferSize、disabledFormats。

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
└── pretty-agent-output-0.1.0.vsix
```

## LICENSE

项目采用 MIT 许可证，`package.json` 的 `license` 字段为 `MIT`，根目录 `LICENSE` 保存许可证完整正文与版权声明。发布包会包含此文件。

许可证文件不是运行脚本，也不需要编译。当前版权声明为 `Copyright (c) 2026 dahudieyu`；保留许可证正文即可。具体授权条件以 LICENSE 全文为准。
