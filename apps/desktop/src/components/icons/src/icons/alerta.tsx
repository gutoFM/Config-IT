import { createIcon } from "../create-icon"

/** Alerta */
export const AlertaIcon = createIcon("AlertaIcon", () => (
  <>
    <path d="M10.3 4.6L3.5 17a2 2 0 0 0 1.7 3h13.6a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M12 10v3.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="12" cy="16.6" r="1.1" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default AlertaIcon
