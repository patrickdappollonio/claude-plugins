export function linkTarget(params) {
  if (['page', 'element', 'x', 'y'].some(key => params.getAll(key).length > 1)) return;
  const element = params.get('element');
  if (element !== null) {
    if (element && element.length <= 512 && !/[\s\x00-\x1f]/.test(element) && !params.has('x') && !params.has('y')) {
      return { element };
    }
    return;
  }
  const x = params.get('x');
  const y = params.get('y');
  const fraction = /^(?:0|1|0?\.\d+|1\.0+)$/;
  if (fraction.test(x) && fraction.test(y)) return { x: Number(x), y: Number(y) };
}
