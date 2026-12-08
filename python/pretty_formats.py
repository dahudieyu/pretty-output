"""Independent format providers for Python's original-terminal adapter."""
import ast
import io
import tokenize
import json
import re

_PROVIDERS = []
_VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
_MARKUP_TOKEN = re.compile(r'''<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|</?[A-Za-z][\w:.-]*(?:"[^"]*"|'[^']*'|[^'"<>])*>|<!DOCTYPE[^<>]*>|[^<]+''', re.I)


def register_formatter(name, detect, formatter, priority=0):
    if any(p[1] == name for p in _PROVIDERS):
        raise ValueError('Duplicate formatter: ' + name)
    entry = (priority, name, detect, formatter)
    _PROVIDERS.append(entry)
    _PROVIDERS.sort(key=lambda p: p[0], reverse=True)
    def unregister():
        if entry in _PROVIDERS:
            _PROVIDERS.remove(entry)
    return unregister


def format_markup(text, indent=4):
    source = text.strip()
    tokens = _MARKUP_TOKEN.findall(source)
    if ''.join(tokens) != source or re.search(r'<(?:script|style|pre|textarea)\b|<!ENTITY', source, re.I):
        return text
    root = {'children': []}
    stack = [root]
    for token in tokens:
        if token.startswith('</'):
            match = re.fullmatch(r'</([\w:.-]+)\s*>', token)
            if len(stack) == 1 or not match or stack[-1]['name'] != match[1]:
                return text
            stack.pop()['close'] = token
        elif re.match(r'<[A-Za-z]', token):
            name = re.match(r'<([\w:.-]+)', token)[1]
            node = {'name': name, 'open': token, 'children': []}
            stack[-1]['children'].append(node)
            if not re.search(r'/\s*>$', token) and name.lower() not in _VOID:
                stack.append(node)
            if len(stack) > 100:
                return text
        else:
            stack[-1]['children'].append(token)
    if len(stack) != 1:
        return text
    def render(node, depth):
        if isinstance(node, str):
            return node
        children = node['children']
        if not any(isinstance(c, dict) for c in children):
            return node.get('open', '') + ''.join(children) + node.get('close', '')
        if any(isinstance(c, str) and c.strip() and not c.startswith('<') for c in children):
            raise ValueError('Preserve mixed text content')
        children = [c for c in children if not isinstance(c, str) or c.strip()]
        return (node['open'] + '\n' if 'open' in node else '') + '\n'.join(' ' * (indent * depth) + render(c, depth + 1) for c in children) + ('\n' + ' ' * (indent * (depth - 1)) + node['close'] if 'close' in node else '')
    try:
        return render(root, 0)
    except ValueError:
        return text


def format_fields(text, repr_formatter, indent=4, limit=1048576):
    """Format Pydantic-style str: key=value key=value, without inventing a type."""
    source = text.strip()
    if not re.match(r'[A-Za-z_]\w*=', source) or len(source) > limit:
        return text
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(source).readline))
        offsets = [0]
        for line in source.splitlines(keepends=True):
            offsets.append(offsets[-1] + len(line))
        starts, depth = [], 0
        for index, token in enumerate(tokens[:-1]):
            if token.type == tokenize.OP:
                if token.string in '[({':
                    depth += 1
                elif token.string in '])}':
                    depth -= 1
                if depth < 0 or depth > 100:
                    return text
            elif depth == 0 and token.type == tokenize.NAME and tokens[index + 1].string == '=':
                start = offsets[token.start[0] - 1] + token.start[1]
                if start == 0 or source[start - 1].isspace():
                    starts.append(start)
        if depth or len(starts) < 2 or starts[0] != 0:
            return text
        fields = []
        structured = False
        for begin, end in zip(starts, starts[1:] + [len(source)]):
            field = source[begin:end].strip()
            match = re.fullmatch(r'([A-Za-z_]\w*)=(.+)', field, re.S)
            if not match:
                return text
            value = match[2]
            node = ast.parse(value, mode='eval').body  # Validate syntax; never evaluate.
            if not isinstance(node, (ast.Constant, ast.List, ast.Tuple, ast.Dict, ast.Set, ast.Call, ast.UnaryOp)):
                return text
            structured |= isinstance(node, (ast.List, ast.Tuple, ast.Dict, ast.Set, ast.Call)) or isinstance(getattr(node, 'value', None), str)
            fields.append(match[1] + '=' + repr_formatter(value, indent, limit))
        return '\n'.join(fields) if structured else text
    except (SyntaxError, ValueError, tokenize.TokenError, IndentationError, RecursionError):
        return text


def format_output(text, repr_formatter, indent=4, limit=1048576, disabled=()):
    if len(text) > limit:
        return text
    for _, name, detect, formatter in _PROVIDERS:
        if name in disabled:
            continue
        try:
            if detect(text):
                result = formatter(text, indent)
                if isinstance(result, str):
                    return result
        except Exception:
            continue
    try:
        if isinstance(json.loads(text), (list, dict)):
            return text if 'json' in disabled else repr_formatter(text, indent, limit)
    except (ValueError, RecursionError):
        pass
    if re.match(r'\s*\[[A-Z][A-Z\d_ -]*\]', text):
        return text
    if 'markup' not in disabled and re.match(r'\s*<[A-Za-z!?]', text):
        return format_markup(text, indent)
    if 'python-fields' not in disabled and re.match(r'\s*[A-Za-z_]\w*=', text):
        return format_fields(text, repr_formatter, indent, limit)
    if 'python-repr' not in disabled:
        return repr_formatter(text, indent, limit)
    return text
