import { createIcon } from "../create-icon"

/** Adicionar */
export const AdicionarIcon = createIcon("AdicionarIcon", () => (
  <>
    <path d="M12 5v14" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M5 12h14" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default AdicionarIcon
