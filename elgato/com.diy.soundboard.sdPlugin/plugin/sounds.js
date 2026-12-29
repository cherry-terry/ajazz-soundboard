// Soundboard additions to the Audio Profiles renderer: sound icons and the "playing" key.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const R = node ? require('./render') : root.APMRender;
  const rr = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  const dot = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
  const F = (d) => ['F', d], B = (d) => ['B', d];
  Object.assign(R.ICONS, {
    applause: { name: 'Applause', parts: [F(rr(20, 12, 7, 30, 3.5)), F(rr(28.5, 6, 7, 34, 3.5)), F(rr(37, 9, 7, 32, 3.5)), F(rr(45.5, 17, 7, 26, 3.5)), F('M20 32H52.5V42C52.5 52 46 59 37 59C30 59 26 56 22 50L10 36C8 33 12 29 15.5 32L20 36Z'), F('M4 16L12 19L11 22L3 19Z'), F('M10 5L16 11L14 13L8 7Z')] },
    horn: { name: 'Horn', parts: [F('M8 25H20L44 11V51L20 37H8C6 37 5 36 5 34V28C5 26 6 25 8 25Z'), F('M13 40H23L26 55H17Z'), F('M49 23C53 27 53 35 49 39L52 42C58 36 58 26 52 20Z')] },
    note: { name: 'Music', parts: [F('M22 12L54 6V18L28 23V48H22Z'), F('M48 14H54V42H48Z'), F(dot(19, 49, 9)), F(dot(45, 43, 9))] },
    drum: { name: 'Drum', parts: [F('M8 28C8 20 56 20 56 28V48C56 58 8 58 8 48Z'), B('M12 28C12 24 52 24 52 28C52 33 12 33 12 28Z'), F('M12 6L15 4L36 27L33 29Z'), F('M52 6L49 4L30 27L33 29Z')] },
    sad: { name: 'Sad', parts: [F(dot(32, 32, 26)), B(dot(23, 26, 4)), B(dot(41, 26, 4)), B('M19 47C23 36 41 36 45 47L41 48C37 41 27 41 23 48Z')] },
    moon: { name: 'Night', parts: [F('M38 6C22 8 11 20 11 34C11 48 22 58 36 58C45 58 52 54 56 47C38 50 26 28 38 6Z')] },
    laugh: { name: 'Laugh', parts: [F(dot(32, 32, 26)), B('M15 25L25 21L26 24L20 26.5L26 29L25 32Z'), B('M49 25L39 21L38 24L44 26.5L38 29L39 32Z'), B('M17 36H47C47 46 40 52 32 52C24 52 17 46 17 36Z')] },
    heart: { name: 'Heart', parts: [F('M32 56C14 43 6 34 6 23C6 14 12 8 20 8C25 8 29 10 32 15C35 10 39 8 44 8C52 8 58 14 58 23C58 34 50 43 32 56Z')] },
    star: { name: 'Star', parts: [F('M32 5L40.2 22.7L59.6 25L45.3 38.3L49 57.5L32 48L15 57.5L18.7 38.3L4.4 25L23.8 22.7Z')] },
    fire: { name: 'Fire', parts: [F('M34 4C36 16 52 22 52 40C52 52 43 60 32 60C21 60 12 52 12 40C12 31 17 26 20 19C23 22 25 25 25 29C31 23 34 14 34 4Z'), B('M33 34C34 40 41 42 41 49C41 54 37 57 32 57C27 57 23 54 23 49C23 43 31 41 33 34Z')] },
    skull: { name: 'Skull', parts: [F('M32 5C16 5 7 15 7 28C7 36 11 42 17 45V56C17 58 18 59 20 59H44C46 59 47 58 47 56V45C53 42 57 36 57 28C57 15 48 5 32 5Z'), B(dot(21, 29, 6.5)), B(dot(43, 29, 6.5)), B('M32 36L37 45H27Z'), B('M25 51H28V59H25Z'), B('M36 51H39V59H36Z')] },
    ghost: { name: 'Ghost', parts: [F('M32 5C19 5 11 15 11 28V59L19 52L26 59L32 52L38 59L45 52L53 59V28C53 15 45 5 32 5Z'), B(dot(24, 27, 4.5)), B(dot(40, 27, 4.5))] },
    bell: { name: 'Bell', parts: [F('M32 5C34 5 36 7 36 9.5C44 11 49 18 49 27C49 40 56 42 56 48H8C8 42 15 40 15 27C15 18 20 11 28 9.5C28 7 30 5 32 5Z'), F('M24 51H40C40 56 36 59 32 59C28 59 24 56 24 51Z')] },
    bolt: { name: 'Bolt', parts: [F('M37 4L11 36H28L24 60L53 25H35Z')] },
    bomb: { name: 'Bomb', parts: [F(dot(27, 39, 20)), F('M35 17L41 11L51 21L45 27Z'), F('M45 14C47 7 53 6 58 9L56 12C52 10 49 11 48 16Z')] },
    crown: { name: 'Crown', parts: [F('M7 17L20 30L32 10L44 30L57 17L52 46H12Z'), F(rr(12, 49, 40, 7, 2))] },
    trophy: { name: 'Trophy', parts: [F('M17 7H47V24C47 34 40 40 32 40C24 40 17 34 17 24Z'), F('M17 11V16H11C11 23 14 26 18 27L19 32C10 31 6 24 6 11Z'), F('M47 11V16H53C53 23 50 26 46 27L45 32C54 31 58 24 58 11Z'), F(rr(29, 38, 6, 12, 1)), F(rr(19, 49, 26, 8, 2))] },
    target: { name: 'Target', parts: [F(dot(32, 32, 24)), B(dot(32, 32, 18)), F(dot(32, 32, 5)), F(rr(29.5, 3, 5, 17, 2)), F(rr(29.5, 44, 5, 17, 2)), F(rr(3, 29.5, 17, 5, 2)), F(rr(44, 29.5, 17, 5, 2))] },
    blank: { name: 'Blank', parts: [] },
    stop: { name: 'Stop', parts: [F(rr(12, 12, 40, 40, 7))] }
  });
  // The pack offered in the settings, in this order.
  const PACK = ['applause', 'horn', 'note', 'drum', 'sad', 'laugh', 'moon', 'heart', 'star', 'fire', 'skull', 'ghost', 'bell', 'bolt', 'bomb', 'crown', 'trophy', 'target'];
  const safe = (u) => String(u).replace(/[^A-Za-z0-9+/=:;,.-]/g, '');
  // A sound's icon is one of: a pack id, "track:3" (a big number), or a data:image address (the user's own picture).
  function withIcon(draw) {
    return (o) => {
      const own = /^data:image\//.test(o.icon), track = /^track:(\d+)$/.exec(o.icon);
      if (!own && !track) return draw(o);
      const body = own
        ? `<image x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid slice" href="${safe(o.icon)}" xlink:href="${safe(o.icon)}"/>`
        : `<text x="32" y="53" font-family="Inter, 'Segoe UI', Arial, sans-serif" font-size="60" font-weight="700" fill="#ffffff" text-anchor="middle">${track[1]}</text>`;
      return draw({ ...o, icon: 'blank' }).replace(/(<g transform="translate[^>]*>)<\/g>/, (m, g) => g + body + '</g>');
    };
  }
  // Playing key: the metric layout with the seconds left in place of the percent; the bar shows progress.
  function playing(o) {
    const v = Math.round(100 * Math.min(1, o.at / o.len));
    return R.metric({ icon: o.icon, value: v, caption: o.preview ? 'ONLY ME' : o.label, color: o.color, glow: true })
      .replace(`>${v}%<`, `>${Math.max(0, o.len - o.at).toFixed(1)} s<`);
  }
  const api = Object.assign({}, R, { PACK, key: withIcon(R.key), playing: withIcon(playing), internals: Object.assign({ withIcon }, R.internals) });
  if (node) module.exports = api; else root.SBRender = api;
})(typeof window !== 'undefined' ? window : this);
