"""Text-only repr layout and print integration. No eval or object introspection."""
import builtins
import re
import sys
from pretty_formats import format_output, register_formatter

_TOKEN = re.compile(r"(?:[rubfRUBF]{0,2})(?:'''[\s\S]*?'''|\"\"\"[\s\S]*?\"\"\"|'(?:\\[\s\S]|[^'\\])*'|\"(?:\\[\s\S]|[^\"\\])*\")|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_]\w*\b|[\[\]{}()]")
_STRING = re.compile(r"(?:[rubfRUBF]{0,2})['\"]")
_PAIRS = {'[': ']', '{': '}', '(': ')'}
_PALETTE = (93, 95, 96, 92, 94, 91)


def format_repr(text, indent=4, limit=1048576):
    source = text.strip()
    if len(source) > limit or not re.match(r'(?:[\[({]|[\w.]+\s*\()', source):
        return text
    # Mask entire string tokens so punctuation inside content is never reformatted.
    strings = {m.start(): m.group() for m in _TOKEN.finditer(source) if _STRING.match(m.group())}
    result, stack, i = '', [], 0
    changed = False
    def newline(value):
        return value.rstrip() + '\n' + ' ' * (indent * len(stack))
    while i < len(source):
        c = source[i]
        if i in strings:
            value = strings[i]
            result += value
            i += len(value)
            continue
        if c in "'\"":  # unmatched string, preserve input
            return text
        if c in '`/' or (c == ':' and re.search(r'[{,]\s*$', source[:i])):
            return text
        if c in _PAIRS:
            if len(stack) >= 100:
                return text
            j = i + 1
            while j < len(source) and source[j].isspace():
                j += 1
            if j < len(source) and source[j] == _PAIRS[c]:
                result += c + source[j]
                i = j + 1
                continue
            stack.append(_PAIRS[c])
            result = newline(result + c)
            changed = True
            i += 1
            while i < len(source) and source[i].isspace():
                i += 1
            continue
        if c in ']})':
            if not stack or stack.pop() != c:
                return text
            if not stack and source[i + 1:].strip():
                return text
            result = newline(result) + c
        elif c == ',' and stack:
            result = newline(result.rstrip() + ',')
            i += 1
            while i < len(source) and source[i].isspace():
                i += 1
            continue
        elif c == ':' and stack:
            result = result.rstrip() + ': '
            i += 1
            while i < len(source) and source[i].isspace():
                i += 1
            continue
        elif c in '\r\n':
            if not stack:
                return text
        else:
            result += c
        i += 1
    return result if changed and not stack else text


def colorize(text):
    result, cursor, depth = [], 0, 0
    for match in _TOKEN.finditer(text):
        token = match.group()
        result.append(text[cursor:match.start()])
        if _STRING.match(token):
            color = 96 if re.match(r'\s*:', text[match.end():]) else 92
        elif token in ']})':
            depth = max(0, depth - 1)
            color = _PALETTE[depth % len(_PALETTE)]
        elif token in '[{(':
            color = _PALETTE[depth % len(_PALETTE)]
            depth += 1
        elif token in ('None', 'True', 'False', 'null', 'true', 'false'):
            color = 95
        elif token[0].isdigit():
            color = 93
        elif re.match(r'\s*=', text[match.end():]):
            color = 96
        else:
            color = 94
        result.append(f'\033[{color}m{token}\033[0m')
        cursor = match.end()
    result.append(text[cursor:])
    return ''.join(result)


def install(indent=4, colors=True, limit=1048576, disabled=()):
    original = builtins.print
    if getattr(original, '_pretty_agent_output', False):
        return

    def pretty_print(*args, sep=' ', end='\n', file=None, flush=False):
        target = sys.stdout if file is None else file
        # Files, redirected output, and custom separators retain native print behavior.
        if (target is not sys.stdout or not getattr(target, 'isatty', lambda: False)()
                or sep not in (' ', None) or end not in ('\n', None)):
            return original(*args, sep=sep, end=end, file=file, flush=flush)
        # Convert once; preserve print's spacing and avoid repeated __str__ calls.
        text = ' '.join(str(arg) for arg in args)
        formatted = format_output(text, format_repr, indent, limit, disabled)
        if formatted != text:
            if colors:
                # Control characters embedded in repr are text, never terminal commands.
                formatted = re.sub(r'[\x00-\x08\x0b-\x1f\x7f-\x9f]', '', formatted)
                formatted = colorize(formatted)
            return original(formatted, end=end, file=file, flush=flush)
        return original(text, end=end, file=file, flush=flush)

    pretty_print._pretty_agent_output = True
    builtins.print = pretty_print
