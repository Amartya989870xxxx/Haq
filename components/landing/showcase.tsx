import Image from "next/image";
import { Heading } from "./bits";
import { Phone } from "./features";
import desktop from "./screens/desk-answer.webp";
import gate from "./screens/gate.webp";
import answerBengali from "./screens/phone-answer-bn.webp";
import homeHindi from "./screens/phone-home-hi.webp";
import letterEnglish from "./screens/phone-letter-en.webp";
import stepsHindi from "./screens/phone-steps-hi.webp";

const PHONES = [
  { src: gate, title: "Choose a language", alt: "Haq on a phone, asking for Bengali, Hindi or English." },
  { src: homeHindi, title: "Say what happened", alt: "The first screen in Hindi, with a large button for speaking and three example questions." },
  { src: answerBengali, title: "Read what you’re owed", alt: "An answer in Bengali about a flight cancelled three hours before departure." },
  { src: letterEnglish, title: "Take the letter with you", alt: "The complaint letter in English, with the parts to fill in highlighted." },
];

export function Showcase() {
  return (
    <section id="product" className="showcase scroll-mt-10">
      <Heading strong="This is Haq." quiet="Real screens, on a computer and a phone." className="mx-auto text-center" />
      <div className="devices">
        <div className="browser">
          <p aria-hidden="true"><i /><i /><i /></p>
          <Image src={desktop} alt="Haq on a computer. It answers a question about a cancelled flight with what the airline must offer, and asks for the missing details." sizes="(min-width: 100rem) 76rem, 80vw" placeholder="blur" />
        </div>
        <Phone src={stepsHindi} alt="The same kind of answer in Hindi on a phone, showing the steps and the complaint letter." className="devices-phone" />
      </div>
      <ol className="phone-row">
        {PHONES.map(({ src, title, alt }, i) => (
          <li key={title} className="rise">
            <Phone src={src} alt={alt} />
            <p><b>{i + 1}</b>{title}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-center text-base text-slate">Captured from the development version with an example question about a flight cancelled 3 hours before departure.</p>
    </section>
  );
}
