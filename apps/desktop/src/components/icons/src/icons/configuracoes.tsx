import { createIcon } from "../create-icon"

/** Configurações */
export const ConfiguracoesIcon = createIcon("ConfiguracoesIcon", () => (
  <>
    <rect x="3" y="7" width="18" height="10" rx="5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
    <circle cx="16" cy="12" r="2.5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--tm-line, currentColor)", strokeOpacity: "var(--tm-line-opacity, 1)" }} />
  </>
))

export default ConfiguracoesIcon
