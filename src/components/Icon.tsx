const paths = {
  album: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 12a6 6 0 0 1 6-6',
  down: 'm6 9 6 6 6-6',
  eye: 'M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hidden: 'M3 3l18 18M9 5.7Q16 3 22 12l-3 4M5 8l-3 4q6 9 14 6M10 10a3 3 0 0 0 4 4',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  music: 'M9 18V6l12-3v12M9 18a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  play: 'm8 5 11 7-11 7Z',
  pause: 'M7 5h2v14H7zM15 5h2v14h-2z',
  previous: 'M5 5v14m14-14L8 12l11 7Z',
  next: 'M19 5v14M5 5l11 7-11 7Z',
  heart: 'M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7Z',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  queue: 'M4 6h16M4 12h16M4 18h10',
  volume: 'M11 4 5 9H2v6h3l6 5ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  sequence: 'M4 6h16m-4-4 4 4-4 4M4 13h10M4 20h10',
  shuffle: 'M3 5h3c5 0 7 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 3-2 4-4m4-6c1-2 2-4 4-4h3m-4-4 4 4-4 4',
  repeat: 'M4 8h14l-4-4m4 12H4l4 4M3 8v5m18-2v5M12 9v6',
  close: 'm6 6 12 12M6 18 18 6',
} as const;

export function Icon({ name, filled = false }: { name: keyof typeof paths; filled?: boolean }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill={filled || name === 'pause' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
