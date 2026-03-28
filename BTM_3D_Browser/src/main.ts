import "./style.css";

import { BrokenTimeMachineGame } from "./game/BrokenTimeMachineGame";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const overlayRoot = document.querySelector<HTMLElement>("#overlay-root");

if (!canvas || !overlayRoot) {
  throw new Error("Broken Time Machine boot failed: missing canvas or overlay root.");
}

const game = new BrokenTimeMachineGame({
  canvas,
  overlayRoot,
  storage: window.localStorage,
});

game.start();
