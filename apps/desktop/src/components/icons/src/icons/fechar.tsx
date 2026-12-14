import { createIcon } from "../create-icon"

/** Fechar */
export const FecharIcon = createIcon("FecharIcon", () => (
  <>
    <path d="M6.5 6.5l11 11" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M17.5 6.5l-11 11" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default FecharIcon
