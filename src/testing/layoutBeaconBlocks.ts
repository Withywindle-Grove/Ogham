// An invented class ability written in blocks, for the level-up preview's Read (#2021; `&levelUp=previewblocks`).
export const BEACON_BLOCKS = {
  blocks: [
    { p: 'Your lantern’s light reaches twice as far for a turn. Feed it with [[item:beacon-oil|beacon oil]], never with [[item:whale-fat|whale fat]].' },
    { h: 'Raising the beacon' },
    { list: ['Hood the lantern and count to ten.', 'Turn its face to the far shore.', 'Lift the hood at once.'] },
    { h: 'Who sees it' },
    { lead: 'By night', text: 'Everybody who looks your way from the open fen.' },
    { lead: 'In fog', text: 'Only those who carry a lantern of their own.' },
    {
      table: {
        title: 'How far it reaches',
        columns: ['Level', 'Over water', 'What a watcher on the far shore can tell from it'],
        rows: Array.from({ length: 20 }, (_, n) => [String(n + 1), `${(n + 1) * 50} feet`, n % 2 ? 'That a warden calls, and whether the call is for help or for company' : 'A light']),
      },
    },
    { tableRef: 'who-answers' },
  ],
};
