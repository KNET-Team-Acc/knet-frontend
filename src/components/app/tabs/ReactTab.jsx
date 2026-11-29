import { useEngineView } from "@/state/engineStore";
import ProfileTab from "./ProfileTab";
import QuestsTab from "./QuestsTab";
import RewardsTab from "./RewardsTab";
import ConciergeTab from "./ConciergeTab";
import AgendaTab from "./AgendaTab";
import DossierTab from "./DossierTab";
import RedTab from "./RedTab";
import MisEventosTab from "./MisEventosTab";

/**
 * Pestañas del panel que ya son componentes React (knet-frontend#22). El motor pinta las demás en #engineTab;
 * para estas deja #engineTab vacío y publica su vista en el store. `seq` cambia al entrar en la pestaña:
 * vuelve a montar el contenido con la animación de entrada (reveal-in), igual que hacía el motor.
 */
const TABS = { perfil: ProfileTab, quests: QuestsTab, recompensas: RewardsTab, concierge: ConciergeTab, agenda: AgendaTab, resumen: DossierTab, red: RedTab, miseventos: MisEventosTab };

export default function ReactTab() {
  const view = useEngineView();
  const Tab = view.tab && TABS[view.tab];
  if (!Tab) return null;
  return (
    <div key={view.seq} className={`react-tab ${view.animate ? "reveal-in" : ""}`} data-react-tab={view.tab}>
      <Tab view={view} />
    </div>
  );
}
