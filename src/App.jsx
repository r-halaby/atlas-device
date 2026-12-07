import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Plus, X, Menu, Mic, LayoutGrid, List, Layers } from 'lucide-react';
import { useQuery, useMutation } from 'convex/react';
import { anyApi } from 'convex/server';
import { MOCK_TODOS, MOCK_PROJECTS, MOCK_TIMER, MOCK_NOTES, MOCK_SAGE } from './mock/mockData.js';
import { createMockSageAPI } from './mock/mockSageAPI.js';
import { useSage } from './hooks/useSage.js';
import SplashScreen from './SplashScreen.jsx';
import SageOverlay from './components/SageOverlay.jsx';
import ClockScreen from './components/ClockScreen.jsx';

// Kiosk runs against Convex when a URL is configured; otherwise it renders
// mock todos so design work keeps flowing while the backend catches up.
const USE_CONVEX = Boolean(import.meta.env.VITE_CONVEX_URL);

// useQuery throws during render when the server returns an error. Left alone
// that unmounts the whole tree and the kiosk shows a black screen, so the
// subscription lives in its own leaf component behind an error boundary.
const QUERY_RETRY_MS = 30_000;

function ConvexTodosFeed({ onTodos }) {
  const orgId = import.meta.env.VITE_ORG_ID;
  const todos = useQuery(
    anyApi.canvasTodos.listOrgTodosForKiosk,
    orgId ? { clerkOrgId: orgId } : 'skip',
  );
  useEffect(() => {
    if (todos !== undefined) onTodos(todos);
  }, [todos, onTodos]);
  return null;
}

class QueryErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('[kiosk] todo query failed; retrying in', QUERY_RETRY_MS, 'ms', error);
    this.retry = setTimeout(() => this.setState({ error: null }), QUERY_RETRY_MS);
  }
  componentWillUnmount() {
    clearTimeout(this.retry);
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

function useConvexTodos() {
  const [todos, setTodos] = useState([]);
  const feed = (
    <QueryErrorBoundary>
      <ConvexTodosFeed onTodos={setTodos} />
    </QueryErrorBoundary>
  );
  const toggleTodo = () => {}; // read-only — toggling is disabled in kiosk mode
  return { todos, toggleTodo, feed };
}

function useMockTodos() {
  const [todos, setTodos] = useState(MOCK_TODOS);
  const toggleTodo = (todo) => {
    if (!todo) return;
    setTodos((prev) =>
      prev.map((t) =>
        t.todoId === todo.todoId ? { ...t, completed: !t.completed } : t,
      ),
    );
  };
  return { todos, toggleTodo };
}

const useTodoData = USE_CONVEX ? useConvexTodos : useMockTodos;

// -------------------- Mock data --------------------
// The calendar holds a whole month; only CAL_WINDOW days sit on screen at once
// and scrolling slides that window one day at a time.
const CAL_YEAR = 2026;
const CAL_MONTH_INDEX = 6; // July
const CAL_DAYS_IN_MONTH = 31;
const CAL_TODAY_DAY = 17;
// Health is only known a week out; past that a day is grey rather than green.
const CAL_HORIZON_DAY = CAL_TODAY_DAY + 6;
const CAL_COLOR_CYCLE = ['green', 'yellow', 'green', 'green', 'yellow', 'red', 'green'];
const CAL_COLOR_OVERRIDES = {
  14: 'yellow',
  15: 'green',
  16: 'green',
  17: 'green',
  18: 'yellow',
  19: 'yellow',
  20: 'red',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Parametric — used by both the Pulse ribbon calendar (locked to the "today"
// month) and MonthScreen when the user navigates to adjacent months.
function buildMonth(year, monthIndex) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const isCurrentMonth = year === CAL_YEAR && monthIndex === CAL_MONTH_INDEX;
  return Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    // Adjacent months are entirely beyond the forecast horizon (in either
    // direction), so the whole month reads as grey — same "unknown" state
    // as far-future days in the current month.
    const color = !isCurrentMonth
      ? 'grey'
      : day > CAL_HORIZON_DAY
        ? 'grey'
        : (CAL_COLOR_OVERRIDES[day] ?? CAL_COLOR_CYCLE[i % CAL_COLOR_CYCLE.length]);
    return {
      day,
      date: `${MONTH_NAMES[monthIndex]} ${day}`,
      color,
      today: isCurrentMonth && day === CAL_TODAY_DAY,
    };
  });
}

// Kept for the Pulse ribbon calendar, which is anchored to the current month.
function buildCalendar() {
  return buildMonth(CAL_YEAR, CAL_MONTH_INDEX);
}

const mockData = {
  pulse: {
    calendar: buildCalendar(),
  },
  canvas: {
    workspace: 'Agency',
    projects: [
      { id: 1, name: 'Brand Refresh' },
      { id: 2, name: 'Q4 Campaign' },
      { id: 3, name: 'Website Redesign' },
      { id: 4, name: 'Product Launch' },
      { id: 5, name: 'Content Strategy' },
      { id: 6, name: 'Investor Deck' },
      { id: 7, name: 'Social Playbook' },
      { id: 8, name: 'User Research' },
      { id: 9, name: 'Growth Roadmap' },
    ],
  },
};

// -------------------- Design tokens (from Figma) --------------------
const C = {
  bg: '#f5f5f5',
  card: '#ffffff',
  border: '#e5e5e5',
  divider: 'rgba(198,198,198,0.4)',
  text: '#0a0a0a',
  textMuted: '#a4a4a4',
  textMedium: '#4f4f4f',
  green: '#00db75',
  greenDeep: '#00b963',
  yellow: '#fdd33b',
  red: '#e52a05',
};

// Each day's calendar color is its health signal, so the Today card and the
// calendar bar for the centered day always tell the same story.
const DAY_HEALTH = {
  green: {
    tone: 'healthy',
    status: 'Healthy',
    subtitle: 'Stable operations with capacity for growth',
    projects: 'Smooth',
  },
  yellow: {
    tone: 'strained',
    status: 'Caution',
    subtitle: 'Load is building — a few things need attention',
    projects: 'Tight',
  },
  red: {
    tone: 'critical',
    status: 'Critical',
    subtitle: 'Overcommitted — something has to give',
    projects: 'Blocked',
  },
  grey: {
    tone: 'unknown',
    status: 'Not yet',
    subtitle: 'Beyond the forecast — nothing logged for this day',
    projects: '—',
  },
};

const HEALTH_GRADIENTS = {
  healthy: null, // image-backed — set via backgroundImage below
  strained:
    'linear-gradient(105deg, #ffffff 0%, #ffffff 22%, #fff2c4 55%, #ffe07a 85%, #fdd33b 105%)',
  critical:
    'linear-gradient(105deg, #ffffff 0%, #ffffff 22%, #ffd6cc 55%, #ff8f74 85%, #e52a05 105%)',
  unknown:
    'linear-gradient(105deg, #ffffff 0%, #ffffff 22%, #f0f0ec 55%, #e0e0da 85%, #cbcbc3 105%)',
};

const C_GREY = '#cbcbc3';

const BAR_COLORS = {
  green: { active: C.green, faded: '#a9e5c8' },
  yellow: { active: C.yellow, faded: '#fbe7a1' },
  red: { active: C.red, faded: '#f5a58f' },
  grey: { active: C_GREY, faded: '#e2e2dc' },
};

const CAL_DAYS = mockData.pulse.calendar;
const TODAY_IDX = CAL_DAYS.findIndex((d) => d.today);

// Month grid runs Monday-first, so the 1st needs leading blanks to land under
// its real weekday.
const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const CAL_LEAD_BLANKS =
  (new Date(CAL_YEAR, CAL_MONTH_INDEX, 1).getDay() + 6) % 7;

// Four swipe pages, in left-to-right order. Clock is the leftmost — the
// "resting" state — so swiping right from Pulse reveals it.
const SCREEN_CLOCK = 0;
const SCREEN_PULSE = 1;
const SCREEN_CANVAS = 2;
const SCREEN_SAGE = 3;
const SCREEN_COUNT = 4;
// Boot into Pulse rather than the clock — the kiosk is a productivity device
// first; the clock is an accessory.
const SCREEN_DEFAULT = SCREEN_PULSE;

// Sage chat thread — canned replies since there's no live model behind the
// swipe-page chat. The hardware-button Sage overlay (SageOverlay + useSage)
// is a separate, real-model path; this is the ambient "type to Sage" UI.
const SAGE_OPENING = [{ id: 0, from: 'sage', intro: true }];
const SAGE_REPLIES = [
  "Logged. I'll track that against the project's stated intent and flag drift as it appears.",
  "Noted — I've tied that to the current canvas so the decision stays retrievable.",
  "Classified as scope feedback. It'll surface in the next digest for the team.",
];

// Design canvas stays 480; the frame is rendered onto a 720x720 panel via
// CSS zoom, so all pixel constants below are in DESIGN space.
const DESIGN_SIZE = 480;
const PANEL_SIZE = 720;
const SCALE = PANEL_SIZE / DESIGN_SIZE;

// Seven days on screen at a time; the middle slot is the focal one.
const CAL_WINDOW = 7;
const CAL_CENTER = (CAL_WINDOW - 1) / 2;
const CAL_MAX_START = Math.max(0, CAL_DAYS.length - CAL_WINDOW);
const CAL_ROW_PITCH = 48; // row height + gap — converts drag distance into days

// clientX/clientY from touch events are in VIEWPORT pixels, not design pixels.
// Interaction thresholds that compare against those deltas must be scaled up
// so a "one row drag" and a "swipe" feel the same on the 720 panel as on 480.
const SWIPE_THRESHOLD = 30 * SCALE;
const CAL_ROW_PITCH_VIEWPORT = CAL_ROW_PITCH * SCALE;
// How much viewport-pixel drag/wheel advances one day. Kept softer than
// the layout row pitch so a comfortable thumb flick spans several days
// without needing to sweep the whole column.
const CAL_DRAG_STEP_VIEWPORT = 32 * SCALE;

const clampCalStart = (i) => Math.max(0, Math.min(CAL_MAX_START, i));

// Height of the visible window: six 40px rows, one 48px center row, 8px gaps.
const CAL_VIEWPORT_H = (CAL_WINDOW - 1) * CAL_ROW_PITCH + 48;

// Bar width tapers by distance from the centered day — center widest, edges narrowest.
const BAR_WIDTHS_BY_DIST = [128, 108, 92, 74];
function barPx(offsetFromCenter) {
  const dist = Math.abs(offsetFromCenter);
  return BAR_WIDTHS_BY_DIST[dist] ?? BAR_WIDTHS_BY_DIST[BAR_WIDTHS_BY_DIST.length - 1];
}

// -------------------- Lucide icon wrappers --------------------
const IconChevron = ({ dir = 'right', size = 12 }) => {
  if (dir === 'left')  return <ChevronLeft  size={size} color={C.text} strokeWidth={1.8} />;
  if (dir === 'down')  return <ChevronDown  size={size} color={C.text} strokeWidth={1.8} />;
  return                      <ChevronRight size={size} color={C.text} strokeWidth={1.8} />;
};

const IconPlus = ({ size = 12, color = C.text }) => (
  <Plus size={size} color={color} strokeWidth={1.8} />
);

const IconX = ({ size = 12 }) => (
  <X size={size} color={C.text} strokeWidth={1.8} />
);

const IconMenu = ({ size = 14 }) => (
  <Menu size={size} color={C.text} strokeWidth={1.8} />
);

const IconMic = ({ size = 14, active = false, color = C.textMedium }) => (
  <Mic size={size} color={active ? C.red : color} strokeWidth={1.8} />
);

// Sage's mark: a dotted cluster on a black disc.
// Sage brand mark on a black disc. Yellow-on-white has too little contrast
// on the chat page, so the disc gives the mark somewhere to sit. Mark is
// ~65% of the disc — matches the composition of the original placeholder.
const SageMark = ({ size = 34 }) => (
  <span
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: '#0a0a0a',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    }}
  >
    <img
      src="/sage-mark.svg"
      width={size * 0.5}
      height={size * 0.5}
      alt=""
      style={{ display: 'block' }}
    />
  </span>
);

const IconStack = ({ size = 12 }) => (
  <Layers size={size} color={C.text} strokeWidth={1.8} />
);

const IconGrid = ({ size = 12 }) => (
  <LayoutGrid size={size} color={C.text} strokeWidth={1.8} />
);

const IconList = ({ size = 12 }) => (
  <List size={size} color={C.text} strokeWidth={1.8} />
);

// -------------------- Component --------------------
export default function App() {
  const [screen, setScreen] = useState(SCREEN_DEFAULT);
  const { todos: baseTodos, toggleTodo: baseToggle, feed: todoFeed } = useTodoData();
  const [focusIdx, setFocusIdx] = useState(0);
  // See All covers the whole frame with the full to-do list; the calendar's
  // grid toggle covers it with the month view.
  const [todosOpen, setTodosOpen] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const [todoFilter, setTodoFilter] = useState('all'); // all | open | done
  const [facets, setFacets] = useState({ canvas: ANY_CANVAS });
  // Index of the first day in the visible 7-day calendar window.
  const [calStart, setCalStart] = useState(() => clampCalStart(TODAY_IDX - CAL_CENTER));
  // Splash plays every load — on the Pi, "every load" == "every boot".
  const [splashDone, setSplashDone] = useState(false);
  // Chat thread on the Sage swipe page.
  const [messages, setMessages] = useState(SAGE_OPENING);

  // Sage state lives here so mockSageAPI's setters and the display code can
  // both reach it. Todos added by Sage go into their own bucket and are
  // concatenated with the primary list, so Sage never touches the (possibly
  // Convex-backed) primary state.
  const [sageAddedTodos, setSageAddedTodos] = useState([]);
  const [projects, setProjects] = useState(MOCK_PROJECTS);
  const [timer, setTimer] = useState(MOCK_TIMER);
  const [notes, setNotes] = useState(MOCK_NOTES);

  const todos = useMemo(
    () => [...baseTodos, ...sageAddedTodos],
    [baseTodos, sageAddedTodos],
  );

  const toggleTodo = (todo) => {
    if (!todo) return;
    if (USE_CONVEX) return; // read-only against production
    if (sageAddedTodos.some((t) => t.todoId === todo.todoId)) {
      setSageAddedTodos((prev) =>
        prev.map((t) => (t.todoId === todo.todoId ? { ...t, completed: !t.completed } : t)),
      );
    } else {
      baseToggle(todo);
    }
  };

  const sageAPI = useMemo(
    () => createMockSageAPI({
      setTodos: setSageAddedTodos,
      setProjects,
      setTimer,
      setNotes,
      setScreen,
    }),
    [],
  );

  const sage = useSage({
    onConfirm: (action) => sageAPI.dispatch(action, projects),
  });

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);
  const canvasScrollRef = useRef(null);
  const chatScrollRef = useRef(null);
  const wheelAccX = useRef(0);

  const sendMessage = (text) => {
    const t = text.trim();
    if (!t) return;
    setMessages((m) => [
      ...m,
      { id: m.length, from: 'user', text: t },
      {
        id: m.length + 1,
        from: 'sage',
        text: SAGE_REPLIES[m.filter((x) => x.from === 'user').length % SAGE_REPLIES.length],
      },
    ]);
  };
  const newChat = () => setMessages(SAGE_OPENING);

  const stepCal = (days) => setCalStart((s) => clampCalStart(s + days));
  const centerCal = (idx) => setCalStart(clampCalStart(idx - CAL_CENTER));

  const changeFilter = (f) => {
    setTodoFilter(f);
    setFocusIdx(0);
  };
  const setFacet = (key, value) => {
    setFacets((prev) => ({ ...prev, [key]: value }));
    setFocusIdx(0);
  };

  const facetOptions = {
    canvas: [ANY_CANVAS, ...new Set(todos.map((t) => t.canvasName))],
  };

  // What the to-do page is showing. Keyboard focus walks this same list, so it
  // can never land on a row the filters are hiding.
  const pageTodos = todos.filter((t) => {
    if (todoFilter === 'open' && t.completed) return false;
    if (todoFilter === 'done' && !t.completed) return false;
    if (facets.canvas !== ANY_CANVAS && t.canvasName !== facets.canvas) return false;
    return true;
  });

  // Pointer events unify touch, mouse, and pen so this works no matter how
  // Chromium is delivering input. TouchEvents specifically weren't firing
  // reliably under Ozone-Wayland on Bookworm.
  const onPointerDown = (e) => {
    touchStartX.current = e.clientX;
    touchStartY.current = e.clientY;
  };
  const onPointerUp = (e) => {
    if (touchStartX.current == null) return;
    const dx = e.clientX - touchStartX.current;
    const dy = e.clientY - touchStartY.current;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      // While a full-frame page is up it owns the gesture: swipe back to
      // leave, and don't let a swipe change the screen underneath it.
      if (todosOpen) {
        if (dx > 0) setTodosOpen(false);
      } else if (monthOpen) {
        if (dx > 0) setMonthOpen(false);
      } else if (dx < 0) setScreen((s) => Math.min(SCREEN_COUNT - 1, s + 1));
      else setScreen((s) => Math.max(0, s - 1));
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  useEffect(() => {
    const onKey = (e) => {
      // Don't steal keys from the chat input — arrows would swipe pages and
      // Enter would toggle a to-do instead of sending.
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (todosOpen) {
        if (e.key === 'Escape' || e.key === 'ArrowLeft') setTodosOpen(false);
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const dir = e.key === 'ArrowUp' ? -1 : 1;
          setFocusIdx((i) =>
            Math.max(0, Math.min(pageTodos.length - 1, i + dir))
          );
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleTodo(pageTodos[focusIdx]);
        }
        return;
      }
      if (monthOpen) {
        if (e.key === 'Escape' || e.key === 'ArrowLeft') setMonthOpen(false);
        return;
      }
      if (e.key === 'ArrowLeft') setScreen((s) => Math.max(0, s - 1));
      else if (e.key === 'ArrowRight')
        setScreen((s) => Math.min(SCREEN_COUNT - 1, s + 1));
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const dir = e.key === 'ArrowUp' ? -1 : 1;
        if (screen === SCREEN_PULSE) {
          setFocusIdx((i) => Math.max(0, Math.min(todos.length - 1, i + dir)));
          stepCal(dir);
        } else if (screen === SCREEN_CANVAS) {
          canvasScrollRef.current?.scrollBy({ top: dir * 120, behavior: 'smooth' });
        } else if (screen === SCREEN_SAGE) {
          chatScrollRef.current?.scrollBy({ top: dir * 120, behavior: 'smooth' });
        }
        // Clock has nothing to scroll.
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (screen === SCREEN_PULSE) {
          e.preventDefault();
          setTodosOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, focusIdx, todos, todosOpen, monthOpen, pageTodos.length]);

  const onFrameWheel = (e) => {
    if (todosOpen || monthOpen) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    wheelAccX.current += e.deltaX;
    if (Math.abs(wheelAccX.current) >= 80) {
      setScreen((s) => Math.max(0, Math.min(SCREEN_COUNT - 1, s + Math.sign(wheelAccX.current))));
      wheelAccX.current = 0;
    }
  };

  return (
    <div style={S.root}>
      {todoFeed}
      <div
        style={S.frame}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onWheel={onFrameWheel}
        onDragStart={(e) => e.preventDefault()}
      >
        {!splashDone && <SplashScreen onDone={() => setSplashDone(true)} />}
        <SageOverlay
          view={sage.view}
          pendingAction={sage.pendingAction}
          error={sage.error}
          heard={sage.heard}
          projects={projects}
          onConfirm={sage.confirm}
          onCancel={sage.cancel}
          onChooseCandidate={sage.chooseAmbiguousOption}
        />
        {/* Main swipe screens stay permanently mounted; only the active one
            has display:block. Unmount/remount was leaving Chromium's
            Ozone-Wayland compositor with stale paint under the new screen. */}
        {(() => {
          const showMain = !todosOpen && !monthOpen;
          const box = (visible) => ({ position: 'absolute', inset: 0, display: visible ? 'flex' : 'none' });
          return (
            <>
              <div style={box(showMain && screen === SCREEN_CLOCK)}>
                <ClockScreen />
              </div>
              <div style={box(showMain && screen === SCREEN_PULSE)}>
                <PulseScreen
                  todos={todos}
                  focusIdx={focusIdx}
                  calStart={calStart}
                  stepCal={stepCal}
                  centerCal={centerCal}
                  onSeeAll={() => setTodosOpen(true)}
                  onOpenMonth={() => setMonthOpen(true)}
                />
              </div>
              <div style={box(showMain && screen === SCREEN_CANVAS)}>
                <CanvasScreen />
              </div>
              <div style={box(showMain && screen === SCREEN_SAGE)}>
                <SageScreen
                  messages={messages}
                  onSend={sendMessage}
                  onNewChat={newChat}
                />
              </div>
            </>
          );
        })()}

        {/* Modals — mount/unmount as before so their internal state resets.
            zIndex 50 sits above the mains but below SageOverlay/Splash. */}
        {todosOpen && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex' }}>
            <TodosScreen
              todos={pageTodos}
              total={todos.length}
              filter={todoFilter}
              setFilter={changeFilter}
              facets={facets}
              facetOptions={facetOptions}
              setFacet={setFacet}
              focusIdx={focusIdx}
              setFocusIdx={setFocusIdx}
              toggleTodo={toggleTodo}
              readOnly={USE_CONVEX}
              onBack={() => setTodosOpen(false)}
            />
          </div>
        )}
        {monthOpen && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex' }}>
            <MonthScreen
              onClose={() => setMonthOpen(false)}
              onPickDay={(idx) => {
                centerCal(idx);
                setMonthOpen(false);
              }}
            />
          </div>
        )}

        {/* The dots for Pulse, Canvases, Sage, Clock — full-frame pages
            (todo list, month view) are not among them, so the dots hide. */}
        {!todosOpen && !monthOpen && (
          <div style={S.dots}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                onClick={() => setScreen(i)}
                style={{
                  ...S.dot,
                  width: screen === i ? 22 : 6,
                  background: screen === i ? C.text : '#cccccc',
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------- Pulse screen --------------------
function PulseScreen({
  todos,
  focusIdx,
  calStart,
  stepCal,
  centerCal,
  onSeeAll,
  onOpenMonth,
}) {
  // Wheel and drag both accumulate distance and spend it a whole day at a time,
  // so the window never lands between days.
  const wheelAcc = useRef(0);
  const dragFrom = useRef(null); // moving reference, drawn down as steps are spent
  const dragOrigin = useRef(null); // fixed, only to tell a tap from a drag
  const dragged = useRef(false);

  const onWheel = (e) => {
    wheelAcc.current += e.deltaY;
    const days = Math.trunc(wheelAcc.current / CAL_DRAG_STEP_VIEWPORT);
    if (days) {
      wheelAcc.current -= days * CAL_DRAG_STEP_VIEWPORT;
      stepCal(days);
    }
  };

  const onCalPointerDown = (e) => {
    dragFrom.current = e.clientY;
    dragOrigin.current = e.clientY;
    dragged.current = false;
    // Capture the pointer so we keep getting moves even if the finger drifts
    // outside the calendar column mid-drag.
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onCalPointerMove = (e) => {
    if (dragFrom.current == null) return;
    const y = e.clientY;
    if (Math.abs(dragOrigin.current - y) > 6 * SCALE) dragged.current = true;
    const dy = dragFrom.current - y; // drag up → later days
    const days = Math.trunc(dy / CAL_DRAG_STEP_VIEWPORT);
    if (days) {
      dragFrom.current -= days * CAL_DRAG_STEP_VIEWPORT;
      stepCal(days);
    }
  };
  const onCalPointerUp = (e) => {
    dragFrom.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  // Tapping a day brings it to the center — but a drag ends in a click too, so
  // only an unmoved finger counts as a tap.
  const onDayClick = (idx) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    centerCal(idx);
  };

  // The Today card reads off the centered day, so both panels stay in step.
  const centerIdx = calStart + CAL_CENTER;
  const centerDay = CAL_DAYS[centerIdx] ?? CAL_DAYS[0];
  const health = DAY_HEALTH[centerDay.color];

  // Header label: the range of days currently in the ribbon window. Single
  // month for now (CAL_DAYS is one month) so both endpoints share a prefix.
  const firstVisible = CAL_DAYS[calStart];
  const lastVisible = CAL_DAYS[Math.min(calStart + CAL_WINDOW - 1, CAL_DAYS.length - 1)];
  const monthAbbrev = MONTH_NAMES[CAL_MONTH_INDEX].slice(0, 3);
  const rangeLabel = `${monthAbbrev} ${firstVisible.day} – ${lastVisible.day}`;

  return (
    <div style={S.pulse}>
      <div style={S.pulseHeader}>
        <div style={{ ...S.pageLabel, marginBottom: 0 }}>Pulse</div>
        {USE_CONVEX && <div style={S.liveBadge}><span style={S.liveDot} />Live</div>}
      </div>

      <div style={S.pulseCols}>
        <div style={S.leftCol}>
          {/* Today / Health card */}
          <div
            style={{
              ...S.card,
              ...S.todayCard,
              ...(health.tone === 'healthy'
                ? { backgroundImage: "url('/pulse-ribbon-green.png')", backgroundSize: 'cover', backgroundPosition: 'calc(100% + 100px) center' }
                : health.tone === 'strained'
                  ? { backgroundImage: "url('/pulse-ribbon-yellow.png')", backgroundSize: 'cover', backgroundPosition: 'right center' }
                  : health.tone === 'critical'
                    ? { backgroundImage: "url('/pulse-ribbon-red.png')", backgroundSize: 'cover', backgroundPosition: 'right center' }
                    : { background: HEALTH_GRADIENTS[health.tone] }),
            }}
          >
            <div>
              <div style={S.cardTitle}>
                {centerDay.today ? 'Today' : centerDay.date}
              </div>
              <div style={S.todaySubtitle}>{health.subtitle}</div>
            </div>
            <div style={S.todayFooter}>
              <div style={S.projectsBlock}>
                <div style={S.projectsLabel}>Projects</div>
                <div style={S.projectsValue}>{health.projects}</div>
              </div>
              <div style={S.statusBig}>{health.status}</div>
            </div>
          </div>

          {/* To-Dos card — the whole card taps into the full list; items on
              the ribbon are a read-only preview. */}
          <div
            style={{ ...S.card, ...S.todosCard, cursor: 'pointer' }}
            onClick={onSeeAll}
          >
            <div style={S.todosHeader}>
              <div style={S.cardTitle}>To-Dos</div>
              <div style={S.iconBtn}>
                <IconPlus />
              </div>
            </div>
            <ul style={S.todoList}>
              {todos.map((t, i) => {
                const focused = focusIdx === i;
                return (
                  <li
                    key={t.todoId}
                    style={{
                      ...S.todoItem,
                      background: focused
                        ? 'rgba(0,0,0,0.03)'
                        : 'transparent',
                    }}
                  >
                    <span
                      style={{
                        ...S.checkbox,
                        borderColor: t.completed ? C.text : '#c0c0c0',
                        background: t.completed ? C.text : 'transparent',
                      }}
                    >
                      {t.completed && (
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 10 10"
                          fill="none"
                        >
                          <path
                            d="M2 5.2 L4.2 7.2 L8 3"
                            stroke="#ffffff"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                    <span
                      style={{
                        ...S.todoText,
                        color: t.completed ? C.textMuted : C.text,
                        textDecoration: t.completed ? 'line-through' : 'none',
                      }}
                    >
                      {t.title}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Calendar card */}
        <div style={{ ...S.card, ...S.calendarCard }}>
          <div style={S.calendarHeader}>
            <div style={S.monthNav}>
              <div style={S.monthNavBtn} onClick={() => stepCal(-CAL_WINDOW)}>
                <IconChevron dir="left" size={11} />
              </div>
              <span style={S.monthName}>{rangeLabel}</span>
              <div style={S.monthNavBtn} onClick={() => stepCal(CAL_WINDOW)}>
                <IconChevron dir="right" size={11} />
              </div>
            </div>
            <div style={S.viewToggle}>
              <div style={S.viewToggleBtn} onClick={onOpenMonth}>
                <IconGrid size={11} />
              </div>
              <div style={{ ...S.viewToggleBtn, background: '#ffffff' }}>
                <IconList size={11} />
              </div>
            </div>
          </div>

          <div
            style={S.calendarBody}
            onWheel={onWheel}
            onPointerDown={onCalPointerDown}
            onPointerMove={onCalPointerMove}
            onPointerUp={onCalPointerUp}
            onPointerCancel={onCalPointerUp}
          >
            <div style={S.calViewport}>
              {/* Every day is rendered once, in fixed DOM order — only the
                  strip's offset and each bar's size change, so the browser
                  has a stable "before" style to transition from. */}
              <div
                style={{
                  ...S.calStrip,
                  transform: `translateY(${-calStart * CAL_ROW_PITCH}px)`,
                }}
              >
                {CAL_DAYS.map((d, idx) => {
                  const bar = BAR_COLORS[d.color];
                  // The centered day carries the emphasis, Today included.
                  const isCenter = idx === centerIdx;
                  // Only past days away from the center fade — the centered day
                  // always reads at full saturation, as does anything upcoming.
                  const isPast = TODAY_IDX >= 0 && idx < TODAY_IDX && !isCenter;
                  const fill = isPast ? bar.faded : bar.active;
                  return (
                    <div
                      key={d.date}
                      style={S.calRow}
                      onClick={() => onDayClick(idx)}
                    >
                      <div
                        style={{
                          ...S.calDate,
                          color: isCenter ? C.text : '#c9c9c9',
                          fontWeight: isCenter ? 700 : 500,
                        }}
                      >
                        {d.today ? 'Today' : d.date}
                      </div>
                      <div
                        style={{
                          ...S.calBar,
                          width: barPx(idx - centerIdx),
                          height: isCenter ? 48 : 40,
                          ...(d.color === 'green' && !isPast
                            ? { backgroundImage: "url('/pulse-ribbon-green.png')", backgroundSize: 'cover', backgroundPosition: 'right center' }
                            : d.color === 'green' && isPast
                              ? { backgroundImage: "url('/pulse-ribbon-green.png')", backgroundSize: 'cover', backgroundPosition: 'right center', opacity: 0.45 }
                            : d.color === 'yellow' && !isPast
                              ? { backgroundImage: "url('/pulse-ribbon-yellow.png')", backgroundSize: 'cover', backgroundPosition: 'right center' }
                            : d.color === 'yellow' && isPast
                              ? { backgroundImage: "url('/pulse-ribbon-yellow.png')", backgroundSize: 'cover', backgroundPosition: 'right center', opacity: 0.45 }
                            : d.color === 'red' && !isPast
                              ? { backgroundImage: "url('/pulse-ribbon-red.png')", backgroundSize: 'cover', backgroundPosition: 'right center' }
                            : d.color === 'red' && isPast
                              ? { backgroundImage: "url('/pulse-ribbon-red.png')", backgroundSize: 'cover', backgroundPosition: 'right center', opacity: 0.45 }
                              : { background: fill }),
                          boxShadow: isCenter
                            ? `0 0 0 1px #efefef, 0 0 0 3px ${C.text}`
                            : '0 0 0 1px transparent, 0 0 0 3px transparent',
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------- To-Dos page --------------------
// The full list, behind the Pulse card's See All. Covers the whole frame, so
// it carries its own way back rather than relying on the dots.
const TODO_FILTERS = ['All', 'Open', 'Done'];

const ANY_CANVAS = 'All Canvases';

function TodosScreen({
  todos,
  total,
  filter,
  setFilter,
  facets,
  facetOptions,
  setFacet,
  focusIdx,
  setFocusIdx,
  toggleTodo,
  readOnly,
  onBack,
}) {
  const [openMenu, setOpenMenu] = useState(null); // canvas | null

  const FACETS = [
    { key: 'canvas', any: ANY_CANVAS },
  ];

  return (
    <div style={S.todosPage}>
      {/* Header and filters stay put; only the list below them scrolls. */}
      <div style={S.todosPageHeader}>
        <div style={S.backBtn} onClick={onBack}>
          <IconChevron dir="left" size={12} />
        </div>
        <div style={S.todosPageTitle}>All To-Dos</div>
        <div style={S.newTodoBtn}>
          <IconPlus size={10} />
          <span>New To-Do</span>
        </div>
      </div>

      <div style={S.segmented}>
        {TODO_FILTERS.map((f) => {
          const key = f.toLowerCase();
          const on = key === filter;
          return (
            <div
              key={f}
              onClick={() => setFilter(key)}
              style={{
                ...S.segItem,
                background: on ? C.card : 'transparent',
                color: on ? C.text : C.textMuted,
                fontWeight: on ? 600 : 500,
                boxShadow: on ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {f}
            </div>
          );
        })}
      </div>

      {/* An open menu lays a backdrop over the page so a tap anywhere else
          dismisses it rather than falling through to a to-do row. */}
      {openMenu && (
        <div style={S.menuBackdrop} onClick={() => setOpenMenu(null)} />
      )}

      <div style={S.dropdownRow}>
        {FACETS.map(({ key, any }) => {
          const value = facets[key];
          const active = value !== any;
          return (
            <div key={key} style={S.dropdownWrap}>
              <div
                style={{
                  ...S.dropdown,
                  color: active ? C.text : C.textMuted,
                  background: active ? '#e6e6e6' : '#f0f0f0',
                }}
                onClick={() => setOpenMenu(openMenu === key ? null : key)}
              >
                <span style={S.dropdownLabel}>{value}</span>
                <IconChevron dir="down" size={9} />
              </div>

              {openMenu === key && (
                <div className="kiosk-scroll" style={S.menu}>
                  {facetOptions[key].map((opt) => (
                    <div
                      key={opt}
                      style={{
                        ...S.menuItem,
                        color: opt === value ? C.text : C.textMedium,
                        fontWeight: opt === value ? 600 : 500,
                        background:
                          opt === value ? 'rgba(0,0,0,0.04)' : 'transparent',
                      }}
                      onClick={() => {
                        setFacet(key, opt);
                        setOpenMenu(null);
                      }}
                    >
                      {opt}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ul className="kiosk-scroll" style={S.todosPageList}>
        {todos.map((t, i) => {
          const focused = focusIdx === i;
          return (
            <li
              key={t.todoId}
              style={{
                ...S.todoRow,
                background: focused ? 'rgba(0,0,0,0.03)' : 'transparent',
                cursor: readOnly ? 'default' : 'pointer',
              }}
              onClick={() => {
                setFocusIdx(i);
                toggleTodo(t);
              }}
            >
              <span
                style={{
                  ...S.checkbox,
                  width: 16,
                  height: 16,
                  borderRadius: 4,
                  marginTop: 1,
                  borderColor: t.completed ? C.text : '#d4d4d4',
                  background: t.completed ? C.text : 'transparent',
                }}
              >
                {t.completed && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path
                      d="M2 5.2 L4.2 7.2 L8 3"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>

              <div style={S.todoRowBody}>
                <div style={S.todoRowTitleLine}>
                  <span
                    style={{
                      ...S.todoRowTitle,
                      color: t.completed ? C.textMuted : C.text,
                      textDecoration: t.completed ? 'line-through' : 'none',
                    }}
                  >
                    {t.title}
                  </span>
                </div>
                <div style={S.todoRowMeta}>{t.canvasName}</div>
              </div>
            </li>
          );
        })}

        {todos.length === 0 && (
          <li style={S.todosEmpty}>No to-dos match these filters — {total} in all</li>
        )}
      </ul>
    </div>
  );
}

// -------------------- Month page --------------------
// Behind the calendar card's grid toggle. Monday-first month grid, one circle
// per day coloured by that day's health. Chevrons and left/right swipes step
// months; days past the horizon are grey.
function MonthScreen({ onClose, onPickDay }) {
  // Local navigation state — Pulse's calendar column stays anchored to the
  // current month regardless of what the user browses here.
  const [{ year, month }, setYM] = useState({ year: CAL_YEAR, month: CAL_MONTH_INDEX });
  const isCurrentMonth = year === CAL_YEAR && month === CAL_MONTH_INDEX;

  const days = buildMonth(year, month);
  const leadBlanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: leadBlanks }, (_, i) => ({ blank: true, key: `b${i}` })),
    ...days.map((d, idx) => ({ d, idx, key: d.date })),
  ];

  const stepMonth = (dir) => {
    setYM((prev) => {
      const d = new Date(prev.year, prev.month + dir, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  // Own the horizontal swipe here — stop it bubbling to the frame so the frame
  // doesn't treat swipe-right as "close month view."
  const swipeStart = useRef(null);
  const onPointerDown = (e) => {
    e.stopPropagation();
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    e.stopPropagation();
    if (!swipeStart.current) return;
    const dx = e.clientX - swipeStart.current.x;
    const dy = e.clientY - swipeStart.current.y;
    swipeStart.current = null;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      stepMonth(dx < 0 ? 1 : -1);
    }
  };

  return (
    <div
      style={S.monthPage}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div style={S.monthHeader}>
        <div style={S.monthNav}>
          <div style={S.monthNavBtn} onClick={() => stepMonth(-1)}>
            <IconChevron dir="left" size={12} />
          </div>
          <span style={S.monthNameBig}>{MONTH_NAMES[month]}</span>
          <div style={S.monthNavBtn} onClick={() => stepMonth(1)}>
            <IconChevron dir="right" size={12} />
          </div>
        </div>
        <div style={S.closeBtn} onClick={onClose}>
          <IconX size={11} />
        </div>
      </div>

      <div style={S.weekHead}>
        {WEEKDAYS.map((w) => (
          <div key={w} style={S.weekHeadCell}>{w}</div>
        ))}
      </div>

      <div style={S.monthGrid}>
        {cells.map((c) =>
          c.blank ? (
            <div key={c.key} style={S.dayBlank} />
          ) : (
            <div
              key={c.key}
              style={{
                ...S.dayCell,
                background: BAR_COLORS[c.d.color].active,
                boxShadow: c.d.today ? `0 0 0 2px ${C.text}` : 'none',
                cursor: isCurrentMonth ? 'pointer' : 'default',
              }}
              // Only centre the Pulse ribbon on days from the current month —
              // adjacent-month days don't correspond to anything in the ribbon.
              onClick={() => { if (isCurrentMonth) onPickDay(c.idx); }}
            >{c.d.day}</div>
          )
        )}
      </div>
    </div>
  );
}

// -------------------- Sage orb --------------------
// Fibonacci-sphere dot cloud rendered on canvas. Spins continuously around Y;
// when active (mic open) the whole orb jitters a few pixels each frame.
function SageOrb({ active, size = 200 }) {
  const canvasRef = useRef(null);
  const activeRef = useRef(active);
  useEffect(() => { activeRef.current = active; }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const R = size * 0.43;
    const N = 220;
    const golden = (1 + Math.sqrt(5)) / 2;
    const pts = Array.from({ length: N }, (_, i) => {
      const theta = Math.acos(1 - (2 * (i + 0.5)) / N);
      const phi = 2 * Math.PI * i / golden;
      return [
        Math.sin(theta) * Math.cos(phi),
        Math.sin(theta) * Math.sin(phi),
        Math.cos(theta),
      ];
    });

    let angle = 0;
    let lastTime = null;
    let rafId;

    function render(time) {
      if (lastTime === null) lastTime = time;
      const dt = Math.min((time - lastTime) / 1000, 0.05);
      lastTime = time;
      angle += dt * 0.35;

      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const tiltX = 0.4;
      const jitter = activeRef.current ? 3 : 0;
      const ox = jitter ? (Math.random() - 0.5) * jitter : 0;
      const oy = jitter ? (Math.random() - 0.5) * jitter : 0;

      const projected = pts.map(([x, y, z]) => {
        const x1 = x * Math.cos(angle) + z * Math.sin(angle);
        const y1 = y;
        const z1 = -x * Math.sin(angle) + z * Math.cos(angle);
        const x2 = x1;
        const y2 = y1 * Math.cos(tiltX) - z1 * Math.sin(tiltX);
        const z2 = y1 * Math.sin(tiltX) + z1 * Math.cos(tiltX);
        return { sx: cx + x2 * R + ox, sy: cy + y2 * R + oy, z: z2 };
      });

      projected.sort((a, b) => a.z - b.z);

      for (const p of projected) {
        const t = (p.z + 1) / 2;
        const r = 1 + t * 2.8;
        const alpha = 0.12 + t * 0.88;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  return <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block' }} />;
}

// The kiosk has no keyboard, so this chat is voice-in only: browser
// SpeechRecognition, not a text field. `window.SpeechRecognition` is the
// standard name; `webkitSpeechRecognition` is what Chromium ships it as.
const SpeechRec =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : undefined;

// -------------------- Sage chat screen --------------------
function SageScreen({ messages, onSend, onNewChat }) {
  const [micPhase, setMicPhase] = useState('idle'); // idle | listening | thinking
  const recRef = useRef(null);

  useEffect(() => () => recRef.current?.abort?.(), []);

  const stopListening = () => {
    recRef.current?.abort?.();
    setMicPhase('idle');
  };

  const toggleMic = () => {
    if (micPhase === 'listening') return stopListening();
    if (micPhase === 'thinking') return;
    if (!SpeechRec) return;
    setMicPhase('listening');
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = Array.from(e.results).map((r) => r[0].transcript).join('').trim();
      if (e.results[e.results.length - 1].isFinal && text) {
        setMicPhase('thinking');
        onSend(text);
        setTimeout(() => setMicPhase('idle'), 500);
      }
    };
    rec.onerror = () => setMicPhase('idle');
    rec.onend = () => setMicPhase((p) => (p === 'listening' ? 'idle' : p));
    recRef.current = rec;
    rec.start();
  };

  const isActive = micPhase !== 'idle';
  const lastUser = [...messages].reverse().find((m) => m.from === 'user');
  const lastSage = [...messages].reverse().find((m) => m.from === 'sage' && !m.intro);
  const statusText =
    micPhase === 'listening' ? 'Listening…' :
    micPhase === 'thinking'  ? 'Thinking…'  : 'Tap to speak';

  return (
    <div style={S.sagePage}>
      <div style={S.sageTopBar}>
        <span style={S.sagePageLabel}>Sage</span>
        <div style={S.sageNewBtn} onClick={onNewChat}>
          <IconPlus size={11} color="rgba(255,255,255,0.4)" />
        </div>
      </div>

      <div style={S.orbWrap}>
        <SageOrb active={isActive} size={200} />
      </div>

      <div style={S.sageStatusText}>{statusText}</div>

      <div style={S.sageExchange}>
        {lastUser && <div style={S.sageUserLine}>{lastUser.text}</div>}
        {lastSage && <div style={S.sageSageLine}>{lastSage.text}</div>}
      </div>

      <button
        type="button"
        style={{ ...S.sageMicBtn, ...(isActive ? S.sageMicBtnActive : {}) }}
        onClick={toggleMic}
      >
        <IconMic size={17} active={micPhase === 'listening'} color="rgba(255,255,255,0.6)" />
      </button>
    </div>
  );
}

// Card interior — image thumbnail + name row + Open button, matching the reference design.
// Defined outside CanvasScreen so React doesn't re-create the component on every render.
function StackCardFace({ name }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', gap: 12 }}>
      {/* Thumbnail — fills remaining height with subtle inner ring */}
      <div style={{
        flex: 1,
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)',
      }}>
        <img
          src="/canvas-placeholder.png"
          alt=""
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
      {/* Info row */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '0 6px 6px 10px',
        flexShrink: 0,
      }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            fontSize: 13,
            fontWeight: 600,
            color: C.text,
            letterSpacing: '-0.2px',
            lineHeight: 1.2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {name}
          </div>
          <div style={{ fontSize: 11, fontWeight: 400, color: C.textMuted, marginTop: 2, lineHeight: 1.2 }}>
            Active · Edited 3h ago
          </div>
        </div>
        <button style={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          height: 34,
          paddingLeft: 14,
          paddingRight: 10,
          borderRadius: 999,
          background: C.text,
          color: C.card,
          fontSize: 12,
          fontWeight: 600,
          border: 'none',
          cursor: 'pointer',
          flexShrink: 0,
          fontFamily: 'inherit',
          letterSpacing: '-0.1px',
        }}>
          Open
          <ChevronRight size={14} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

function CanvasGridItem({ project }) {
  return (
    <div style={{
      background: C.card,
      borderRadius: 12,
      border: `1px solid ${C.border}`,
      overflow: 'hidden',
      cursor: 'pointer',
    }}>
      <div style={{ width: '100%', aspectRatio: '4 / 3', overflow: 'hidden' }}>
        <img src="/canvas-placeholder.png" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </div>
      <div style={{ padding: '7px 8px 9px' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: C.text, letterSpacing: '-0.1px', lineHeight: 1.25 }}>
          {project.name}
        </div>
      </div>
    </div>
  );
}

// -------------------- Canvas screen --------------------
function CanvasScreen() {
  const projects = mockData.canvas.projects;
  const n = projects.length;
  const [view, setView] = useState('stack');

  // Each card carries a stable key so React keeps the DOM node across renders.
  // When posIdx (array index) changes, the persisted node's CSS transition fires,
  // animating mid→front and back→mid simultaneously with the exit card.
  const STACK_SIZE = 6;
  const nextKey = useRef(STACK_SIZE);
  const [cards, setCards] = useState([
    { key: 0, proj: 0 },
    { key: 1, proj: 1 },
    { key: 2, proj: 2 },
    { key: 3, proj: 3 },
    { key: 4, proj: 4 },
    { key: 5, proj: 5 },
  ]);
  const [exitCard, setExitCard] = useState(null); // { key, proj, dir }
  const transitioning = useRef(false);
  const animDur = useRef(1.0);

  const [enterCard, setEnterCard] = useState(null); // prev card animating in from below
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef(null);
  const wheelAccY = useRef(0);
  const wheelMaxDY = useRef(0);

  const SPRING = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const POS = [
    'translateX(-50%) scale(1)     translateY(0px)',
    'translateX(-50%) scale(0.95)  translateY(-20px)',
    'translateX(-50%) scale(0.905) translateY(-39px)',
    'translateX(-50%) scale(0.862) translateY(-56px)',
    'translateX(-50%) scale(0.819) translateY(-71px)',
    'translateX(-50%) scale(0.778) translateY(-84px)',
  ];

  const go = (d, dur = 1.0) => {
    if (transitioning.current) return;
    transitioning.current = true;
    wheelAccY.current = 0;
    wheelMaxDY.current = 0;
    animDur.current = Math.min(1.4, Math.max(0.55, dur));

    if (d === 1) {
      // Forward: front card flies off bottom; next project enters at back
      const front = cards[0];
      setExitCard({ ...front, dir: 1 });
      const newProj = (cards[STACK_SIZE - 1].proj + 1) % n;
      setCards([...cards.slice(1), { key: nextKey.current++, proj: newProj }]);
    } else {
      // Back: prev project enters from below and slides to the front.
      // The entering card plays csEnterFront; existing cards shift back one slot.
      const prevProj = (cards[0].proj - 1 + n) % n;
      const newKey = nextKey.current++;
      setEnterCard({ key: newKey, proj: prevProj });
      setCards([{ key: newKey, proj: prevProj }, ...cards.slice(0, STACK_SIZE - 1)]);
    }
  };

  const onExitEnd = () => {
    setExitCard(null);
    transitioning.current = false;
  };

  const onEnterEnd = () => {
    setEnterCard(null);
    transitioning.current = false;
  };

  const onPointerDown = (e) => {
    if (transitioning.current) return;
    dragStart.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragStart.current) return;
    const dy = e.clientY - dragStart.current.y;
    const dx = e.clientX - dragStart.current.x;
    if (Math.abs(dy) > Math.abs(dx)) setDragY(dy);
  };

  const onPointerUp = (e) => {
    if (!dragStart.current) return;
    const dy = e.clientY - dragStart.current.y;
    const dx = e.clientX - dragStart.current.x;
    const elapsed = Math.max(Date.now() - dragStart.current.t, 16);
    dragStart.current = null;
    setDragY(0);
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 36 * SCALE) {
      e.stopPropagation();
      const velocity = Math.abs(dy) / elapsed;
      go(dy < 0 ? 1 : -1, 0.12 / velocity);
    }
  };

  const onWheel = (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.stopPropagation();
    wheelMaxDY.current = Math.max(wheelMaxDY.current, Math.abs(e.deltaY));
    wheelAccY.current += e.deltaY;
    if (Math.abs(wheelAccY.current) >= 80) {
      const dur = 8 / Math.max(wheelMaxDY.current, 1);
      go(Math.sign(wheelAccY.current), dur);
    }
  };

  const frontProj = cards[0]?.proj ?? 0;
  const dragOffset = !exitCard && dragY !== 0
    ? Math.max(-80, Math.min(80, dragY * 0.35)) : 0;

  return (
    <div style={S.canvas} onWheel={view === 'stack' ? onWheel : undefined}>
      <style>{`
        @keyframes csExitDown {
          from { transform: translateX(-50%) scale(1) translateY(0px); }
          to   { transform: translateX(-50%) scale(1) translateY(420px); }
        }
        @keyframes csEnterFront {
          from { transform: translateX(-50%) scale(1) translateY(420px); }
          to   { transform: translateX(-50%) scale(1) translateY(0px); }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div style={{ ...S.pageLabel, marginBottom: 0 }}>Canvases</div>
        <div style={{ ...S.viewToggle, background: '#f0f0f0' }}>
          <div style={{ ...S.viewToggleBtn, background: view === 'stack' ? '#ffffff' : 'transparent', boxShadow: view === 'stack' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }} onClick={() => setView('stack')}>
            <IconStack size={11} />
          </div>
          <div style={{ ...S.viewToggleBtn, background: view === 'list' ? '#ffffff' : 'transparent', boxShadow: view === 'list' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }} onClick={() => setView('list')}>
            <IconList size={11} />
          </div>
        </div>
      </div>

      {view === 'list' && (
        <div className="kiosk-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', touchAction: 'pan-y', WebkitOverflowScrolling: 'touch', marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, alignContent: 'start' }}>
          {projects.map(p => <CanvasGridItem key={p.id} project={p} />)}
        </div>
      )}

      {view === 'stack' && <div style={S.stackWrap}>
        <div
          style={S.cardStack}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Exit card — plays csExitDown then unmounts */}
          {exitCard && (
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: '50%',
                width: 420,
                height: 252,
                borderRadius: '18px 18px 0 0',
                border: `1px solid ${C.border}`,
                borderBottom: 'none',
                overflow: 'hidden',
                display: 'flex',
                boxSizing: 'border-box',
                padding: 4,
                background: C.card,
                boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
                zIndex: 10,
                animation: `csExitDown ${animDur.current}s ${SPRING} forwards`,
              }}
              onAnimationEnd={onExitEnd}
            >
              <StackCardFace name={projects[exitCard.proj].name} />
            </div>
          )}

          {/* Enter card — prev project slides up from below to become the new front */}
          {enterCard && (
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: '50%',
                width: 420,
                height: 252,
                borderRadius: '18px 18px 0 0',
                border: `1px solid ${C.border}`,
                borderBottom: 'none',
                overflow: 'hidden',
                display: 'flex',
                boxSizing: 'border-box',
                padding: 4,
                background: C.card,
                boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
                zIndex: 10,
                animation: `csEnterFront ${animDur.current}s ${SPRING} forwards`,
              }}
              onAnimationEnd={onEnterEnd}
            >
              <StackCardFace name={projects[enterCard.proj].name} />
            </div>
          )}

          {/* Stack cards — keyed so DOM nodes persist; CSS transition fires on posIdx change */}
          {cards.map((card, i) => {
            const transform = i === 0 && dragOffset !== 0
              ? `translateX(-50%) scale(1) translateY(${dragOffset}px)`
              : POS[i];
            return (
              <div
                key={card.key}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: '50%',
                  width: 420,
                  height: 252,
                  borderRadius: '18px 18px 0 0',
                  border: `1px solid ${C.border}`,
                  borderBottom: 'none',
                  overflow: 'hidden',
                  display: 'flex',
                  boxSizing: 'border-box',
                  padding: 4,
                  background: C.card,
                  boxShadow: i === 0
                    ? '0 8px 32px rgba(0,0,0,0.14)'
                    : `0 ${Math.max(2, 6 - i)}px ${Math.max(4, 20 - i * 4)}px rgba(0,0,0,${(0.08 - i * 0.01).toFixed(2)})`,
                  zIndex: STACK_SIZE - i,
                  transform,
                  transition: `transform ${animDur.current}s ${SPRING}`,
                  willChange: 'transform',
                }}
              >
                <StackCardFace name={projects[card.proj].name} />
              </div>
            );
          })}
        </div>
      </div>}
    </div>
  );
}

// Decorative canvas-thumbnail pattern (mocked whiteboard look)
function ProjectThumb({ seed }) {
  const rects = [
    { x: 20, y: 40, w: 44, h: 32, color: '#f5f5f5' },
    { x: 72, y: 34, w: 30, h: 24, color: '#e6e6e6' },
    { x: 110, y: 44, w: 40, h: 28, color: '#efefef' },
    { x: 30, y: 80, w: 36, h: 24, color: '#eeeeee' },
    { x: 78, y: 78, w: 48, h: 28, color: '#f0f0f0' },
    { x: 132, y: 82, w: 22, h: 22, color: '#e6e6e6' },
  ];
  return (
    <svg
      viewBox="0 0 180 130"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="180" height="130" fill="#fafafa" />
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x + (seed % 3) * 2}
          y={r.y}
          width={r.w}
          height={r.h}
          rx="3"
          fill={r.color}
          stroke="#e5e5e5"
          strokeWidth="0.6"
        />
      ))}
      <path
        d="M45 60 C 70 55, 90 70, 130 70"
        stroke="#d4d4d4"
        strokeWidth="0.8"
        fill="none"
      />
    </svg>
  );
}

// -------------------- Styles --------------------
const S = {
  root: {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#000',
  },
  frame: {
    position: 'relative',
    width: DESIGN_SIZE,
    height: DESIGN_SIZE,
    // Chromium's CSS zoom scales layout, painting, and event coordinates
    // together — cheaper than replacing every pixel constant, and keeps the
    // design canvas at 480 to match Figma. Firefox/Safari added support later
    // than Chromium, but the kiosk only runs Chromium so this is safe here.
    zoom: SCALE,
    background: C.bg,
    color: C.text,
    overflow: 'hidden',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    // manipulation removes the 300ms double-tap zoom wait so single taps
    // register instantly. Child scrollables override with pan-y as needed.
    touchAction: 'manipulation',
    cursor: USE_CONVEX ? 'none' : 'default',
  },

  pageLabel: {
    fontSize: 13,
    fontWeight: 500,
    color: C.text,
    letterSpacing: '-0.2px',
    marginBottom: 6,
  },

  // ---- Pulse screen ----
  pulse: {
    width: '100%',
    height: '100%',
    padding: 14,
    paddingBottom: 24,
    display: 'flex',
    flexDirection: 'column',
    // Opaque background + isolation so the browser can't reuse pixels from
    // this layer under a sibling screen. On Ozone-Wayland with the frame's
    // CSS zoom, we were seeing Pulse pixels persist under Clock/Canvas etc.
    background: C.bg,
    isolation: 'isolate',
    contain: 'paint',
  },
  pulseHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  liveBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 9,
    fontWeight: 600,
    color: C.green,
    letterSpacing: '0.3px',
    textTransform: 'uppercase',
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: '50%',
    background: C.green,
    flexShrink: 0,
  },
  pulseCols: {
    flex: 1,
    display: 'flex',
    gap: 10,
    minHeight: 0,
  },
  leftCol: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minWidth: 0,
  },

  card: {
    background: C.card,
    borderRadius: 14,
    border: `1px solid ${C.border}`,
    overflow: 'hidden',
  },

  // ---- Today card ----
  todayCard: {
    flex: '0 0 auto',
    height: 172,
    padding: 14,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    position: 'relative',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: 700,
    color: C.text,
    letterSpacing: '-0.3px',
    lineHeight: 1.1,
  },
  todaySubtitle: {
    marginTop: 6,
    fontSize: 12.5,
    fontWeight: 500,
    color: C.textMuted,
    lineHeight: 1.35,
    maxWidth: '68%',
  },
  todayFooter: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  projectsBlock: { display: 'flex', flexDirection: 'column', gap: 2 },
  projectsLabel: {
    fontSize: 10,
    fontWeight: 600,
    color: C.textMuted,
    letterSpacing: '0.2px',
  },
  projectsValue: {
    fontSize: 13,
    fontWeight: 500,
    color: C.text,
    letterSpacing: '-0.2px',
  },
  statusBig: {
    fontSize: 40,
    fontWeight: 400,
    color: C.text,
    letterSpacing: '-2px',
    lineHeight: 0.95,
    textAlign: 'right',
  },

  // ---- To-Dos card ----
  todosCard: {
    flex: 1,
    padding: 14,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
  },
  todosHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 22,
    height: 22,
    borderRadius: 6,
    background: '#f5f5f5',
    border: `1px solid ${C.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  todoList: {
    listStyle: 'none',
    padding: 0,
    margin: '10px 0 0 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  todoItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '4px 4px',
    borderRadius: 6,
    cursor: 'pointer',
    transition: 'background 120ms ease',
  },
  checkbox: {
    width: 14,
    height: 14,
    borderRadius: 3,
    border: '1.4px solid #c0c0c0',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    transition: 'all 120ms ease',
  },
  todoText: {
    fontSize: 12.5,
    fontWeight: 500,
    lineHeight: 1.2,
  },

  // ---- To-Dos page ----
  todosPage: {
    width: '100%',
    height: '100%',
    padding: 14,
    paddingBottom: 0, // the list runs to the bottom edge
    display: 'flex',
    flexDirection: 'column',
    background: C.card,
    minHeight: 0,
    isolation: 'isolate',
    contain: 'paint',
  },
  todosPageHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  backBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    background: C.card,
    border: `1px solid ${C.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  todosPageTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: 700,
    color: C.text,
    letterSpacing: '-0.4px',
    lineHeight: 1.1,
  },
  newTodoBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    height: 26,
    padding: '0 10px',
    borderRadius: 8,
    background: '#f2f2f2',
    border: `1px solid ${C.border}`,
    fontSize: 11,
    fontWeight: 500,
    color: C.text,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    flexShrink: 0,
  },

  segmented: {
    display: 'flex',
    alignSelf: 'flex-start',
    background: '#f0f0f0',
    borderRadius: 8,
    padding: 2,
    gap: 2,
    marginTop: 10,
    flexShrink: 0,
  },
  segItem: {
    minWidth: 46,
    height: 22,
    padding: '0 10px',
    borderRadius: 6,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 11,
    cursor: 'pointer',
    transition: 'background 120ms ease, color 120ms ease',
  },
  dropdownRow: {
    display: 'flex',
    gap: 6,
    marginTop: 6,
    flexShrink: 0,
  },
  dropdownWrap: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
  },
  menuBackdrop: {
    position: 'absolute',
    inset: 0,
    zIndex: 5,
  },
  menu: {
    position: 'absolute',
    top: 'calc(100% + 4px)',
    left: 0,
    right: 0,
    zIndex: 10,
    background: C.card,
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
    padding: 4,
    maxHeight: 168,
    overflowY: 'auto',
  },
  menuItem: {
    padding: '7px 8px',
    borderRadius: 6,
    fontSize: 10,
    lineHeight: 1.2,
    cursor: 'pointer',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  dropdown: {
    width: '100%',
    minWidth: 0,
    height: 24,
    padding: '0 8px',
    borderRadius: 8,
    background: '#f0f0f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    fontSize: 10,
    fontWeight: 500,
    color: C.textMuted,
  },
  dropdownLabel: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },

  // The list is the only scrolling region. Negative margins let the row
  // dividers run full-bleed to the frame edges, as in the reference.
  todosPageList: {
    listStyle: 'none',
    padding: 0,
    margin: '10px -14px 0 -14px',
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    overscrollBehavior: 'contain',
    touchAction: 'pan-y',
  },
  todoRow: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 10,
    padding: '9px 14px',
    borderTop: '1px solid #ededed',
    cursor: 'pointer',
    transition: 'background 120ms ease',
  },
  todoRowBody: {
    flex: 1,
    minWidth: 0,
  },
  todoRowTitleLine: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  todoRowTitle: {
    fontSize: 12.5,
    fontWeight: 500,
    lineHeight: 1.25,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  todoRowMeta: {
    marginTop: 3,
    fontSize: 9.5,
    fontWeight: 500,
    color: C.textMuted,
    lineHeight: 1.2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  todosEmpty: {
    padding: '20px 14px',
    fontSize: 11,
    fontWeight: 500,
    color: C.textMuted,
    borderTop: '1px solid #ededed',
  },

  // ---- Calendar card ----
  calendarCard: {
    flex: '0 0 210px',
    background: '#efefef',
    border: 'none',
    padding: 12,
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  calendarHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  monthNav: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  monthName: {
    fontSize: 14,
    fontWeight: 700,
    color: C.text,
    letterSpacing: '-0.3px',
    whiteSpace: 'nowrap',
  },
  viewToggle: {
    display: 'flex',
    background: 'transparent',
    borderRadius: 8,
    padding: 2,
    gap: 2,
    border: `1px solid ${C.border}`,
  },
  viewToggleBtn: {
    width: 22,
    height: 20,
    borderRadius: 6,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarBody: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    overflow: 'hidden',
    touchAction: 'none', // the window is stepped by hand, not natively scrolled
  },
  calViewport: {
    height: CAL_VIEWPORT_H,
    overflow: 'hidden',
    flexShrink: 0,
  },
  calStrip: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    transition: 'transform 200ms ease',
    willChange: 'transform',
  },
  calRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    flexShrink: 0,
    cursor: 'pointer',
  },
  calDate: {
    fontSize: 12,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    letterSpacing: '-0.1px',
  },
  calBar: {
    borderRadius: 8,
    // The ring is a spread shadow, so it sits 2px outside the block instead of
    // eating into it, and costs no layout. Every bar carries one at full spread
    // and only its color animates, so it fades in as the block grows.
    boxShadow: '0 0 0 1px transparent, 0 0 0 3px transparent',
    transition:
      'width 200ms ease, height 200ms ease, background 200ms ease, box-shadow 200ms ease',
    flexShrink: 0,
  },

  // ---- Canvas screen ----
  canvas: {
    width: '100%',
    height: '100%',
    padding: '14px 14px 0',
    display: 'flex',
    flexDirection: 'column',
    background: '#ffffff',
    isolation: 'isolate',
    contain: 'paint',
  },
  stackWrap: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  cardStack: {
    position: 'relative',
    width: 420,
    height: 252,
    touchAction: 'none',
    overflow: 'visible',
    flexShrink: 0,
  },
  // ---- Dots ----
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    display: 'flex',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
    cursor: 'pointer',
    transition: 'width 200ms ease, background 200ms ease',
  },

  // ---- Sage chat page ----
  sagePage: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    background: '#000',
    isolation: 'isolate',
    contain: 'paint',
    overflow: 'hidden',
  },
  sageTopBar: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 14px 0',
    flexShrink: 0,
  },
  sagePageLabel: {
    fontSize: 12,
    fontWeight: 500,
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: '-0.1px',
  },
  sageNewBtn: {
    width: 22,
    height: 22,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  orbWrap: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sageStatusText: {
    fontSize: 10.5,
    fontWeight: 500,
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: '0.1px',
    flexShrink: 0,
    marginBottom: 14,
  },
  sageExchange: {
    width: '100%',
    padding: '0 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    flexShrink: 0,
    marginBottom: 18,
    maxHeight: 72,
    overflow: 'hidden',
  },
  sageUserLine: {
    fontSize: 10.5,
    fontWeight: 500,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'right',
    lineHeight: 1.4,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  sageSageLine: {
    fontSize: 10.5,
    fontWeight: 500,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'left',
    lineHeight: 1.4,
    overflow: 'hidden',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
  },
  sageMicBtn: {
    width: 44,
    height: 44,
    borderRadius: '50%',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.12)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
    marginBottom: 24,
    padding: 0,
  },
  sageMicBtnActive: {
    background: 'rgba(229,42,5,0.25)',
    border: '1px solid rgba(229,42,5,0.45)',
  },

  // ---- Month page ----
  monthPage: {
    width: '100%',
    height: '100%',
    padding: 14,
    display: 'flex',
    flexDirection: 'column',
    background: C.bg,
    isolation: 'isolate',
    contain: 'paint',
  },
  monthHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
  },
  monthNameBig: {
    fontSize: 22,
    fontWeight: 700,
    color: C.text,
    letterSpacing: '-0.5px',
    lineHeight: 1.1,
  },
  monthNavBtn: {
    width: 26,
    height: 26,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    background: C.card,
    border: `1px solid ${C.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  weekHead: {
    display: 'grid',
    gridTemplateColumns: 'repeat(7, 1fr)',
    gap: 8,
    margin: '18px 0 8px',
    flexShrink: 0,
  },
  weekHeadCell: {
    textAlign: 'center',
    fontSize: 9.5,
    fontWeight: 600,
    letterSpacing: '0.7px',
    color: '#c2c2c2',
  },
  monthGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(7, 1fr)',
    gap: 8,
    alignContent: 'start',
  },
  dayBlank: {
    aspectRatio: '1 / 1',
  },
  dayCell: {
    aspectRatio: '1 / 1',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 13,
    fontWeight: 600,
    color: C.text,
    cursor: 'pointer',
  },
};
