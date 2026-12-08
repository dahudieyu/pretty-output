# 更新记录 / Changelog

## 0.1.1

### 中文

- 修复循环打印单条 LangChain/Pydantic 消息时不格式化的问题。
- 新增 python-fields 处理器，支持无外层括号的 key=value 字段序列。
- 支持 Python 原终端、命令管道和剪贴板等输入路径，保留引号与字符串内容。
- 补充单条消息、嵌套元数据、循环打印及处理器禁用的回归验证。

### English

- Fixed missing formatting when printing individual LangChain/Pydantic messages in a loop.
- Added the `python-fields` provider for `key=value` field sequences without enclosing brackets.
- Supported Python original-terminal output, command pipelines, and clipboard input while preserving quotes and string contents.
- Added regression coverage for individual messages, nested metadata, loop output, and disabling the provider.

## 0.1.0

### 中文

首个发布版本。

- 支持 Python print 在原终端自动缩进与彩色显示。
- 内置 JSON、Python repr、Java Record 和结构化 HTML/XML 处理器。
- 支持命令管道、终端旁路监听、剪贴板与编辑器选区格式化。
- 提供 JavaScript、Python 处理器注册接口，支持按处理器 ID 禁用格式。
- 提供彩虹括号、语法配色、缩进设置和终端字体设置入口。
- 完成 Python、JavaScript、C、C++、Java、Ruby、Perl 的结构化输出测试。
- 覆盖字符串保护、大整数保留及 500 条分块嵌套 JSON 的内容一致性验证。

### English

Initial release.

- Added automatic indentation and colored output for Python `print()` in the original terminal.
- Included providers for JSON, Python repr, Java Record output, and structural HTML/XML.
- Supported command pipelines, optional terminal output observation, clipboard text, and editor selections.
- Provided JavaScript and Python provider registration APIs, with the option to disable providers by ID.
- Added rainbow brackets, syntax colors, indentation settings, and a shortcut to terminal font settings.
- Tested structured output from Python, JavaScript, C, C++, Java, Ruby, and Perl programs.
- Covered string preservation, large integer spellings, and content consistency across 500 chunked nested JSON records.
