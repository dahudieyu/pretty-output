"""Loaded by Python only in terminals configured by Pretty Agent Output."""
import os as _os
import sys as _sys

# Respect an existing sitecustomize elsewhere on sys.path.
from importlib.machinery import PathFinder as _PathFinder
_here = _os.path.realpath(_os.path.dirname(__file__))
_paths = [p for p in _sys.path if _os.path.realpath(p or _os.getcwd()) != _here]
_spec = _PathFinder.find_spec('sitecustomize', _paths)
if _spec and _spec.loader and _spec.origin != __file__:
    # Execute in a separate module, keeping the original customization's namespace.
    from importlib.util import module_from_spec as _module_from_spec
    _module = _module_from_spec(_spec)
    _previous = _sys.modules.get('sitecustomize')
    _sys.modules['sitecustomize'] = _module
    try:
        _spec.loader.exec_module(_module)
    finally:
        _sys.modules['sitecustomize'] = _previous

if _os.environ.get('PRETTY_AGENT_OUTPUT') == '1':
    from pretty_agent_output import install as _install
    _install(
        disabled=tuple(_os.environ.get('PRETTY_OUTPUT_DISABLED', '').split(',')),
        indent=max(1, min(8, int(_os.environ.get('PRETTY_AGENT_INDENT', '4')))),
        colors=_os.environ.get('PRETTY_AGENT_COLORS', '1') == '1' and 'NO_COLOR' not in _os.environ,
        limit=int(_os.environ.get('PRETTY_AGENT_LIMIT', '1048576')),
    )
