import { createIcon } from "../create-icon"

/** Chave */
export const ChaveIcon = createIcon("ChaveIcon", () => (
  <>
    <circle cx="7.5" cy="12" r="4" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M11.5 12H21" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M16.5 12v3" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M19.5 12v2.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="7.5" cy="12" r="1.1" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default ChaveIcon
