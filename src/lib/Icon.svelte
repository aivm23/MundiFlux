<script lang="ts" module>
  const paths = {
    share: 'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14-7a3 3 0 1 1-6 0 3 3 0 1 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 10.5l8-4M8 13.5l8 4',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    moon: 'M20.9 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 9.9 10Z',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    swap: 'M3 8h17l-4-4m5 12H4l4 4',
    chart: 'M3 3v17h18M6 14l5-6 4 3 6-8',
    table: 'M3 4h18v16H3zM3 9h18M3 14.5h18M10 9v11',
    mosaic: 'M3 4h18v16H3zM12 4v16M12 12h9M16 12v8',
    down: 'm6 9 6 6 6-6',
    play: 'M7 4v16l13-8Z',
    pause: 'M8 5v14M16 5v14',
    previous: 'm15 6-6 6 6 6',
    next: 'm9 6 6 6-6 6',
    close: 'M5 5l14 14M19 5 5 19',
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
    link: 'M6 18 18 6M7 6h11v11',
    check: 'm4 12 5 5L20 6',
    info: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 11v5m0-9v.2'
  };
</script>

<script lang="ts">
  let { name, size = 18 }: { name: keyof typeof paths; size?: number } = $props();
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
     stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d={paths[name]} />
</svg>
