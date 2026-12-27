import type { CSSProperties } from "react";
import left1 from "./films/left-1.webp";
import left2 from "./films/left-2.webp";
import left3 from "./films/left-3.webp";
import right1 from "./films/right-1.webp";
import right2 from "./films/right-2.webp";
import right3 from "./films/right-3.webp";

// Each strip is one long picture wrapped round the inside of a drum. The drum is built from flat
// slices six degrees apart, which is fine enough to look round. One picture covers 15 slices (90
// degrees), so turning the drum by exactly 90 degrees ends on the view it started from.
// The angles and sizes are in landing.css.
const SLICES = Array.from({ length: 30 }, (_, i) => i);
const PER_FILM = 15;

// Outer strip first. `time` is seconds for one picture to pass.
const WALLS = {
  left: [
    { film: left1, time: 72 },
    { film: left2, time: 54 },
    { film: left3, time: 88 },
  ],
  right: [
    { film: right1, time: 62 },
    { film: right2, time: 80 },
    { film: right3, time: 57 },
  ],
};

// Decoration, so screen readers skip it. Everything it shows is said elsewhere on the page.
// The pictures are CSS backgrounds: phones hide this, so they never download them.
export function Walls() {
  return (
    <div className="walls" aria-hidden="true">
      {Object.entries(WALLS).map(([side, strips]) => (
        <div key={side} className="wall" data-side={side}>
          {strips.map(({ film, time }, i) => (
            <div key={film.src} className="strip" style={{ "--film": `url(${film.src})`, "--time": `${time}s`, "--i": i } as CSSProperties}>
              <div className="strip-rise">
                <div className="strip-drum">
                  {SLICES.map((slice) => <i key={slice} style={{ "--k": slice, "--part": slice % PER_FILM } as CSSProperties} />)}
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
