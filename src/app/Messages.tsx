// Messaging (M5b step g4; M5 gate B3, ruled 2026-11-01; docs/05 "Messaging"; docs/06 Components "Messages";
// mockup design/mockups/m5-gate/b3-messaging.html). One private feature between the GM and a player only:
//   Messaging, the provider: loads the messages this person may read (live, with the log), keeps the unread count,
//   and opens the Messages screen full screen (the same panel as the log) for the ✉ button, the arrival card and
//   the Hit panel's Message….
//   MessagesButton, in the top row: ✉ with the unread count (in words for screen readers; a number, never a colour
//   alone). GM and players.
//   MessagesScreen, in the standard look (#2507; the panel's first row holds its buttons): the list (GM: one thread per character in play; a player goes straight to their one thread with
//   the GM), a thread (newest at the bottom, the text field never takes focus by itself, A4; Attach, GM only; the
//   Disappears once read switch; Send, the accent button, Undo 6 s), and New message (the GM picks one or more
//   characters; a message to several lands in each thread; no Everyone).
//   MessageCard: the silent arrival card over a player's Scene ("✉ Message from the GM · Open"), no preview; it
//   stays until opened.
//   Offline, a send waits on this device ("Sends when back online") and goes when the connection is back; M9's queue
//   will take this over.
//   A player's messages and the characters in play come from the campaign store (perf P3b, #727; one read serves every
//   tab); the GM's are read here, at each log version, as before (⚑ 17: the GM's path does not move in this loop).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { fileLinks, UNREADABLE_PICTURE } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import {
  ATTACHMENT_MAX_BYTES,
  attachmentPath,
  isRecipient,
  isUnread,
  loadCharactersInPlay,
  loadMessages,
  MESSAGE_FILES_BUCKET,
  MESSAGE_MAX,
  messageLine,
  readMessages,
  sendMessages,
  threadsByCharacter,
  toMarkRead,
  unreadCount,
  type Character,
  type Draft,
  type Message,
} from '../modules/messages/messages.ts';
import { BackButton, BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { Icon } from '../ui/icons.tsx';
import { Chip, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { LogPanel, PanelFirstRow } from './LogPanel.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { MAX_INPUT_BYTES, messagePicture, PhotoError, SHOWN_AS_IS } from './image.ts';
import { registry } from './services.ts';
import { usePlayersScene } from './useCampaignStore.ts';
import './Messages.css';

/** Where the screen opens: the list, a character's thread (the GM) or the one thread (a player), or a new message. */
export type MessagesView = { kind: 'list' } | { kind: 'thread'; actorId: string | null } | { kind: 'new'; text: string };

/** A send waiting for the connection to come back. */
interface Pending {
  id: string;
  to: Character[];
  draft: Draft;
}

interface MessagingValue {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  messages: Message[] | null;
  characters: Character[] | null;
  /** The read came back without them: the page says so, not "Loading…". */
  failed: boolean;
  unread: number;
  pending: Pending[];
  reload: () => void;
  open: (view?: MessagesView) => void;
  /** Sends now, or keeps it for when the connection is back. Gives back whether it went (null: kept). */
  /** `button`: the tapped Send, for the pop-up from it when the send is refused (table 92-T). */
  send: (to: Character[], draft: Draft, button?: Element | null) => Promise<boolean | null>;
}

const Context = createContext<MessagingValue | null>(null);

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

export function Messaging({ db, user, campaign, children }: { db: Db; user: CurrentUser; campaign: OpenCampaign; children: ReactNode }) {
  const { tip, failed } = useRefusal();
  const logVersion = useLogVersion();
  // A player's messages are in the campaign store (perf P3b); the GM's are read here (⚑ 17).
  const onStore = !isGm(user, campaign.id);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  const stored = onStore ? (fromStore.value?.shared ?? null) : null;
  const [ownMessages, setMessages] = useState<Message[] | null>(null);
  const [ownCharacters, setCharacters] = useState<Character[] | null>(null);
  const messages = onStore ? (stored?.messages ?? null) : ownMessages;
  const characters = onStore ? (stored?.characters ?? null) : ownCharacters;
  const [ownFailed, setOwnFailed] = useState(false);
  const readFailed = onStore ? fromStore.failed || fromStore.status !== 'unread' : ownFailed;
  const [version, setVersion] = useState(0);
  const [view, setView] = useState<MessagesView | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  // After this person's own send, Undo or read: the store reads again at once (its tick would follow), or the GM's reads.
  const storeRetry = fromStore.retry;
  const reload = useCallback(() => (onStore ? storeRetry() : setVersion((v) => v + 1)), [onStore, storeRetry]);

  useEffect(() => {
    if (onStore) return;
    let current = true;
    void Promise.all([loadMessages(db, campaign.id), loadCharactersInPlay(db, campaign.id)]).then(([found, people]) => {
      if (!current) return;
      setMessages(found);
      setCharacters(people);
      setOwnFailed(found === null || people === null);
    });
    return () => {
      current = false;
    };
  }, [db, campaign.id, logVersion, version, onStore]);

  // Table 92-T: the message shows in its thread, so no toast ("✓ Sent to …", a result the screen shows); Undo in the
  // log (message.send). A refusal is the pop-up from the tapped Send while it is on screen, else an error toast.
  const sendNow = useCallback(
    async (to: Character[], draft: Draft, button: Element | null = null): Promise<boolean> => {
      const result = await runCommand(registry, db, user, sendMessages, { campaignId: campaign.id, to, draft });
      reload();
      if (!result.ok) {
        failed(result.message, button);
        return false;
      }
      return true;
    },
    [db, user, campaign.id, reload, failed],
  );

  const send = useCallback(
    async (to: Character[], draft: Draft, button: Element | null = null): Promise<boolean | null> => {
      // Offline, it waits in the thread as "Sends when back online": no toast (a result the screen shows).
      if (!online()) {
        setPending((p) => [...p, { id: crypto.randomUUID(), to, draft }]);
        return null;
      }
      return sendNow(to, draft, button);
    },
    [sendNow],
  );

  // Back online: what waited goes, in order; whatever fails stays and the person is told.
  const waiting = useRef(pending);
  useEffect(() => {
    waiting.current = pending;
  }, [pending]);
  useEffect(() => {
    const flush = async () => {
      for (const item of waiting.current) {
        const went = await sendNow(item.to, item.draft);
        if (went) setPending((p) => p.filter((x) => x.id !== item.id));
      }
    };
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [sendNow]);

  const value = useMemo<MessagingValue>(
    () => ({
      db,
      user,
      campaign,
      messages,
      characters,
      failed: readFailed,
      unread: messages ? unreadCount(messages, user) : 0,
      pending,
      reload,
      open: (next) => setView(next ?? { kind: 'list' }),
      send,
    }),
    [db, user, campaign, messages, characters, readFailed, pending, reload, send],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {tip}
      {view && (
        <LogPanel onClose={() => setView(null)} label="Messages">
          {/* What the page opens has its letters too. */}
          <BookFacesScope.Provider value>
            <MessagesScreen start={view} onClose={() => setView(null)} />
          </BookFacesScope.Provider>
        </LogPanel>
      )}
    </Context.Provider>
  );
}

/** The Messages screen's opener, for the Hit panel's Message… (null outside a campaign). */
export function useMessaging(): MessagingValue | null {
  return useContext(Context);
}

// The ✉ button ----------------------------------------------------------------------------------------------------

/** The top row's ✉ with the unread count, inside a campaign, for the GM and players (not spectators). */
export function MessagesButton() {
  const messaging = useContext(Context);
  if (!messaging) return null;
  const role = messaging.user.roles[messaging.campaign.id];
  if (role !== 'gm' && role !== 'player') return null;
  const { unread } = messaging;
  return (
    <button type="button" className="log-button messages-button" aria-label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'} onClick={() => messaging.open()}>
      <Icon name="messages" />
      {unread > 0 && (
        <span className="messages-button__count" aria-hidden="true">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </button>
  );
}

// The arrival card ------------------------------------------------------------------------------------------------

/** A player's silent card on Scene while a message from the GM waits: no preview, stays until opened. */
export function MessageCard() {
  const messaging = useContext(Context);
  if (!messaging || messaging.unread === 0 || messaging.user.roles[messaging.campaign.id] === 'gm') return null;
  const { unread } = messaging;
  return (
    <article className="request message-card" aria-label="Message from the GM" data-prompt-id={`message-${unread}`}>
      <p className="request__title">{unread === 1 ? '✉ Message from the GM' : `✉ ${unread} messages from the GM`}</p>
      <button type="button" className="button-primary" onClick={() => messaging.open({ kind: 'thread', actorId: null })}>
        Open
      </button>
    </article>
  );
}

// The screen ------------------------------------------------------------------------------------------------------

export function MessagesScreen({ start, onClose }: { start: MessagesView; onClose: () => void }) {
  const messaging = useContext(Context);
  const gm = messaging ? messaging.user.roles[messaging.campaign.id] === 'gm' : false;
  // A player has one thread, so the list and New message both open it.
  const [view, setView] = useState<MessagesView>(() => (gm ? start : start.kind === 'new' ? start : { kind: 'thread', actorId: null }));
  if (!messaging) return null;
  const { messages, characters, failed } = messaging;

  if (messages === null || characters === null) {
    return (
      <section className="messages" aria-label="Messages">
        <PanelFirstRow />
        {failed ? <ErrorLine>{"Couldn't load the messages. Check your connection."}</ErrorLine> : <p className="messages__note">Loading…</p>}
      </section>
    );
  }

  if (view.kind === 'new') {
    return <NewMessage text={view.text} onBack={() => (gm ? setView({ kind: 'list' }) : onClose())} onSent={() => (gm ? setView({ kind: 'list' }) : setView({ kind: 'thread', actorId: null }))} />;
  }

  if (view.kind === 'thread') {
    const character = view.actorId ? characters.find((c) => c.id === view.actorId) : undefined;
    const thread = view.actorId ? messages.filter((m) => m.actorId === view.actorId) : messages;
    // A player writes as their one character in play; with several, as the one picked (the first to start).
    const own = gm ? (character ? [character] : []) : characters.filter((c) => c.ownerUserId === messaging.user.id);
    return (
      <Thread
        title={gm ? (character?.name ?? 'A character') : 'The GM'}
        messages={thread}
        as={own}
        onBack={gm ? () => setView({ kind: 'list' }) : onClose}
      />
    );
  }

  const threads = threadsByCharacter(messages, characters, messaging.user);
  return (
    <section className="messages" aria-label="Messages">
      <PanelFirstRow>
        <button type="button" className="button-secondary" onClick={() => setView({ kind: 'new', text: '' })}>
          New message
        </button>
      </PanelFirstRow>
      {threads.length === 0 ? (
        <p className="messages__note">No messages yet. Messages go to a player's character in play; nobody has one yet.</p>
      ) : (
        <ul className="messages__list tile-surface">
          {threads.map((t) => (
            <li key={t.character.id}>
              <button type="button" className="messages__row" onClick={() => setView({ kind: 'thread', actorId: t.character.id })}>
                <span className="messages__row-text">
                  <span className="messages__name">{t.character.name}</span>
                  {t.latest ? <span className="messages__line">{`${t.latest.fromGm ? 'You: ' : ''}${messageLine(t.latest)}`}</span> : <span className="messages__line messages__line--none">No messages yet</span>}
                </span>
                {t.unread > 0 && <span className="messages__count">{`${t.unread} unread`}</span>}
                <span className="messages__chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A thread ------------------------------------------------------------------------------------------------------------

function Thread({ title, messages, as, onBack }: { title: string; messages: Message[]; as: Character[]; onBack: () => void }) {
  const messaging = useContext(Context)!;
  const { db, user, campaign, pending } = messaging;
  const { tip, failed } = useRefusal();
  const gm = user.roles[campaign.id] === 'gm';
  const [asId, setAsId] = useState<string | null>(as[0]?.id ?? null);
  const writingAs = as.find((c) => c.id === asId) ?? as[0] ?? null;
  const end = useRef<HTMLDivElement>(null);

  // Opening the thread reads the plain messages sent to me; a disappearing one waits for its Close.
  const toRead = toMarkRead(messages, user);
  const toReadKey = toRead.join(',');
  useEffect(() => {
    if (!toReadKey) return;
    void runCommand(registry, db, user, readMessages, { campaignId: campaign.id, messageIds: toReadKey.split(','), recipient: true }).then((result) => {
      if (result.ok) messaging.reload();
    });
    // The provider's reload is stable; only new unread ids should read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toReadKey, db, user, campaign.id]);

  useEffect(() => {
    // On the next frame: a player's page opens with the thread, and its first row takes its height only then.
    const frame = requestAnimationFrame(() => end.current?.scrollIntoView?.({ block: 'end' }));
    return () => cancelAnimationFrame(frame);
  }, [messages.length, pending.length]);

  async function close(message: Message) {
    const button = tappedButton();
    const result = await runCommand(registry, db, user, readMessages, { campaignId: campaign.id, messageIds: [message.id], recipient: true });
    // Table 92-T: from the tapped ✕ while it is on screen, else an error toast.
    if (!result.ok) failed(result.message, button);
    messaging.reload();
  }

  const mine = pending.filter((p) => (writingAs ? p.to.some((c) => c.id === writingAs.id) : true));
  return (
    <section className="messages" aria-label={`Messages with ${title}`}>
      {tip}
      <PanelFirstRow>
        {gm && <BackButton to="Messages" onBack={onBack} />}
        <h2 className="dialog__title messages__title">{title}</h2>
      </PanelFirstRow>
      {messages.length === 0 && mine.length === 0 ? (
        <p className="messages__note">No messages yet.</p>
      ) : (
        <ol className="messages__thread">
          {messages.map((m) => (
            <Bubble key={m.id} message={m} name={m.fromGm ? (gm ? 'You' : 'The GM') : gm ? (as.find((c) => c.id === m.actorId)?.name ?? messaging.characters?.find((c) => c.id === m.actorId)?.name ?? 'A character') : 'You'} onClose={() => void close(m)} />
          ))}
          {mine.map((p) => (
            <li key={p.id} className="messages__bubble messages__bubble--mine tile-surface">
              <span className="messages__who">You, waiting</span>
              {p.draft.body && <p className="messages__body">{p.draft.body}</p>}
              {p.draft.attachment && <p className="messages__attachment-line">{`📎 ${p.draft.attachment.name}`}</p>}
              <span className="messages__meta">Sends when back online</span>
            </li>
          ))}
        </ol>
      )}
      {writingAs ? (
        <Composer to={[writingAs]} onSent={() => undefined}>
          {!gm && as.length > 1 && <Names label="Write as" characters={as} picked={[writingAs]} onPick={(c) => setAsId(c.id)} />}
        </Composer>
      ) : (
        <p className="messages__note">{gm ? 'This character is no longer in play.' : 'You can write to the GM once you have a character in play.'}</p>
      )}
      {/* The page opens on its end: the newest message, and the field under it. */}
      <div ref={end} />
    </section>
  );
}

/** The characters a message goes to, or is written as: one button each, as more than one can be picked. */
function Names({ label, characters, picked, onPick }: { label: string; characters: Character[]; picked: Character[]; onPick: (character: Character) => void }) {
  return (
    <div className="messages__chips" role="group" aria-label={label}>
      {characters.map((c) => {
        const on = picked.some((p) => p.id === c.id);
        return (
          <Chip key={c.id} pressed={on} onClick={() => onPick(c)}>
            {`${on ? '✓ ' : ''}${c.name}`}
          </Chip>
        );
      })}
    </div>
  );
}

/** One message: who and when, the text, the picture (a thumbnail; tap for the full size), and its marks. */
function Bubble({ message, name, onClose }: { message: Message; name: string; onClose: () => void }) {
  const messaging = useContext(Context)!;
  const { db, user } = messaging;
  const mine = !isRecipient(message, user);
  const unreadDisappearing = message.disappears && isUnread(message, user);
  const [link, setLink] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const attachment = message.attachment;
  useEffect(() => {
    if (!attachment) return;
    let current = true;
    const path = attachmentPath(message.campaignId, message.id);
    void fileLinks(db, [path], Date.now(), MESSAGE_FILES_BUCKET).then((links) => current && setLink(links.get(path) ?? null));
    return () => {
      current = false;
    };
  }, [db, attachment, message.campaignId, message.id]);
  const marks = [
    message.disappears ? 'Disappears once read' : '',
    mine ? (message.readAt ? 'read' : 'unread') : '',
  ].filter(Boolean);
  return (
    <li className={`messages__bubble${mine ? ' messages__bubble--mine' : ''} tile-surface`}>
      <span className="messages__who">{`${name}, ${when(message.sentAt)}`}</span>
      {message.body && <p className="messages__body">{message.body}</p>}
      {attachment && (
        <button type="button" className="messages__attachment" onClick={() => setFull(true)} aria-label={`Open the picture ${attachment.name}`}>
          {link ? <img className="messages__thumb" src={link} alt="" /> : <span className="messages__thumb messages__thumb--empty" aria-hidden="true" />}
          <span className="messages__attachment-name">{attachment.name}</span>
        </button>
      )}
      {marks.length > 0 && <span className="messages__meta">{marks.join(', ')}</span>}
      {unreadDisappearing && (
        <span className="messages__close">
          <span className="messages__meta">Gone from this device once you close it.</span>
          <button type="button" className="button-secondary" aria-label="Close the message" onClick={onClose}>
            Close
          </button>
        </span>
      )}
      {full && attachment && (
        <Dialog label={attachment.name} onClose={() => setFull(false)} firstRow={null}>
          {link ? <img className="messages__full" src={link} alt={attachment.name} /> : <p className="messages__note">The picture isn't available right now.</p>}
        </Dialog>
      )}
    </li>
  );
}

function when(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// New message (the GM) --------------------------------------------------------------------------------------------------

function NewMessage({ text, onBack, onSent }: { text: string; onBack: () => void; onSent: () => void }) {
  const messaging = useContext(Context)!;
  const { tip, refuse } = useRefusal();
  const characters = messaging.characters ?? [];
  const gm = messaging.user.roles[messaging.campaign.id] === 'gm';
  const own = gm ? characters : characters.filter((c) => c.ownerUserId === messaging.user.id);
  const [to, setTo] = useState<Character[]>(own.length === 1 ? [own[0]!] : []);
  const toggle = (c: Character) => setTo((now) => (now.some((x) => x.id === c.id) ? now.filter((x) => x.id !== c.id) : gm ? [...now, c] : [c]));
  return (
    <section className="messages" aria-label="New message">
      <PanelFirstRow>{gm && <BackButton to="Messages" onBack={onBack} />}</PanelFirstRow>
      {tip}
      <Composer
        to={to}
        initial={text}
        onSent={onSent}
        before={() => {
          if (to.length === 0) {
            // Table 92-T: a refusal known at once, the pop-up from the tapped Send.
            refuse(gm ? 'Pick at least one character.' : 'Pick the character you write as.');
            return false;
          }
          return true;
        }}
      >
        {own.length === 0 ? (
          <p className="messages__note">{gm ? 'Nobody to write to yet: no player has a character in play.' : 'You can write to the GM once you have a character in play.'}</p>
        ) : (
          <div className="messages__names">
            {gm && (
              <p className="messages__to">
                <WithInfo info={<InfoWords title="To" words="Pick one or more characters: a message to several lands in each one's thread. What everyone hears, say aloud." />}>
                  <span aria-hidden="true">To</span>
                </WithInfo>
              </p>
            )}
            <Names label={gm ? 'To' : 'Write as'} characters={own} picked={to} onPick={toggle} />
          </div>
        )}
      </Composer>
    </section>
  );
}

// The composer ----------------------------------------------------------------------------------------------------------

/** The field, its toggle and its buttons, in one tile; `children` stands over the field (who it goes to). */
function Composer({ to, initial = '', before, onSent, children }: { to: Character[]; initial?: string; before?: () => boolean; onSent: () => void; children?: ReactNode }) {
  const messaging = useContext(Context)!;
  const show = useToast();
  const { tip, refuse } = useRefusal();
  const gm = messaging.user.roles[messaging.campaign.id] === 'gm';
  const [body, setBody] = useState(initial);
  /** The words as they stand, read by a Send that waited for a picture (its own render's are older; review of #475). */
  const written = useRef(body);
  const write = (words: string) => {
    written.current = words;
    setBody(words);
  };
  const [disappears, setDisappears] = useState(false);
  const [attachment, setAttachment] = useState<{ blob: Blob; name: string } | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const attachButton = useRef<HTMLButtonElement>(null);
  /** The picked picture while it is made ready to send (null when it can't be); a newer pick takes its place. */
  const preparing = useRef<Promise<{ blob: Blob; name: string } | null> | null>(null);
  /** The attachment as it stands, read by a Send that waited for a picture (its own render's is older). */
  const attached = useRef(attachment);
  const attach = (picture: { blob: Blob; name: string } | null) => {
    attached.current = picture;
    setAttachment(picture);
  };

  async function pick(file: File | undefined) {
    setAttaching(false);
    // Any pick, refused or not, takes the place of one still being made ready (#454, review of #475).
    preparing.current = null;
    if (!file) return;
    // Table 92-T: a refusal known at once, from Attach (the file picker has closed; with no Attach on the page, a toast).
    if (!file.type.startsWith('image/')) return refuse("That isn't a picture. Choose a photo or image file.", attachButton.current);
    // The 10 MB is the sent file's: a picture redrawn as JPEG is checked as it will go, by sendMessages. One to be
    // redrawn is refused, in the same words, before it is opened when it is too large to open safely (review of #475).
    const largest = SHOWN_AS_IS.includes(file.type) ? ATTACHMENT_MAX_BYTES : MAX_INPUT_BYTES;
    if (file.size > largest) return refuse('That picture is too large. Choose one under 10 MB.', attachButton.current);
    const job = messagePicture(file).then(
      (blob) => ({ blob, name: file.name }),
      (problem: unknown) => {
        if (preparing.current === job) show({ text: problem instanceof PhotoError ? problem.message : UNREADABLE_PICTURE, error: true });
        return null;
      },
    );
    preparing.current = job;
    const ready = await job;
    if (preparing.current !== job) return;
    preparing.current = null;
    if (ready) attach(ready);
  }

  async function send() {
    if (busy) return;
    const button = tappedButton();
    if (before && !before()) return;
    // A picture still being made ready: Send waits for it (and for any picked meanwhile), and sends nothing when the
    // last one waited for can't be made ready (its refusal is shown).
    if (preparing.current !== null) {
      setBusy(true);
      let ready = null;
      while (preparing.current !== null) ready = await preparing.current;
      setBusy(false);
      if (!ready) return;
    }
    const sending = attached.current;
    const words = written.current;
    if (!words.trim() && !sending) return refuse('Write something to send.', button);
    setBusy(true);
    const went = await messaging.send(to, { body: words, disappears, attachment: sending }, button);
    setBusy(false);
    if (went === false) return;
    // Only what was sent leaves the field: words typed while it went stay.
    const now = written.current;
    write(now.startsWith(words) ? now.slice(words.length) : now);
    attach(null);
    setDisappears(false);
    onSent();
  }

  return (
    <div className="messages__composer tile-surface">
      {tip}
      {children}
      <textarea className="field__input field__textarea field__textarea--tile" aria-label="Message" rows={3} maxLength={MESSAGE_MAX} placeholder="Write a message" value={body} onChange={(e) => write(e.target.value)} />
      {attachment && (
        <p className="messages__attachment-line">
          {`📎 ${attachment.name}`}{' '}
          <button type="button" className="button-secondary button-secondary--small" onClick={() => attach(null)}>
            Remove
          </button>
        </p>
      )}
      <Switch label="Disappears once read" on={disappears} onChange={setDisappears} />
      <div className="dialog__actions dialog__actions--near">
        {gm && (
          <button ref={attachButton} type="button" className="button-secondary" onClick={() => setAttaching(true)}>
            Attach
          </button>
        )}
        <button type="button" className="button-primary" aria-busy={busy} onClick={() => void send()}>
          Send
        </button>
      </div>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {attaching && (
        <Dialog
          label="Attach"
          onClose={() => setAttaching(false)}
          firstRow={
            <div className="dialog__line messages__attach">
              <button type="button" className="button-secondary" onClick={() => picker.current?.click()}>
                A file
              </button>
              <button
                type="button"
                className="button-secondary"
                onClick={(event) => {
                  // Table 92-T: a refusal known at once, the pop-up from Handouts; Attach stays open for A file.
                  refuse('No handouts yet. Attach a file for now.', event.currentTarget);
                }}
              >
                Handouts
              </button>
            </div>
          }
        >
          <p className="messages__note">A picture from this device, up to 10 MB.</p>
          <div className="dialog__actions">
            <button type="button" className="button-secondary" onClick={() => setAttaching(false)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
