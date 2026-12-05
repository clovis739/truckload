import ts from 'typescript';

// Decode literal data, never execute a supplier's JavaScript bundle.
export function literalProductCatalog(raw) {
  const tree = ts.createSourceFile('supplier.js', raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const declarations = new Map();
  function collect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) declarations.set(node.name.text, node.initializer);
    ts.forEachChild(node, collect);
  }
  collect(tree);
  function value(node, seen = new Set()) {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) return !value(node.operand, seen);
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) return -value(node.operand, seen);
    if (ts.isIdentifier(node)) {
      if (seen.has(node.text) || !declarations.has(node.text)) throw Error('Non-static reference');
      return value(declarations.get(node.text), new Set([...seen, node.text]));
    }
    if (ts.isPropertyAccessExpression(node)) return value(node.expression, seen)[node.name.text];
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(e => ts.isSpreadElement(e) ? value(e.expression, seen) : [value(e, seen)]);
    if (ts.isObjectLiteralExpression(node)) {
      const result = {};
      for (const p of node.properties) {
        if (ts.isSpreadAssignment(p)) { Object.assign(result, value(p.expression, seen)); continue; }
        if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name))) throw Error('Non-static property');
        if (['__proto__', 'constructor', 'prototype'].includes(p.name.text)) throw Error('Unsafe key');
        result[p.name.text] = value(p.initializer, seen);
      }
      return result;
    }
    throw Error('Non-static expression');
  }
  for (const expression of declarations.values()) {
    if (!ts.isArrayLiteralExpression(expression)) continue;
    try {
      const rows = value(expression);
      if (rows.some(row => row?.type === 'Truckload' && row?.specifications && row?.images)) return rows;
    } catch { /* Only a static product array is eligible. */ }
  }
  throw Error('No literal product catalog found');
}
