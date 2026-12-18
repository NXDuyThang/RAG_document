const icons = {
  building: <path d="M3 21h18M5 21V4h10v17m0-12h4v12M9 8h2m-2 4h2m-2 4h2" />,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/></>,
  userPlus: <><circle cx="9" cy="7" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m4-14v6m-3-3h6"/></>,
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></>,
  shield: <path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-3-10 2 2 4-4" />,
  check: <path d="m5 12 4 4L19 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0m-4 7v3"/></>,
  unlock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2M12 14v3"/></>,
  sort: <path d="M8 20V4L4 8m4-4 4 4m4-4v16m-4-4 4 4 4-4" />,
  previous: <path d="m14 6-6 6 6 6" />,
  next: <path d="m10 6 6 6-6 6" />,
  follow: <path d="M15 4a6 6 0 0 0-9 5c0 5-2 6-2 8h16c0-2-2-3-2-6M10 20a2.5 2.5 0 0 0 4 0M19 3v6m-3-3h6" />,
  following: <path d="M13 3a6 6 0 0 0-7 6c0 5-2 6-2 8h16c0-2-2-3-2-6M10 20a2.5 2.5 0 0 0 4 0M15 6l2 2 5-5" />,
  edit: <><path d="m15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z"/></>,
  versions: <path d="M3 4v6h6M3.5 10a9 9 0 1 1 2 8M12 7v5l3 2" />,
  link: <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2" />,
  compare: <path d="M3 7h17l-4-4m5 14H4l4 4"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/></>,
  summary: <path d="M4 6h16M4 12h12M4 18h8"/>,
  restore: <path d="M4 4h16M9 4V2h6v2M5 7l1 14h12l1-14M12 17V9m-3 3 3-3 3 3"/>
};
export function ControlIcon({ name }: {name: keyof typeof icons}) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}
