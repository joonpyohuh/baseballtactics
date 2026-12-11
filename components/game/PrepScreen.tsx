"use client";
import { GameHeader } from "./GameHeader";
import { ChemStrip } from "./ChemStrip";
import { LineupField } from "./LineupField";
import { BenchRow } from "./BenchRow";
import { ShopPanel } from "./ShopPanel";
import { ActionBar } from "./ActionBar";

export function PrepScreen() {
  return (
    <>
      <GameHeader />
      <main className="scroll-y relative min-h-0 flex-1 pb-2">
        <ChemStrip />
        <LineupField />
        <BenchRow />
        <ShopPanel />
      </main>
      <ActionBar />
    </>
  );
}
