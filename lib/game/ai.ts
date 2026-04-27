import { GameState, Pos, Wall, isPassageBlocked, isWallOverlapping, pathExistsWithWalls, getValidMoves } from './game-logic';

function bfsDistance(pos: Pos, goalRow: number, walls: Wall[]): number {
  const H = new Set<string>();
  const V = new Set<string>();
  for (const w of walls) {
    if (w.orientation === 'H') H.add(`${w.row},${w.col}`);
    else V.add(`${w.row},${w.col}`);
  }
  const idx = { H, V };
  const N = 5;
  const visited = new Set<string>();
  const queue: Array<Pos & { dist: number }> = [{ row: pos.row, col: pos.col, dist: 0 }];
  visited.add(`${pos.row},${pos.col}`);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.row === goalRow) return cur.dist;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as [number,number][]) {
      const nr = cur.row + dr;
      const nc = cur.col + dc;
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      if (isPassageBlocked(cur.row, cur.col, nr, nc, idx)) continue;
      visited.add(key);
      queue.push({ row: nr, col: nc, dist: cur.dist + 1 });
    }
  }
  return Infinity;
}

function findBestWall(state: GameState, currentAiDist: number, currentHumDist: number, threshold: number, selfHarmAllowed: boolean): (Wall & { score: number }) | null {
  const allWalls = ([] as Wall[]).concat(state.humanWalls || [], state.aiWalls || [], state.p2Walls || []);
  let bestWall: (Wall & { score: number }) | null = null;
  let bestScore = threshold - 1;

  for (let r = 0; r <= 3; r++) {
    for (let c = 0; c <= 3; c++) {
      for (const orientation of ['H', 'V'] as const) {
        const wall: Wall = { row: r, col: c, orientation };
        if (isWallOverlapping(wall, allWalls)) continue;
        const newWalls = allWalls.concat([wall]);
        if (!pathExistsWithWalls(state.human, 0, newWalls)) continue;
        if (!pathExistsWithWalls(state.ai, 4, newWalls)) continue;
        if (state.p2 && !pathExistsWithWalls(state.p2, 0, newWalls)) continue;

        const newHumDist = bfsDistance(state.human, 0, newWalls);
        const newAiDist  = bfsDistance(state.ai,   4, newWalls);
        if (!selfHarmAllowed && newAiDist > currentAiDist) continue;

        const score = (newHumDist - currentHumDist) - (newAiDist - currentAiDist);
        if (score > bestScore) { bestScore = score; bestWall = { ...wall, score }; }
      }
    }
  }
  return bestWall;
}

function bestMoveStep(state: GameState): Pos | null {
  const moves = getValidMoves(state);
  if (moves.length === 0) return null;
  const allWalls = ([] as Wall[]).concat(state.humanWalls || [], state.aiWalls || [], state.p2Walls || []);
  let best: Pos | null = null;
  let bestDist = Infinity;
  for (const move of moves) {
    const d = bfsDistance(move, 4, allWalls);
    if (d < bestDist) { bestDist = d; best = move; }
  }
  return best;
}

export type AiMove = { type: 'wall'; wall: Wall } | { type: 'move'; pos: Pos };

function aiTakeTurn_Easy(state: GameState): AiMove | null {
  const allWalls = ([] as Wall[]).concat(state.humanWalls || [], state.aiWalls || [], state.p2Walls || []);
  if (state.aiWallsLeft > 0 && Math.random() < 0.5) {
    const candidates: Wall[] = [];
    for (let r = 0; r <= 3; r++)
      for (let c = 0; c <= 3; c++)
        for (const orientation of ['H', 'V'] as const) {
          const wall: Wall = { row: r, col: c, orientation };
          if (isWallOverlapping(wall, allWalls)) continue;
          const nw = allWalls.concat([wall]);
          if (!pathExistsWithWalls(state.human, 0, nw)) continue;
          if (!pathExistsWithWalls(state.ai, 4, nw)) continue;
          candidates.push(wall);
        }
    if (candidates.length > 0) return { type: 'wall', wall: candidates[Math.floor(Math.random() * candidates.length)] };
  }
  const moves = getValidMoves(state);
  if (moves.length === 0) return null;
  if (Math.random() < 0.70) return { type: 'move', pos: moves[Math.floor(Math.random() * moves.length)] };
  return { type: 'move', pos: bestMoveStep(state) || moves[0] };
}

function aiTakeTurn_Medium(state: GameState): AiMove | null {
  const allWalls = ([] as Wall[]).concat(state.humanWalls || [], state.aiWalls || [], state.p2Walls || []);
  const currentHumDist = bfsDistance(state.human, 0, allWalls);
  const currentAiDist  = bfsDistance(state.ai,   4, allWalls);

  if (currentHumDist === 1 && state.aiWallsLeft > 0) {
    const ew = findBestWall(state, currentAiDist, currentHumDist, 0, true);
    if (ew) return { type: 'wall', wall: ew };
  }
  if (state.aiWallsLeft > 0 && Math.random() < 0.80) {
    const best = findBestWall(state, currentAiDist, currentHumDist, 2, false);
    if (best) return { type: 'wall', wall: best };
  }
  const move = bestMoveStep(state);
  const moves = getValidMoves(state);
  return { type: 'move', pos: move || moves[0] };
}

function aiTakeTurn_Hard(state: GameState): AiMove | null {
  const allWalls = ([] as Wall[]).concat(state.humanWalls || [], state.aiWalls || [], state.p2Walls || []);
  const currentHumDist = bfsDistance(state.human, 0, allWalls);
  const currentAiDist  = bfsDistance(state.ai,   4, allWalls);

  if (currentAiDist < currentHumDist && currentAiDist <= 2) {
    const move = bestMoveStep(state);
    const moves = getValidMoves(state);
    return { type: 'move', pos: move || moves[0] };
  }
  if (currentHumDist === 1 && state.aiWallsLeft > 0) {
    const ew = findBestWall(state, currentAiDist, currentHumDist, 0, true);
    if (ew) return { type: 'wall', wall: ew };
  }
  if (state.aiWallsLeft > 0) {
    const best = findBestWall(state, currentAiDist, currentHumDist, 1, false);
    if (best) return { type: 'wall', wall: best };
  }
  const move = bestMoveStep(state);
  const moves = getValidMoves(state);
  return { type: 'move', pos: move || moves[0] };
}

export function generateAiMove(state: GameState, difficulty: string): AiMove | null {
  if (difficulty === 'easy')  return aiTakeTurn_Easy(state);
  if (difficulty === 'hard')  return aiTakeTurn_Hard(state);
  return aiTakeTurn_Medium(state);
}
