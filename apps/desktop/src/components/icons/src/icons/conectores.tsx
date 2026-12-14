import { createIcon } from "../create-icon"

/** Conectores */
export const ConectoresIcon = createIcon("ConectoresIcon", () => (
  <>
    <circle cx="12" cy="12" r="9" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="9.5" cy="10.8" r="1.15" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="14.5" cy="10.8" r="1.15" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="12" cy="14.6" r="1.15" stroke="none" style={{ fill: "var(--tm-line, currentColor)", fillOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default ConectoresIcon
