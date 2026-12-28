"use client";

import { useEffect, useRef, useState } from "react";
import { OTHER_AIRLINE, recipientFor } from "@/lib/gmail/recipients";
import type { Language, Text } from "@/lib/i18n";
import { AIRLINES, findAirline, type Stage } from "@/lib/register/contacts";

export type GmailResult = "connected" | "denied" | "permission" | "failed";
export type Gmail = {
  available: boolean;
  connected: boolean;
  setConnected: (connected: boolean) => void;
  returned: { turnId: string; airline: string; result: GmailResult | null } | null; // just back from Google
  onLeave: (turnId: string, airline: string) => boolean; // false if the conversation could not be kept
};

type Notice = keyof Text["gmail"]["notices"];
type Props = { t: Text; gmail: Gmail; turnId: string; language: Language; complaint: string; stage: Exclude<Stage, "airsewa">; airline: string | null };

const link = "font-medium text-cobalt underline underline-offset-4 hover:text-navy";
const primary = "min-h-11 rounded-full bg-navy px-5 font-medium text-white transition-colors not-disabled:hover:bg-navy-light disabled:opacity-50";

export function GmailButton({ t, gmail, turnId, language, complaint, stage, airline: known }: Props) {
  const returned = gmail.returned?.turnId === turnId ? gmail.returned : null;
  const [airlineId, setAirlineId] = useState(returned?.airline ?? known ?? "");
  const [notice, setNotice] = useState<Notice | null>(returned?.result ?? null);
  const [working, setWorking] = useState(false);
  const box = useRef<HTMLElement>(null);
  const airline = findAirline(airlineId);
  const email = recipientFor(airlineId, stage);
  // Some airlines take a first complaint only on their website. A draft would have nowhere right to go.
  const website = stage === "first" && airline?.first.by === "website" ? airline.first.url : null;
  const cameBack = returned !== null;

  useEffect(() => {
    if (cameBack) box.current?.scrollIntoView({ block: "center" });
  }, [cameBack]);

  async function call(path: string, body?: object) {
    setWorking(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/gmail/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      return { ok: res.ok, status: res.status, data: await res.json() };
    } catch {
      return { ok: false, status: 0, data: null };
    } finally {
      setWorking(false);
    }
  }

  async function saveDraft() {
    const { ok, status, data } = await call("drafts", { airline: airlineId, language, complaint, stage });
    if (ok) return setNotice(data.to ? "saved" : "savedNoAddress");
    if (status === 401) gmail.setConnected(false);
    setNotice(status === 401 ? "reconnect" : "draftFailed");
  }

  async function disconnect() {
    const { ok, data } = await call("disconnect");
    if (ok) gmail.setConnected(false);
    setNotice(!ok ? "disconnectFailed" : data.revoked ? "disconnected" : "removeAtGoogle");
  }

  return (
    <section ref={box} data-guide="gmail" className="border-t border-line px-5 py-5 sm:px-10">
      <h4 className="font-semibold text-navy">{t.gmail.title}</h4>
      <label className="mt-3 block">
        <span className="block text-base text-slate">{t.gmail.airline}</span>
        <select
          value={airlineId}
          disabled={stage !== "first" && known !== null} // this letter names its airline
          onChange={(e) => {
            setAirlineId(e.target.value);
            setNotice(null);
          }}
          className="select mt-1 w-full max-w-xs"
        >
          <option value="" disabled>{t.gmail.choose}</option>
          {AIRLINES.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
          <option value={OTHER_AIRLINE}>{t.gmail.other}</option>
        </select>
      </label>

      {airlineId && (
        <p className="mt-3 break-words text-base">
          {email ? (
            <>
              {t.gmail.to} <strong className="font-semibold">{email}</strong>.{" "}
            </>
          ) : (
            <>{airline && website ? t.gmail.website(airline.name) : t.gmail.noAddress} </>
          )}
          {airline && (
            <a href={airline.page} target="_blank" rel="noreferrer" className={link}>{email ? t.gmail.addressSource : t.gmail.stepsSource}</a>
          )}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
        {website && <a href={website} target="_blank" rel="noreferrer" className={`${primary} inline-flex items-center`}>{t.gmail.openWebsite}</a>}
        {gmail.connected ? (
          <>
            {!website && <button type="button" onClick={saveDraft} disabled={!airlineId || working} className={primary}>{working ? t.gmail.working : t.gmail.save}</button>}
            <button type="button" onClick={disconnect} disabled={working} className="min-h-11 text-base text-slate underline underline-offset-4 hover:text-navy">{t.gmail.disconnect}</button>
          </>
        ) : !website && (
          <form
            method="post"
            action="/api/gmail/connect"
            onSubmit={(e) => {
              if (gmail.onLeave(turnId, airlineId)) return;
              e.preventDefault();
              setNotice("cannotLeave");
            }}
          >
            <button type="submit" disabled={working} className={primary}>{t.gmail.connect}</button>
          </form>
        )}
      </div>

      {notice && (
        <p role="status" className="appear mt-3 rounded-xl border border-blue bg-blue-light px-4 py-3">
          {t.gmail.notices[notice]}{" "}
          {(notice === "saved" || notice === "savedNoAddress") && (
            <a href="https://mail.google.com/mail/#drafts" target="_blank" rel="noreferrer" className={link}>{t.gmail.open}</a>
          )}
          {notice === "removeAtGoogle" && (
            <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer" className={link}>{t.gmail.openAccount}</a>
          )}
        </p>
      )}
      {(!website || gmail.connected) && <p className="mt-3 text-base leading-snug text-slate">{t.gmail.privacy}</p>}
    </section>
  );
}
