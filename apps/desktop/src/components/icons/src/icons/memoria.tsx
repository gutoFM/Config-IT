import { createIcon } from "../create-icon"

/** Memória */
export const MemoriaIcon = createIcon("MemoriaIcon", () => (
  <>
    <rect x="5" y="3" width="14" height="18" rx="2.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M8.5 3v18" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M12.5 3v6.5l1.75-1.5 1.75 1.5V3" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default MemoriaIcon
