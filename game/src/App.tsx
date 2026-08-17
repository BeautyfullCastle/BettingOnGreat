import { useGameStore } from "./game/store";
import { SetupScreen } from "./screens/SetupScreen";
import { BattleScreen } from "./screens/BattleScreen";
import { RewardScreen } from "./screens/RewardScreen";
import { EndScreen } from "./screens/EndScreen";
import { CheatPanel } from "./components/CheatPanel";

function App() {
  const phase = useGameStore((s) => s.phase);

  return (
    <div className="min-h-screen w-full bg-(--color-bg-base)">
      {phase === "setup" && <SetupScreen />}
      {phase === "battle" && <BattleScreen />}
      {phase === "reward" && <RewardScreen />}
      {phase === "run_won" && <EndScreen won />}
      {phase === "run_lost" && <EndScreen won={false} />}
      <CheatPanel />
    </div>
  );
}

export default App;
