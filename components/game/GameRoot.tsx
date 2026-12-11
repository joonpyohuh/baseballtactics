"use client";
import { useEffect } from "react";
import { useGame } from "@/store/gameStore";
import { MainMenu } from "./MainMenu";
import { PrepScreen } from "./PrepScreen";
import { BattleScreen } from "./BattleScreen";
import { ResultScreen } from "./ResultScreen";
import { EndScreen } from "./EndScreen";
import { FxLayer } from "./FxLayer";
import { DesktopAside } from "./DesktopAside";
import { PlayerDetailSheet } from "./sheets/PlayerDetailSheet";
import { ChemSheet, OddsSheet, OpponentSheet, OrderSheet } from "./sheets/InfoSheets";
import { ConfirmNewSheet, SettingsSheet, TutorialSheet } from "./sheets/MetaSheets";
import { AccountSheet } from "./sheets/AccountSheet";

function Sheets() {
  const sheet = useGame((s) => s.sheet);
  const game = useGame((s) => s.game);
  if (!sheet) return null;
  switch (sheet.kind) {
    case "detail": return game ? <PlayerDetailSheet instanceId={sheet.instanceId} playerId={sheet.playerId} shopSlot={sheet.shopSlot} /> : null;
    case "chem": return game ? <ChemSheet /> : null;
    case "order": return game ? <OrderSheet /> : null;
    case "opponent": return game ? <OpponentSheet /> : null;
    case "odds": return game ? <OddsSheet /> : null;
    case "settings": return <SettingsSheet />;
    case "tutorial": return <TutorialSheet />;
    case "confirmNew": return <ConfirmNewSheet />;
    case "account": return <AccountSheet mode={sheet.mode} />;
  }
}

export default function GameRoot() {
  const hydrated = useGame((s) => s.hydrated);
  const hydrate = useGame((s) => s.hydrate);
  const screen = useGame((s) => s.screen);
  const phase = useGame((s) => s.game?.phase);
  const reduce = useGame((s) => s.settings.reducedMotion);
  const initAccount = useGame((s) => s.initAccount);
  useEffect(() => { hydrate(); void initAccount(); }, [hydrate, initAccount]);

  let body: React.ReactNode = null;
  if (!hydrated) body = <div className="flex-1" />;
  else if (screen === "MENU" || !phase) body = <MainMenu />;
  else if (phase === "PREPARATION") body = <PrepScreen />;
  else if (phase === "BATTLE") body = <BattleScreen />;
  else if (phase === "ROUND_RESULT") body = <ResultScreen />;
  else body = <EndScreen />;

  const prep = hydrated && screen === "GAME" && phase === "PREPARATION";
  return (
    <div className={`flex justify-center gap-5 ${reduce ? "reduce-motion" : ""}`}>
      {prep && <DesktopAside side="left" />}
      <div className="app-shell no-select">
        {body}
        <FxLayer />
        <Sheets />
      </div>
      {prep && <DesktopAside side="right" />}
    </div>
  );
}
