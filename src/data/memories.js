const palettes = [
  ['#d7a66f', '#70432d', '#182229'],
  ['#b7c6c9', '#50666d', '#111718'],
  ['#d5c7a5', '#8f6f52', '#29201a'],
  ['#c8a38b', '#663f3d', '#16161a'],
  ['#b9c9a7', '#4c6347', '#172018'],
  ['#d8b17b', '#79522f', '#20222b'],
  ['#b9a6c2', '#574961', '#17151b'],
  ['#d3c5b9', '#6c5d55', '#1b2024'],
  ['#d6a09b', '#714143', '#1f1719'],
  ['#a9c5d1', '#3f6575', '#131b22'],
  ['#d0bd93', '#735d34', '#1c1b17'],
  ['#c6c0ae', '#686153', '#1a1b1c'],
];

function seeded(seed) {
  let value = seed * 9301 + 49297;
  return () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
}

export function createMemoryImage(index = 0, title = '') {
  const random = seeded(index + 11);
  const [light, mid, dark] = palettes[index % palettes.length];
  const horizon = 205 + Math.round(random() * 70);
  const sunX = 85 + Math.round(random() * 320);
  const sunY = 75 + Math.round(random() * 95);
  const figures = Array.from({ length: 2 + (index % 3) }, (_, figureIndex) => {
    const x = 125 + figureIndex * 84 + Math.round(random() * 34);
    const height = 68 + Math.round(random() * 55);
    return `<circle cx="${x}" cy="${horizon - height - 13}" r="11" fill="${dark}" opacity=".9"/>
      <path d="M${x - 13} ${horizon - height} Q${x} ${horizon - height - 12} ${x + 13} ${horizon - height} L${x + 20} ${horizon} L${x - 20} ${horizon}Z" fill="${dark}" opacity=".92"/>`;
  }).join('');
  const speckles = Array.from({ length: 75 }, () => {
    const x = Math.round(random() * 512);
    const y = Math.round(random() * 512);
    const radius = (random() * 1.5 + 0.3).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#fff" opacity="${(random() * .22).toFixed(2)}"/>`;
  }).join('');
  const escapedTitle = title.replace(/[<>&]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${dark}"/><stop offset=".48" stop-color="${mid}"/><stop offset="1" stop-color="${light}"/></linearGradient>
      <radialGradient id="sun"><stop stop-color="#fff" stop-opacity=".94"/><stop offset=".18" stop-color="${light}" stop-opacity=".8"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
      <filter id="soft"><feGaussianBlur stdDeviation="8"/></filter>
      <filter id="grain"><feTurbulence baseFrequency=".72" numOctaves="3"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .09 0"/></filter>
    </defs>
    <rect width="512" height="512" fill="url(#sky)"/>
    <circle cx="${sunX}" cy="${sunY}" r="98" fill="url(#sun)" filter="url(#soft)"/>
    <path d="M0 ${horizon + 40} Q120 ${horizon - 35} 256 ${horizon + 20} T512 ${horizon - 12} V512 H0Z" fill="${dark}" opacity=".7"/>
    <path d="M0 ${horizon + 15} Q160 ${horizon - 15} 280 ${horizon + 20} T512 ${horizon - 2}" fill="none" stroke="${light}" stroke-opacity=".28" stroke-width="2"/>
    ${figures}
    ${speckles}
    <rect width="512" height="512" filter="url(#grain)" opacity=".65"/>
    <rect x="22" y="22" width="468" height="468" fill="none" stroke="#fff" stroke-opacity=".17"/>
    <text x="34" y="474" fill="#fff" fill-opacity=".6" font-family="Georgia,serif" font-size="14" font-style="italic">${escapedTitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const entries = [
  ['夏天最后一班慢车', '外婆把切好的桃子装进铁皮饭盒。窗外的树向后退，我们都以为这样的夏天永远不会结束。', '林遥', ['夏天', '家人', '旅行'], '1998 · 杭州'],
  ['海风吹过白色窗帘', '那间小屋离海很近。清晨醒来，盐的味道和你的笑声一起留在房间里。', 'Sophie', ['海边', '清晨', '爱'], '2007 · Nice'],
  ['父亲教我骑车', '他松开手以后仍跟在身后跑了很久。我直到拐过街角，才发现自己已经会了。', '陈默', ['父亲', '童年', '勇气'], '1992 · 成都'],
  ['雨停后的操场', '毕业照拍完突然下雨。我们没有躲，跑过整座操场，校服和未来都湿透了。', '阿真', ['朋友', '学校', '雨'], '2011 · 武汉'],
  ['厨房里的桂花香', '母亲从不看菜谱。她只说闻到桂花的时候，就该把糖罐从柜子最上层拿下来。', '何川', ['母亲', '食物', '秋天'], '2001 · 苏州'],
  ['向北的公路', '车里只有一张旧唱片。我们把同一首歌听了十七遍，直到远处的山变成蓝色。', 'Milo', ['公路', '音乐', '朋友'], '2016 · Iceland'],
  ['她第一次叫我的名字', '人群很吵，我却听得很清楚。她站在灯下，像终于被世界记住的一个句子。', '周岚', ['相遇', '夜晚', '爱'], '2014 · 上海'],
  ['爷爷的收音机', '每个星期天下午，他都会调到同一个频率。电流声里夹着戏曲，也夹着他漫长的一生。', '小满', ['爷爷', '声音', '家'], '1987 · 西安'],
  ['十一月的生日', '蛋糕有一点塌，蜡烛却点得很亮。停电的十分钟里，我们轮流讲起第一次见面的样子。', 'Rin', ['生日', '朋友', '灯光'], '2019 · Tokyo'],
  ['凌晨四点的雪', '整座城市还没有醒。我们在桥上留下两行脚印，又看着它们被新雪慢慢盖住。', 'Noah', ['冬天', '城市', '告别'], '2013 · Berlin'],
  ['旧相册的背面', '照片背后写着一个我没去过的地址。母亲说，那是她二十岁时最想回去的地方。', '许言', ['照片', '母亲', '过去'], '1979 · 青岛'],
  ['阳台上的第一盆花', '它开花那天，我们刚搬进新家。屋里什么都没有，阳台却已经像一个春天。', '白露', ['家', '春天', '日常'], '2020 · 广州'],
];

export const memories = entries.map(([title, text, author, tags, date], index) => ({
  id: `memory-${index + 1}`,
  title,
  text,
  author,
  tags,
  date,
  image: createMemoryImage(index, title),
}));

export const allTags = [...new Set(memories.flatMap((memory) => memory.tags))];
