const PATHS = {
  home: 'M4 5h16v11H9l-4 4v-4H4z', posts: 'M4 4h7v16H4zM14 4h6v7h-6zM14 14h6v6h-6z', analytics: 'M5 20v-8M12 20V5M19 20v-5', account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c1-4 4-5 7-5s6 1 7 5',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c.500-4 3-6 6-6s5.500 2 6 6M16 4.500a3.500 3.500 0 0 1 0 6M18 14.500c1.800.800 2.800 2.800 3 5.500',
  plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  mail: 'M5.500 5h13A2.500 2.500 0 0 1 21 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16.500v-9A2.500 2.500 0 0 1 5.500 5zM4 8l8 6 8-6', follow: 'M11 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-5 7-5M18 14v6M15 17h6',
  clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l3 2', play: 'M8 5l11 7-11 7z', reply: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6', share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', copy: 'M9 9h11v11H9zM5 15V4h11', pencil: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  choose: 'M4 6h16M4 12h16M4 18h16', bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1 2H5zM10 20h4', instagram: 'M8.500 4h7A4.500 4.500 0 0 1 20 8.500v7a4.500 4.500 0 0 1-4.500 4.500h-7A4.500 4.500 0 0 1 4 15.500v-7A4.500 4.500 0 0 1 8.500 4zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', facebook: 'M14 21v-8h3l.500-3.500H14V7.500c0-1 .500-2 2-2h1.700V2.600S16.200 2.300 14.800 2.300c-2.900 0-4.800 1.800-4.800 4.900v2.300H7V13h3v8z', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
}
export type IconName = keyof typeof PATHS

export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
