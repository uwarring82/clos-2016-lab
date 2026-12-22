"""Offline validator for the JSON Schema vocabulary used in run-record.json.

This is deliberately not a general JSON Schema implementation. Unknown keywords
fail, so extending the schema requires extending this validator too.
"""
import json
import math
from pathlib import Path
import re
import sys

SCHEMA = Path(__file__).resolve().parents[1] / 'schema/run-record.json'
KEYWORDS = {'$schema', 'title', 'type', 'properties', 'required',
            'additionalProperties', 'patternProperties', 'items', 'minItems',
            'maxItems', 'minimum', 'maximum', 'exclusiveMinimum', 'enum',
            'const', 'pattern', 'oneOf'}


def validate(value, schema, path='$'):
    if set(schema) - KEYWORDS:
        raise ValueError('Unsupported schema keyword')
    def require(ok):
        if not ok:
            raise ValueError('Schema mismatch at ' + path)
    if 'oneOf' in schema:
        matches = 0
        for choice in schema['oneOf']:
            try:
                validate(value, choice, path)
                matches += 1
            except ValueError:
                pass
        require(matches == 1)
    types = {'object': isinstance(value, dict), 'array': isinstance(value, list),
             'number': type(value) in (int, float) and math.isfinite(value),
             'integer': type(value) in (int, float) and math.isfinite(value) and value == int(value),
             'boolean': type(value) is bool, 'null': value is None,
             'string': isinstance(value, str)}
    if 'type' in schema:
        names = schema['type'] if isinstance(schema['type'], list) else [schema['type']]
        require(any(types[name] for name in names))
    if 'enum' in schema:
        require(value in schema['enum'])
    if 'const' in schema:
        require(value == schema['const'])
    if type(value) in (int, float):
        for key, ok in [('minimum', lambda x: value >= x), ('maximum', lambda x: value <= x),
                        ('exclusiveMinimum', lambda x: value > x)]:
            if key in schema:
                require(ok(schema[key]))
    if isinstance(value, str) and 'pattern' in schema:
        require(re.search(schema['pattern'], value) is not None)
    if isinstance(value, list):
        require(len(value) >= schema.get('minItems', 0))
        require(len(value) <= schema.get('maxItems', math.inf))
        for i, item in enumerate(value):
            validate(item, schema.get('items', {}), f'{path}[{i}]')
    if isinstance(value, dict):
        require(set(schema.get('required', [])) <= value.keys())
        props = schema.get('properties', {})
        for key, item in value.items():
            choices = [s for pattern, s in schema.get('patternProperties', {}).items() if re.search(pattern, key)]
            if key in props:
                choices.append(props[key])
            require(bool(choices) or schema.get('additionalProperties', True))
            for choice in choices:
                validate(item, choice, path + '.' + key)


if __name__ == '__main__':
    validate(json.load(sys.stdin), json.loads(SCHEMA.read_text()))
    print('Run record validates')
