import { createIcon } from "../create-icon"

/** Informação */
export const InfoIcon = createIcon("InfoIcon", () => (
  <>
    <circle cx="12" cy="12" r="9" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M12 11v5.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="12" cy="7.9" r="1.1" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default InfoIcon
