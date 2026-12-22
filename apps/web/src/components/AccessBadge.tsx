export default function AccessBadge({level}: {level: string}) {
  const key = level === "PUBLIC" || level === "DEPARTMENT" ? level : "RESTRICTED";
  const label = {PUBLIC:"Toàn công ty", DEPARTMENT:"Phòng ban", RESTRICTED:"Hạn chế"}[key];
  return <span className="hub-access" data-access={key}>
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {key === "PUBLIC" ? <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></> :
        key === "DEPARTMENT" ? <path d="M3 21h18M6 21V3h12v18M9 7h2m2 0h2m-6 4h2m2 0h2m-5 10v-5h4v5"/> :
        <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>}
    </svg>{label}
  </span>;
}
