"use client";
import { useGame } from "@/store/gameStore";
import { GameShell } from "./layout/GameShell";
import { RoundBar } from "./layout/RoundBar";
import { ChemRail } from "./layout/ChemRail";
import { LineupField } from "./LineupField";
import { BenchRow } from "./BenchRow";
import { ShopPanel } from "./ShopPanel";
import { DragLayer } from "./drag";

export function PrepScreen() {
  const game = useGame((s) => s.game)!;
  return (
    <>
      <GameShell
        top={<RoundBar />}
        rail={<ChemRail units={game.units} field={game.field} />}
        board={<LineupField />}
        bottom={<><BenchRow /><ShopPanel /></>}
      />
      <DragLayer />
    </>
  );
}
