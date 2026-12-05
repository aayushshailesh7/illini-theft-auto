/**
 * Finding the way round buildings: the ground round the player is cut into square cells,
 * each open or inside a building, and every open cell is given how far it is from the player
 * along open ground. Anyone chasing the player heads for the neighbouring cell nearest them,
 * so they find their way round any building, even into a courtyard or down an alley.
 * Positions are in metres from the map's origin, and headings in degrees clockwise from north.
 */

export interface NavGrid {
  /** The south-west corner of the grid, and the size of each cell, in metres. */
  west: number;
  south: number;
  cellMeters: number;
  columns: number;
  rows: number;
  /** 1 for a cell inside a building. */
  blocked: Uint8Array;
  /** How far each cell is from the target along open ground, in metres; Infinity if unreachable. */
  distance: Float32Array;
  /** Room for the cells still to visit while measuring, kept so it is not made anew each time. */
  queueCells: Int32Array;
  queueMeters: Float32Array;
}

/** Ways to look, all round, when choosing which way is downhill. */
const DIRECTIONS = 16;
/** How many cells away the downhill way is judged from: further gives smoother paths. */
const LOOK_CELLS = 2;
const NEIGHBOURS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** An empty grid, all open, reaching a distance either way from a centre. */
export function createNavGrid(
  centreEast: number,
  centreNorth: number,
  radiusMeters: number,
  cellMeters: number,
): NavGrid {
  const columns = Math.ceil((radiusMeters * 2) / cellMeters);
  const cells = columns * columns;
  return {
    west: centreEast - radiusMeters,
    south: centreNorth - radiusMeters,
    cellMeters,
    columns,
    rows: columns,
    blocked: new Uint8Array(cells),
    distance: new Float32Array(cells).fill(Infinity),
    // A cell can be queued again each time a shorter way to it is found: at most once from
    // each of its eight neighbours.
    queueCells: new Int32Array(cells * NEIGHBOURS.length),
    queueMeters: new Float32Array(cells * NEIGHBOURS.length),
  };
}

/** The cell a spot is in, or -1 if it is off the grid. */
export function cellAt(grid: NavGrid, east: number, north: number): number {
  const column = Math.floor((east - grid.west) / grid.cellMeters);
  const row = Math.floor((north - grid.south) / grid.cellMeters);
  if (column < 0 || row < 0 || column >= grid.columns || row >= grid.rows) {
    return -1;
  }
  return row * grid.columns + column;
}

/**
 * Marks the cells whose middles are inside a building, testing only those in a box round it.
 * `isInside` says whether a spot is inside the building.
 */
export function blockCells(
  grid: NavGrid,
  box: { west: number; south: number; east: number; north: number },
  isInside: (east: number, north: number) => boolean,
): void {
  const { cellMeters } = grid;
  const firstColumn = Math.max(0, Math.floor((box.west - grid.west) / cellMeters));
  const lastColumn = Math.min(grid.columns - 1, Math.floor((box.east - grid.west) / cellMeters));
  const firstRow = Math.max(0, Math.floor((box.south - grid.south) / cellMeters));
  const lastRow = Math.min(grid.rows - 1, Math.floor((box.north - grid.south) / cellMeters));
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const east = grid.west + (column + 0.5) * cellMeters;
      const north = grid.south + (row + 0.5) * cellMeters;
      if (isInside(east, north)) {
        grid.blocked[row * grid.columns + column] = 1;
      }
    }
  }
}

/**
 * Works out how far every open cell is from a target along open ground, going round
 * buildings, in eight directions. Off the grid, nothing is measured.
 */
export function measureDistances(grid: NavGrid, targetEast: number, targetNorth: number): void {
  const { columns, rows, blocked, distance, cellMeters } = grid;
  distance.fill(Infinity);
  const start = cellAt(grid, targetEast, targetNorth);
  if (start < 0) {
    return;
  }
  // A heap of cells by distance, nearest first, so each cell is settled once at its shortest.
  const heapCells = grid.queueCells;
  const heapDistances = grid.queueMeters;
  let heapSize = 0;
  const push = (cell: number, meters: number): void => {
    let index = heapSize;
    heapSize += 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heapDistances[parent] <= meters) {
        break;
      }
      heapCells[index] = heapCells[parent];
      heapDistances[index] = heapDistances[parent];
      index = parent;
    }
    heapCells[index] = cell;
    heapDistances[index] = meters;
  };
  const pop = (): number => {
    const top = heapCells[0];
    heapSize -= 1;
    const lastCell = heapCells[heapSize];
    const lastMeters = heapDistances[heapSize];
    let index = 0;
    for (;;) {
      let child = index * 2 + 1;
      if (child >= heapSize) {
        break;
      }
      if (child + 1 < heapSize && heapDistances[child + 1] < heapDistances[child]) {
        child += 1;
      }
      if (heapDistances[child] >= lastMeters) {
        break;
      }
      heapCells[index] = heapCells[child];
      heapDistances[index] = heapDistances[child];
      index = child;
    }
    heapCells[index] = lastCell;
    heapDistances[index] = lastMeters;
    return top;
  };

  // The target's own cell counts as open, even if the player is pressed against a wall.
  distance[start] = 0;
  push(start, 0);
  while (heapSize > 0) {
    const cell = pop();
    const column = cell % columns;
    const row = (cell - column) / columns;
    for (const [stepColumn, stepRow, steps] of NEIGHBOURS) {
      const nextColumn = column + stepColumn;
      const nextRow = row + stepRow;
      if (nextColumn < 0 || nextRow < 0 || nextColumn >= columns || nextRow >= rows) {
        continue;
      }
      const next = nextRow * columns + nextColumn;
      // No cutting corners diagonally between two buildings.
      const isSqueezed =
        steps > 1 &&
        (blocked[row * columns + nextColumn] === 1 || blocked[nextRow * columns + column] === 1);
      if (blocked[next] === 1 || isSqueezed) {
        continue;
      }
      const meters = distance[cell] + steps * cellMeters;
      if (meters < distance[next]) {
        distance[next] = meters;
        push(next, meters);
      }
    }
  }
}

/**
 * The way to head from a spot to get nearer the target along open ground: towards whichever
 * spot a couple of cells away, all round, is nearest the target. Null off the grid or where
 * the target cannot be reached.
 */
export function headingDownhill(grid: NavGrid, east: number, north: number): number | null {
  const here = cellAt(grid, east, north);
  if (here < 0) {
    return null;
  }
  const reach = LOOK_CELLS * grid.cellMeters;
  let best: number | null = null;
  let bestMeters = grid.distance[here];
  for (let way = 0; way < DIRECTIONS; way += 1) {
    const heading = (360 * way) / DIRECTIONS;
    const radians = (heading * Math.PI) / 180;
    const [wayEast, wayNorth] = [Math.sin(radians), Math.cos(radians)];
    const halfway = cellAt(grid, east + (wayEast * reach) / 2, north + (wayNorth * reach) / 2);
    const there = cellAt(grid, east + wayEast * reach, north + wayNorth * reach);
    if (halfway < 0 || there < 0 || grid.blocked[halfway] === 1) {
      continue;
    }
    if (grid.distance[there] < bestMeters) {
      bestMeters = grid.distance[there];
      best = heading;
    }
  }
  return best;
}
