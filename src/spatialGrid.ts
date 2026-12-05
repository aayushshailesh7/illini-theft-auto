/**
 * A grid of square cells over the map for finding what is near a spot without looking at
 * everything: things are filed under the cell they are in, and a search only opens the cells
 * its circle touches. Used for cars running into cars, and for who a blade or a bolt reaches.
 *
 * It is made to be emptied and filled again every frame without leaving garbage: emptied
 * cells keep their lists for the next fill.
 */
export interface SpatialGrid {
  /** Forgets everything in the grid. */
  clear(): void;
  /** Files a thing, known by a number, under where it is, in metres from the map's origin. */
  insert(id: number, east: number, north: number): void;
  /**
   * Calls `visit` with the number of each thing filed in a cell that a circle touches. Some
   * may be a little outside the circle: the caller checks the ones that matter. Returning
   * true from `visit` stops the search early.
   */
  forEachNear(
    east: number,
    north: number,
    meters: number,
    visit: (id: number) => boolean | void,
  ): void;
}

/** Cells are numbered from this far west and south of the origin, so numbers stay positive. */
const CELL_OFFSET = 32768;

export function createSpatialGrid(cellMeters: number): SpatialGrid {
  const cells = new Map<number, number[]>();
  const keyOf = (column: number, row: number): number =>
    (column + CELL_OFFSET) * (CELL_OFFSET * 2) + row + CELL_OFFSET;

  return {
    clear() {
      for (const ids of cells.values()) {
        ids.length = 0;
      }
    },
    insert(id, east, north) {
      const key = keyOf(Math.floor(east / cellMeters), Math.floor(north / cellMeters));
      const ids = cells.get(key);
      if (ids) {
        ids.push(id);
      } else {
        cells.set(key, [id]);
      }
    },
    forEachNear(east, north, meters, visit) {
      const firstColumn = Math.floor((east - meters) / cellMeters);
      const lastColumn = Math.floor((east + meters) / cellMeters);
      const firstRow = Math.floor((north - meters) / cellMeters);
      const lastRow = Math.floor((north + meters) / cellMeters);
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        for (let row = firstRow; row <= lastRow; row += 1) {
          const ids = cells.get(keyOf(column, row));
          if (!ids) {
            continue;
          }
          for (let index = 0; index < ids.length; index += 1) {
            if (visit(ids[index]) === true) {
              return;
            }
          }
        }
      }
    },
  };
}
