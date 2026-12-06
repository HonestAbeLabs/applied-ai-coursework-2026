"""Bounded, independent retrieval and arithmetic tool adapters."""
import ast
import json
import math
import operator
import re
from pathlib import Path

class ToolError(ValueError):
    pass

def tokens(text):
    stop = {'what', 'is', 'the', 'a', 'an', 'and', 'of', 'to', 'how', 'does', 'explain', 'please', 'why', 'in', 'for', 'with'}
    return set(re.findall(r'[a-z0-9]+', text.lower())) - stop

class DocumentTool:
    """Load a local curated JSON document collection; never execute document text."""
    def __init__(self, path):
        self.path = Path(path)

    def search(self, query):
        try:
            if self.path.stat().st_size > 1_000_000:
                raise ToolError('Document collection exceeds 1 MB limit.')
            docs = json.loads(self.path.read_text(encoding='utf-8'))
            if not isinstance(docs, list) or not 1 <= len(docs) <= 100:
                raise ToolError('Collection must contain 1-100 documents.')
            seen = set()
            for doc in docs:
                if not isinstance(doc, dict):
                    raise ToolError('Each document must be an object.')
                for key in ('id', 'title', 'text', 'example', 'quiz', 'answer', 'source', 'keywords'):
                    if not isinstance(doc.get(key), str) or not doc[key].strip() or len(doc[key]) > 3000:
                        raise ToolError('Invalid document schema.')
                if doc['id'] in seen:
                    raise ToolError('Document IDs must be unique.')
                seen.add(doc['id'])
                if not doc['source'].startswith('https://'):
                    raise ToolError('Source must be an HTTPS citation.')
            q = tokens(query)
            scored = []
            for doc in docs:
                terms = tokens(doc['title'] + ' ' + doc['keywords'])
                score = len(q & terms) / max(1, len(q))
                if score >= 0.34:
                    scored.append((score, doc))
            scored.sort(key=lambda x: (-x[0], x[1]['id']))
            return [{**d, 'score': round(s, 3)} for s, d in scored[:2]]
        except (OSError, UnicodeError, json.JSONDecodeError, TypeError, AttributeError) as exc:
            raise ToolError('Document collection unavailable or malformed.') from exc

class CalculatorTool:
    """AST allowlist, no eval/exec, names, calls, attributes, strings or I/O."""
    OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
           ast.Div: operator.truediv, ast.Pow: operator.pow}

    def calculate(self, expression):
        if not isinstance(expression, str) or not 1 <= len(expression) <= 160:
            raise ToolError('Use an arithmetic expression of 1-160 characters.')
        try:
            tree = ast.parse(expression, mode='eval')
            if sum(1 for _ in ast.walk(tree)) > 60:
                raise ToolError('Expression is too complex.')
            def visit(node):
                if isinstance(node, ast.Expression):
                    return visit(node.body)
                if isinstance(node, ast.Constant) and type(node.value) in (int, float):
                    value = node.value
                elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
                    value = visit(node.operand) * (-1 if isinstance(node.op, ast.USub) else 1)
                elif isinstance(node, ast.BinOp) and type(node.op) in self.OPS:
                    left, right = visit(node.left), visit(node.right)
                    if isinstance(node.op, ast.Pow) and abs(right) > 12:
                        raise ToolError('Exponent magnitude must be at most 12.')
                    value = self.OPS[type(node.op)](left, right)
                else:
                    raise ToolError('Only numbers, parentheses and + - * / ** are allowed.')
                if type(value) not in (int, float) or not math.isfinite(value) or abs(value) > 1e12:
                    raise ToolError('Result is outside the finite +/-1e12 limit.')
                return value
            return visit(tree)
        except (SyntaxError, ZeroDivisionError, OverflowError, RecursionError) as exc:
            raise ToolError('Arithmetic failed: check syntax, division and magnitude.') from exc
