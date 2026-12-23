/** Cases en escalier de a (exclue) à b (comprise) : chacune touche la précédente par un côté. */
export function escalier(a: { x: number; y: number }, b: { x: number; y: number }): [number, number][] {
  const l: [number, number][] = [];
  let { x, y } = a;
  while (x !== b.x || y !== b.y) {
    const dx = b.x - x, dy = b.y - y;
    if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx);
    else y += Math.sign(dy);
    l.push([x, y]);
  }
  return l;
}
