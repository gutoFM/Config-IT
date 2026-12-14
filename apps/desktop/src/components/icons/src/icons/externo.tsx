import { createIcon } from "../create-icon"

/** Abrir fora */
export const ExternoIcon = createIcon("ExternoIcon", () => (
  <>
    <path d="M14 4h6v6" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M20 4l-8.5 8.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <path d="M18 14v3.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 4 17.5v-9A2.5 2.5 0 0 1 6.5 6H10" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default ExternoIcon
