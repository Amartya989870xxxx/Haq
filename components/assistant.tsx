"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { BetaNotice } from "@/components/beta-notice";
import { Composer } from "@/components/composer";
import { ConversationDrawer } from "@/components/conversation-drawer";
import type { Gmail, GmailResult } from "@/components/gmail-button";
import { Guide, GuideInvite } from "@/components/guide";
import { Icon } from "@/components/icons";
import { LanguageGate } from "@/components/language-gate";
import { Sidebar } from "@/components/sidebar";
import { SiteHeader } from "@/components/site-header";
import { PageSkeleton } from "@/components/skeleton";
import { TurnView } from "@/components/turn-view";
import { conversations, useConversations } from "@/lib/conversation-store";
import { addTurn, changeTurn, isAnswer, newId, previousMessages, removeTurn, renameConversation, takenCases, type Turn } from "@/lib/conversations";
import { guideSteps } from "@/lib/guide";
import SAMPLE from "@/lib/guide-sample.json";
import { fromScript, fromSpeechCode, TEXT, type ErrorKey, type Language } from "@/lib/i18n";
import { failureOf } from "@/lib/problem";
import { clearPending, readPending, savePending } from "@/lib/pending-conversation";
import { savePreferences, usePreferences, type Preferences } from "@/lib/preferences";
import { useRecorder } from "@/lib/use-recorder";

export function Assistant() {
  const preferences = usePreferences();
  const ui = preferences?.ui;

  useEffect(() => {
    if (!ui) return;
    document.documentElement.lang = ui;
    return () => {
      document.documentElement.lang = "en"; // the other pages
    };
  }, [ui]);

  if (!preferences) return <PageSkeleton />;
  if (!ui) return <LanguageGate onChoose={(language) => savePreferences({ ui: language })} />;
  return <Conversation ui={ui} answerPreference={preferences.answer} guided={preferences.guided} />;
}

// The guide's sample answer sits under the guide, where nothing can be pressed.
const EXAMPLE_GMAIL: Gmail = { available: true, connected: false, setConnected: () => {}, returned: null, onLeave: () => false };

// How Google sign-in ended, from the address it returned to.
function gmailResult(): GmailResult | null {
  const result = new URLSearchParams(location.search).get("gmail");
  return result === "connected" || result === "denied" || result === "permission" || result === "failed" ? result : null;
}

function Conversation({ ui, answerPreference, guided }: { ui: Language; answerPreference: Preferences["answer"]; guided: boolean }) {
  const t = TEXT[ui];
  // This part only ever runs in the browser, so storage and the address can be read directly.
  const [back] = useState(() => ({ pending: readPending(), result: gmailResult() }));
  const { all, activeId } = useConversations();
  const active = all.find(({ id }) => id === activeId)!;
  const { turns } = active;
  // Unsent text stays with its own conversation.
  const [drafts, setDrafts] = useState<Record<string, string>>(back.pending ? { [back.pending.conversationId]: back.pending.draft } : {});
  const draft = drafts[activeId] ?? "";
  const setDraft = (text: string) => setDrafts((now) => ({ ...now, [activeId]: text }));
  const [liveTurn, setLiveTurn] = useState<string | null>(null); // asked while on screen, so its answer is animated
  const [returned, setReturned] = useState<Gmail["returned"]>(back.pending && { turnId: back.pending.turnId, airline: back.pending.airline, result: back.result });
  const [gmail, setGmail] = useState({ available: false, connected: false });
  const [gmailOff, setGmailOff] = useState(false); // only once the server has said so
  const [beta, setBeta] = useState(false); // Haq Airline Beta, once the server has said it is open
  const [error, setError] = useState<ErrorKey | null>(null); // microphone and speech problems
  // A recording that was not written down. It stays until it is sent, replaced or put away.
  const [unsent, setUnsent] = useState<{ conversationId: string; audio: Blob; failure: ErrorKey } | null>(null);
  const waiting = unsent?.conversationId === activeId ? unsent : null;
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const recorder = useRecorder(transcribe, setError);
  const input = useRef<HTMLTextAreaElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const thread = useRef<HTMLElement>(null);
  const placeInThread = useRef(0); // where the person was reading before the guide
  const [guideStep, setGuideStep] = useState<number | null>(null);
  const steps = guideSteps(gmail.available);
  const guiding = guideStep !== null;
  const showExample = guiding && steps[guideStep].example;

  const latest = turns.at(-1);
  const latestId = latest?.id;
  const busy = turns.some(({ status }) => status === "transcribing" || status === "answering");

  // A new question moves to the top, and its answer grows below it. Opening a conversation goes
  // straight to its last question, except after Google, when the page goes back to the letter.
  const scrollToLatest = useEffectEvent((id: string) => {
    if (returned) return;
    const smooth = id === liveTurn && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`turn-${id}`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  });
  useEffect(() => {
    if (latestId) scrollToLatest(latestId);
  }, [latestId]);

  useEffect(() => {
    clearPending();
    if (new URLSearchParams(location.search).has("gmail")) history.replaceState(null, "", "/app");
    fetch("/api/gmail/status")
      .then((res) => res.json())
      .then((status: { available: boolean; connected: boolean }) => {
        setGmail(status);
        setGmailOff(!status.available);
      })
      .catch(() => {}); // Gmail stays hidden. Copying the letter still works.
    fetch("/api/beta")
      .then((res) => res.json())
      .then(({ airline }: { airline?: boolean }) => setBeta(airline === true))
      .catch(() => {}); // Beta replies are marked one by one as well.
  }, []);

  const gmailProps: Gmail = {
    ...gmail,
    setConnected: (connected) => setGmail((now) => ({ ...now, connected })),
    returned,
    onLeave: (turnId, airline) => conversations.save(activeId) && savePending({ conversationId: activeId, turnId, airline, draft }),
  };

  // Every message, typed or spoken, joins the conversation on screen here.
  function append(turn: Omit<Turn, "id">) {
    const id = newId();
    setReturned(null);
    setLiveTurn(id);
    conversations.update(activeId, (conversation) => addTurn(conversation, { ...turn, id }));
    return { conversationId: activeId, id };
  }

  // Matching by both IDs means a late reply always lands in its own conversation.
  type Place = ReturnType<typeof append>;
  function update({ conversationId, id }: Place, change: Partial<Turn>) {
    conversations.update(conversationId, (conversation) => changeTurn(conversation, id, change));
  }

  async function transcribe(audio: Blob) {
    setUnsent(null);
    const place = append({ question: null, language: ui, status: "transcribing" });
    let failure: ErrorKey = "offline";
    try {
      const body = new FormData();
      body.append("audio", audio, "question");
      const res = await fetch("/api/transcribe", { method: "POST", body });
      failure = res.ok ? "speechFailed" : await failureOf("voice", res);
      if (!res.ok) throw new Error(`transcribe ${res.status}`);
      const data: { transcript: string; languageCode: string | null } = await res.json();
      failure = "nothingHeard";
      if (!data.transcript.trim()) throw new Error("empty transcript");
      void answer(place, data.transcript, chooseLanguage(data.transcript, fromSpeechCode(data.languageCode)));
    } catch {
      conversations.update(place.conversationId, (conversation) => removeTurn(conversation, place.id));
      if (failure === "nothingHeard") setError(failure);
      else setUnsent({ conversationId: place.conversationId, audio, failure });
    }
  }

  // "Same as my question", unless the person picked an answer language.
  function chooseLanguage(question: string, spoken: Language | null) {
    return answerPreference === "same" ? (spoken ?? fromScript(question) ?? ui) : answerPreference;
  }

  async function answer(place: Place, question: string, language: Language) {
    update(place, { question, language, status: "answering" });
    const conversation = conversations.find(place.conversationId);
    const history = conversation ? previousMessages(conversation, place.id) : [];
    const taken = conversation ? takenCases(conversation, place.id) : 0;
    let failure: Turn["failure"] = "offline";
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history, taken, languageCode: `${language}-IN` }),
      });
      failure = res.ok ? "answerFailed" : await failureOf("answer", res);
      if (!res.ok) throw new Error(`answer ${res.status}`);
      const reply: unknown = await res.json();
      if (!isAnswer(reply)) throw new Error("unexpected answer"); // not done until there is something to show
      update(place, { status: "done", answer: reply });
    } catch {
      update(place, { status: "failed", failure });
    }
  }

  function send() {
    const question = draft.trim();
    const language = chooseLanguage(question, null);
    setError(null);
    setDraft("");
    void answer(append({ question, language, status: "answering" }), question, language);
  }

  function edit(question: string) {
    setDraft(question);
    input.current?.focus();
  }

  // An answer already in view is not typed out again when the person comes back to it.
  function leaveConversation() {
    setReturned(null);
    setLiveTurn(null);
    setError(null);
  }

  // Not while recording: the message must join the conversation it was started in.
  const canSwitch = recorder.state === "idle";
  const canStartNew = turns.length > 0 && canSwitch;
  function startNew() {
    if (!canStartNew) return;
    leaveConversation();
    conversations.startNew();
    input.current?.focus();
  }

  function openConversation(id: string) {
    if (id === activeId) return;
    leaveConversation();
    conversations.select(id);
  }

  function deleteConversation(id: string) {
    if (id === activeId) leaveConversation();
    setDrafts((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== id)));
    conversations.remove(id);
  }

  function renameTo(id: string, name: string) {
    conversations.update(id, (conversation) => renameConversation(conversation, name));
  }

  function startGuide() {
    placeInThread.current = thread.current?.scrollTop ?? 0;
    setGuideStep(0);
  }

  // Taking the guide or turning it down both mean it is not offered again. It can always be replayed.
  function endGuide() {
    savePreferences({ guided: true });
    setGuideStep(null);
  }

  useLayoutEffect(() => {
    if (!guiding && thread.current) thread.current.scrollTop = placeInThread.current;
  }, [guiding]);

  const showNew = canStartNew || guiding; // the guide points at it, even on a blank page
  const onGuide = canSwitch ? startGuide : null;

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        t={t}
        conversations={all}
        activeId={activeId}
        canSwitch={canSwitch}
        onOpen={openConversation}
        onRename={renameTo}
        onDelete={deleteConversation}
        open={sidebarOpen}
        onHide={() => setSidebarOpen(false)}
        onNew={showNew ? startNew : null}
        onGuide={onGuide}
      />
      <ConversationDrawer
        t={t}
        conversations={all}
        activeId={activeId}
        canSwitch={canSwitch}
        onOpen={openConversation}
        onRename={renameTo}
        onDelete={deleteConversation}
        drawer={drawer}
        onNew={canStartNew ? startNew : null}
        onGuide={onGuide}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <SiteHeader
          t={t}
          language={ui}
          onLanguage={(language) => savePreferences({ ui: language })}
          sidebarOpen={sidebarOpen}
          onShowSidebar={() => setSidebarOpen(true)}
          onMenu={() => drawer.current?.showModal()}
          onNew={showNew ? startNew : null}
          onGuide={onGuide}
        />

        <main ref={thread} className="thread min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
          {showExample && (
            <div className="mx-auto max-w-3xl">
              <p className="mt-6 inline-block rounded-full bg-blue-light px-4 py-1 text-base font-medium text-navy">{t.guide.example}</p>
              <TurnView t={t} turn={{ ...SAMPLE[ui], id: "example", language: ui, status: "done", answer: { ...SAMPLE[ui].answer, covered: true } }} latest={false} busy={false} animate={false} gmail={{ ...EXAMPLE_GMAIL, available: gmail.available }} onRetry={() => {}} onEdit={() => {}} onAddDetails={() => {}} />
            </div>
          )}
          <div hidden={showExample} className="mx-auto max-w-3xl">
            {beta && turns.length > 0 && <BetaNotice t={t} />}
            {turns.length === 0 ? (
              <div className="appear welcome flex flex-col justify-center py-8">
                <h1 className="text-4xl font-semibold leading-tight text-navy sm:text-5xl">{t.heading}</h1>
                <p className="mt-2 max-w-xl text-xl text-charcoal">{t.scope}</p>
                {beta && <BetaNotice t={t} />}
                <p className="mt-2 text-base">
                  {!beta && t.notLive} <Link href="/demo" className="inline-flex min-h-11 items-center font-medium text-cobalt underline underline-offset-4 hover:text-navy">{t.seeDemo}</Link>
                </p>
                {!guided && !guiding && <GuideInvite t={t} onStart={startGuide} onLater={endGuide} />}
                <h2 className="mt-8 text-base text-slate">{t.tryThese}</h2>
                <ul className="mt-1 divide-y divide-line border-y border-line">
                  {t.examples.map((example) => (
                    <li key={example}>
                      <button type="button" onClick={() => edit(example)} className="group flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:text-cobalt">
                        {example}
                        <Icon name="arrow" className="size-5 text-slate transition-transform group-hover:translate-x-1" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-base leading-snug text-slate">
                  <span className="md:hidden">{!beta && t.privacy} </span>
                  <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-navy">{t.privacyPage}</Link>
                </p>
              </div>
            ) : (
              <>
                <h1 className="sr-only">{t.brand}</h1>
                {turns.map((turn) => (
                  <TurnView
                    key={turn.id}
                    t={t}
                    turn={turn}
                    latest={turn.id === latestId}
                    busy={busy}
                    animate={turn.id === liveTurn}
                    gmail={gmailProps}
                    onRetry={() => {
                      setLiveTurn(turn.id);
                      void answer({ conversationId: activeId, id: turn.id }, turn.question!, turn.language);
                    }}
                    onEdit={() => edit(turn.question!)}
                    onAddDetails={() => input.current?.focus()}
                  />
                ))}
              </>
            )}
          </div>
        </main>

        <Composer
          t={t}
          input={input}
          draft={draft}
          onDraft={setDraft}
          onSend={send}
          busy={busy}
          first={turns.length === 0}
          recorder={recorder}
          onSpeak={() => {
            setError(null);
            setUnsent(null);
            void recorder.start();
          }}
          answerLanguage={answerPreference}
          onAnswerLanguage={(language) => savePreferences({ answer: language })}
          error={error ?? waiting?.failure ?? null}
          onDismiss={() => {
            setError(null);
            if (waiting) setUnsent(null);
          }}
          beta={beta}
          gmailOff={gmailOff}
          onResend={waiting && !error ? () => void transcribe(waiting.audio) : null}
        />
      </div>
      {guiding && <Guide t={t} steps={steps} index={guideStep} onMove={setGuideStep} onEnd={endGuide} />}
    </div>
  );
}
