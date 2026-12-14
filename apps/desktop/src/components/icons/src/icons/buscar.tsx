import { createIcon } from "../create-icon"

/** Buscar */
export const BuscarIcon = createIcon("BuscarIcon", () => (
  <>
    <circle cx="10.5" cy="10.5" r="6.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M15.5 15.5L20 20" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default BuscarIcon
