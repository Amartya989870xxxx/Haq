import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import booking from "./photos/booking.jpg";
import counters from "./photos/counters.jpg";
import letterbox from "./photos/letterbox.jpg";
import postOffice from "./photos/post-office.jpg";
import queue from "./photos/queue.jpg";
import seats from "./photos/seats.jpg";
import sevaKendra from "./photos/seva-kendra.jpg";
import station from "./photos/station.jpg";
import terminal from "./photos/terminal.jpg";
import train from "./photos/train.jpg";
import typist from "./photos/typist.jpg";
import desktop from "./screens/desk-answer.webp";
import gmail from "./screens/desk-gmail.webp";
import answerBengali from "./screens/phone-answer-bn.webp";
import homeHindi from "./screens/phone-home-hi.webp";
import letterEnglish from "./screens/phone-letter-en.webp";

// Two rings of pictures around the viewer, turning slowly in opposite directions.
const RINGS: StaticImageData[][] = [
  [terminal, answerBengali, counters, desktop, letterbox, train, homeHindi, seats],
  [typist, gmail, station, letterEnglish, queue, postOffice, booking, sevaKendra],
];

export function Closing() {
  return (
    <section className="closing">
      <div className="rings-scene" aria-hidden="true">
        {RINGS.map((pictures, ring) => (
          <div key={ring} className="ring" data-ring={ring}>
            {[...pictures, ...pictures].map((src, i) => (
              <div key={i} style={{ "--i": i } as CSSProperties}><Image src={src} alt="" sizes="18vw" placeholder="blur" /></div>
            ))}
          </div>
        ))}
      </div>
      <div className="closing-words">
        <h2 className="title text-white">Something went wrong? <span className="block">See how Haq would help.</span></h2>
        <Link href="/demo" className="big-pill">
          <span className="big-pill-mark"><LogoMark className="w-[58%]" /></span>
          <span><b>See the demo</b>Three fictional cases</span>
          <Icon name="arrow" className="size-7" />
        </Link>
      </div>
    </section>
  );
}
