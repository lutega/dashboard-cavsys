const marks = {
  chat:'<path d="M21 14a4 4 0 0 1-4 4H9l-6 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="M8 9h8M8 13h5"/>',
  chart:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 16v-3m4 3V8m4 8v-5"/>',
  history:'<path d="M3 11a9 9 0 1 1 2.4 7M3 5v6h6m3-4v5l3 2"/>',
  gear:'<path d="M10 3q2-2 4 0l.6 1.6 2.1 1.2 1.8-.3q2.3 1.1 2.3 3.9l-1.4 1.3v2.6l1.4 1.3q0 2.8-2.3 3.9l-1.8-.3-2.1 1.2L14 21q-2 2-4 0l-.6-1.6-2.1-1.2-1.8.3q-2.3-1.1-2.3-3.9l1.4-1.3v-2.6L3.2 9.4q0-2.8 2.3-3.9l1.8.3 2.1-1.2Z"/><circle cx="12" cy="12" r="3.5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  spark:'<path fill="currentColor" stroke="none" d="M9.8 3.2c.25-.8 1.2-.8 1.45 0l1.3 4.3c.43 1.5 1.55 2.65 3 3.12l4 1.23c.8.26.8 1.18 0 1.46l-4 1.25a4.58 4.58 0 0 0-3 3.08l-1.3 4.17c-.25.85-1.2.85-1.45 0l-1.34-4.17a4.56 4.56 0 0 0-3-3.08l-4.04-1.25c-.75-.28-.75-1.2 0-1.46l4.04-1.23c1.43-.47 2.55-1.62 3-3.12zM18.8.7q.36-1.15.75 0l.53 1.95q.27 1.08 1.4 1.42l1.86.56q1.08.36 0 .73l-1.86.56q-1.13.33-1.4 1.41l-.53 1.95q-.39 1.13-.75 0l-.57-1.95q-.33-1.08-1.42-1.41L15 5.36q-1.12-.37 0-.73l1.81-.56q1.09-.34 1.42-1.42z"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  checks:'<path d="m1 12 4 4L14 7m-5 7 3 3L23 6"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  db:'<ellipse cx="12" cy="5.5" rx="8" ry="3.5"/><path d="M4 5.5v13c0 4.5 16 4.5 16 0v-13M4 12c0 4.5 16 4.5 16 0"/>',
  pulse:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  temp:'<path d="M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0M12 9v8"/><circle cx="12" cy="17" r="1.3"/><path d="M18 6h2m-2 4h1"/>',
  drop:'<path d="M12 2C9 6 4.5 10 4.5 14.5a7.5 7.5 0 0 0 15 0C19.5 10 15 6 12 2ZM8.3 14.2q0 3 3 4"/>',
  flow:'<path d="M2 6q2.5 3 5 0t5 0t5 0t5 0M2 12q2.5 3 5 0t5 0t5 0t5 0M2 18q2.5 3 5 0t5 0t5 0t5 0"/>',
  gauge:'<path d="M4 19a10 10 0 1 1 16 0zM12 15l5-6M5 13h1M8 8l-.7-.8M12 6V5M18 13h1"/><circle cx="12" cy="15" r="1.4"/>',
  humidity:'<path d="M12 2C9 6 4.5 10 4.5 14.5a7.5 7.5 0 0 0 15 0C19.5 10 15 6 12 2ZM9.5 17l5-6M10 11.4h.1M14 16.6h.1"/>',
  plant:'<path d="M12 21v-6C12 6 22 4 22 4c0 7-2 10-10 10M12 17C6 17 2 14 2 7c5 0 10 4 10 10M6 21h12"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5q0-2-3-2H6Q3 3 3 6v6q0 3 2 3"/>',
  upvote:'<path d="M6 10c3-1 5-5 5-8q4 0 3 7h5q3 0 2 4l-1.3 5q-.5 2.5-3 2.5H6ZM6 10H3v10.5h3"/>',
  send:'<path d="M21 3 14 21l-4-7-7-4zM10 14 21 3"/>',
  link:'<path d="M10 13a5 5 0 0 0 7 .2l3-3A5 5 0 0 0 13 3l-2 2m2.8 6a5 5 0 0 0-7-.2l-3 3A5 5 0 0 0 11 21l2-2"/>',
  flask:'<path d="M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  trend:'<path d="M3 19h18M3 19V4M6 14l4-5 4 3 6-7"/>',
  message:'<path d="M21 14a4 4 0 0 1-4 4H9l-6 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1"/>',
  edit:'<path d="m4 15 12-12q3-3 5 2L9 18l-6 2zM13 6l5 5"/>'
}
function icon(name, size = 20) {
  const mark = name === 'downvote' ? '<g transform="rotate(180 12 12)">'+marks.upvote+'</g>' : marks[name]
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+mark+'</svg>'
}
