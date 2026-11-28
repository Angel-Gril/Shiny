"""Add explicit security-header includes to existing Nginx scopes.

This transformer preserves routing, cache/SEO headers and static CSP declarations.
It handles quoted arguments, comments and nested blocks; unknown header-bearing
contexts fail before any output is written. It never reloads or edits live files.
"""
import argparse
from pathlib import Path
import re

INCLUDE = 'include /etc/nginx/snippets/shiny-security-headers.conf;'
CSP_INCLUDE = 'include /etc/nginx/snippets/shiny-security-csp.conf;'
MANAGED = {
    'strict-transport-security', 'x-content-type-options',
    'referrer-policy', 'permissions-policy',
}


def harden(source):
    tokens = []
    index = 0
    while index < len(source):
        char = source[index]
        if char.isspace():
            index += 1
            continue
        if char == '#':
            end = source.find('\n', index)
            index = len(source) if end < 0 else end + 1
            continue
        start = index
        if char in '"\'':
            quote = char
            index += 1
            while index < len(source) and source[index] != quote:
                index += 2 if source[index] == '\\' else 1
            if index >= len(source):
                raise ValueError('Unterminated quoted Nginx argument')
            index += 1
        elif char in '{};':
            index += 1
        else:
            while index < len(source) and not source[index].isspace() and source[index] not in '{};#':
                index += 2 if source[index] == '\\' else 1
        tokens.append((source[start:index], start, index))

    root = {'kind': '', 'open': 0, 'statements': []}
    scopes = [root]
    stack = [root]
    statement = []
    for token in tokens:
        value, start, end = token
        if value == '{':
            if not statement:
                raise ValueError('Unexpected Nginx block')
            child = {'kind': statement[0][0], 'open': end, 'statements': []}
            scopes.append(child)
            stack.append(child)
            statement = []
        elif value == '}':
            if len(stack) == 1 or statement:
                raise ValueError('Unexpected Nginx block ending')
            stack.pop()
        elif value == ';':
            if not statement:
                raise ValueError('Empty Nginx directive')
            stack[-1]['statements'].append((statement, statement[0][1], end))
            statement = []
        else:
            statement.append(token)
    if len(stack) != 1 or statement:
        raise ValueError('Unterminated Nginx configuration')

    edits = []
    for scope in scopes:
        statements = scope['statements']
        has_headers = any(words[0][0] in ['add_header', 'proxy_hide_header'] for words, _, _ in statements)
        includes = {words[1][0].strip('"\'') for words, _, _ in statements if words[0][0] == 'include' and len(words) == 2}
        already = '/etc/nginx/snippets/shiny-security-headers.conf' in includes
        if scope['kind'] != 'server' and not has_headers and not already:
            continue
        if scope['kind'] not in ['server', 'location']:
            raise ValueError('Review security headers in unsupported context: ' + scope['kind'])
        local_csp = any(words[0][0] == 'add_header' and len(words) > 1 and words[1][0].lower() in ['content-security-policy', 'content-security-policy-report-only'] for words, _, _ in statements)
        for words, start, end in statements:
            directive = words[0][0]
            if directive == 'server_tokens' or directive == 'add_header' and len(words) > 1 and words[1][0].lower() in MANAGED:
                edits.append((start, end, ''))
        needed = []
        if not already:
            needed.append(INCLUDE)
        if not local_csp and '/etc/nginx/snippets/shiny-security-csp.conf' not in includes:
            needed.append(CSP_INCLUDE)
        if needed:
            opening = scope['open']
            line_start = source.rfind('\n', 0, opening) + 1
            indent = re.match(r'\s*', source[line_start:opening]).group().replace('\n', '') + '    '
            edits.append((opening, opening, '\n' + '\n'.join(indent + value for value in needed) + '\n'))
    result = source
    for start, end, value in sorted(edits, reverse=True):
        result = result[:start] + value + result[end:]
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    result = harden(args.input.read_text(encoding='utf-8'))
    args.output.write_text(result, encoding='utf-8')
