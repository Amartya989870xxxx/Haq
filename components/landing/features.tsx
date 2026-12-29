import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import SAMPLE from "@/lib/guide-sample.json";
import { Heading, Letter, Pen, Wave } from "./bits";
import typewriter from "./photos/typewriter.jpg";
import gmail from "./screens/desk-gmail.webp";
import homeBengali from "./screens/phone-home-bn.webp";
import homeEnglish from "./screens/phone-home-en.webp";
import homeHindi from "./screens/phone-home-hi.webp";

const { answer } = SAMPLE.en;

export function Phone({ src, alt = "", sizes = "20vw", className = "" }: { src: StaticImageData; alt?: string; sizes?: string; className?: string }) {
  return <div className={`phone ${className}`}><Image src={src} alt={alt} sizes={sizes} placeholder="blur" /></div>;
}

function Tile({ title, text, look, children }: { title: string; text: string; look: string; children: ReactNode }) {
  return (
    <li className={`tile rise ${look}`}>
      <div className="tile-show" aria-hidden="true">{children}</div>
      <div className="tile-words">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </li>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-10 pt-[11vw]">
      <Heading strong="Six things it does." quiet="Built in the prototype, and not all open to the public yet." className="mx-auto text-center" />
      <ul className="tiles">
        <Tile look="bg-cobalt text-white" title="Your language, throughout" text="Ask and get answers in Hindi, Bengali or English. You can switch at any time.">
          <div className="fan"><Phone src={homeBengali} /><Phone src={homeHindi} /><Phone src={homeEnglish} /></div>
        </Tile>
        <Tile look="bg-navy text-white" title="Talk instead of typing" text="Speak for up to 25 seconds. You can read what Haq heard, and correct it, before you send.">
          <div className="speaking">
            <span className="rings"><Icon name="mic" className="size-[38%]" /></span>
            <Wave />
          </div>
        </Tile>
        <Tile look="bg-cream text-navy" title="Rights in plain words" text="What the rule says about your flight, and the official document it comes from.">
          <div className="amount">
            <p className="amount-big"><Pen stroke="circle">Check your applicable compensation.</Pen></p>
            <p>It depends on your flight and on the official rule.</p>
            <p className="amount-source"><Icon name="document" className="size-5" />{answer.source.split(", Part")[0]}</p>
          </div>
        </Tile>
        <Tile look="tile-photo text-white" title="A complaint letter, written for you" text="It names the rule and asks for something clear. You fill in the marked parts.">
          <Image src={typewriter} alt="" sizes="50vw" placeholder="blur" className="tile-back" />
          <div className="tile-letter"><Letter lines={4} /></div>
        </Tile>
        <Tile look="bg-blue-light text-navy" title="Straight to your Gmail drafts" text="Connect Gmail if you like. Haq saves a draft and never sends it. You press send.">
          <Image src={gmail} alt="" sizes="70vw" placeholder="blur" className="tile-gmail" />
        </Tile>
        <Tile look="border border-line bg-white text-navy" title="What to do, in order" text="Who to contact first, what to keep, and where to go if they don’t help.">
          <ol className="todo">
            {answer.steps.map((step, i) => <li key={step}><b>{i + 1}</b><span>{step}</span></li>)}
          </ol>
        </Tile>
      </ul>
    </section>
  );
}
